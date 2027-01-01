const {
  searchProducts,
  compareProducts,
  summarizeProductReviews,
} = require("./shoppingAssistantTools");

const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const TIMEOUT_MS = Number(process.env.ASSISTANT_TIMEOUT_MS) || 15000;

const ROMAN_NEPALI_CUES = [
  "ramro", "huncha", "cha", "chaina", "kasto", "kun", "vitra",
  "hajar", "paisa", "mahango", "sasto", "mero", "malai", "chahiyo",
  "linu", "parcha", "tara", "ani", "bata", "ko", "ma", "ta", "ho",
];

function detectLanguageHeuristic(text) {
  const s = String(text || "");
  if (/[\u0900-\u097F]/.test(s)) return "ne";
  const lower = s.toLowerCase();
  const words = lower.split(/[^a-z]+/).filter(Boolean);
  const hits = words.filter((w) => ROMAN_NEPALI_CUES.includes(w)).length;
  if (hits >= 2 || (hits >= 1 && words.length <= 6)) return "ne-Latn";
  return "en";
}

function safeParseJson(rawText) {
  if (!rawText) return null;
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callGemini(prompt, { systemInstruction = "", jsonMode = false } = {}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error("GEMINI_API_KEY is not set");
    err.code = "NO_API_KEY";
    throw err;
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    GEMINI_MODEL
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const body = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.3,
      ...(jsonMode ? { responseMimeType: "application/json" } : {}),
    },
  };
  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      const err = new Error(`Gemini API ${res.status}: ${errText.slice(0, 200)}`);
      err.status = res.status;
      throw err;
    }

    const data = await res.json();
    const text =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("")
        .trim() || "";
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function handleShoppingQuery({ message, productIds = [] } = {}) {
  const cleanMessage = String(message || "").trim().slice(0, 1000);
  if (!cleanMessage) {
    throw new Error("Message is required");
  }

  const heuristicLang = detectLanguageHeuristic(cleanMessage);
  let extracted = {
    intent: productIds.length >= 2 ? "compare" : "search",
    search: "",
    category: "",
    maxPrice: null,
    minPrice: null,
    minRating: null,
    inStock: false,
    replyLanguage: heuristicLang,
  };

  let aiAvailable = Boolean(process.env.GEMINI_API_KEY);
  let fallbackReason = null;

  // Stage 1: Extract structured filters & confirm reply language
  if (aiAvailable) {
    try {
      const extractPrompt = `
User message: "${cleanMessage}"
Return ONLY valid JSON with these keys:
- intent: "search" | "compare" | "review_summary" | "general"
- search: short English product keyword(s) or "" (translate Nepali/Romanized terms like "maus" -> "mouse", "phone" -> "phone", "jutta" -> "sneaker")
- category: "" or one of "technology", "gaming", "footwear"
- maxPrice: number in NPR or null (e.g. "15k" or "15 hajar" -> 15000)
- minPrice: number in NPR or null
- minRating: number 1-5 or null
- inStock: boolean
- replyLanguage: "en" | "ne" | "ne-Latn" (match the exact language & script the user typed)
`.trim();
      const raw = await callGemini(extractPrompt, { jsonMode: true });
      const parsed = safeParseJson(raw);
      if (parsed && typeof parsed === "object") {
        extracted = {
          ...extracted,
          ...parsed,
          replyLanguage: ["en", "ne", "ne-Latn"].includes(parsed.replyLanguage)
            ? parsed.replyLanguage
            : heuristicLang,
        };
      }
    } catch (err) {
      aiAvailable = false;
      fallbackReason = err.status === 429 ? "rate_limited" : err.code || "api_error";
    }
  } else {
    fallbackReason = "missing_api_key";
  }

  // Stage 2: Run grounded PostgreSQL tools
  const products = await searchProducts({
    search: extracted.search || "",
    category: extracted.category || "",
    maxPrice: extracted.maxPrice,
    minPrice: extracted.minPrice,
    minRating: extracted.minRating,
    inStock: extracted.inStock,
    limit: 6,
  });

  // Fallback to top products if strict search returned nothing
  const matchedProducts =
    products.length > 0 ? products : await searchProducts({ limit: 4 });

  const idsToCompare =
    Array.isArray(productIds) && productIds.length >= 2
      ? productIds.slice(0, 4)
      : matchedProducts.slice(0, 2).map((p) => p.id);

  const comparison =
    idsToCompare.length >= 2 ? await compareProducts(idsToCompare) : null;

  const reviewInsights = [];
  for (const p of matchedProducts.slice(0, 3)) {
    const summary = await summarizeProductReviews(p.id, 15);
    if (summary) reviewInsights.push({ productName: p.name, ...summary });
  }

  // Stage 3: Grounded recommendation + multilingual review sentiment analysis
  if (aiAvailable) {
    try {
      const langInstruction =
        extracted.replyLanguage === "ne"
          ? "Reply in natural Nepali using Devanagari script (नेपाली)."
          : extracted.replyLanguage === "ne-Latn"
          ? "Reply in natural Romanized Nepali (Nepali written in English letters, e.g., 'Yo product ramro cha')."
          : "Reply in clear, helpful English.";

      const answerPrompt = `
User question: "${cleanMessage}"
Language rule: ${langInstruction}

Verified catalog matches (JSON):
${JSON.stringify(matchedProducts, null, 2)}

Side-by-side comparison (JSON):
${JSON.stringify(comparison, null, 2)}

Published review stats and raw texts (JSON):
${JSON.stringify(reviewInsights, null, 2)}

Instructions:
- Recommend which product fits the user best based ONLY on the JSON above.
- Do NOT invent products, prices, specs, or reviews.
- Briefly compare options (price in NPR, rating, stock) and analyze review sentiment (including Nepali/Romanized Nepali reviews if present).
- Mention clearly if a product has few reviews (e.g. only 1 review).
- Keep the response concise and easy to scan.
`.trim();

      const reply = await callGemini(answerPrompt, {
        systemInstruction:
          "You are BuyWise's grounded shopping assistant. Only state facts present in the provided JSON data.",
      });

      return {
        reply,
        language: extracted.replyLanguage,
        products: matchedProducts,
        comparison,
        reviewInsights,
        mode: "ai",
      };
    } catch (err) {
      fallbackReason = err.status === 429 ? "rate_limited" : err.code || "api_error";
    }
  }

  // Safe deterministic fallback if API key is missing or rate-limited
  const topLines = matchedProducts
    .slice(0, 3)
    .map((p) => `- ${p.name} (${p.brand}) — NPR ${p.price}, Rating: ${p.rating ?? "N/A"}`)
    .join("\n");

  const fallbackReply =
    `AI summary is temporarily unavailable (${fallbackReason || "offline"}). Here are matching products from BuyWise:\n${topLines || "No matching products found."}`;

  return {
    reply: fallbackReply,
    language: extracted.replyLanguage,
    products: matchedProducts,
    comparison,
    reviewInsights,
    mode: "fallback",
  };
}

module.exports = {
  detectLanguageHeuristic,
  handleShoppingQuery,
};

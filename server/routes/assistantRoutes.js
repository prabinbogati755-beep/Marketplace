const express = require("express");
const { handleShoppingQuery } = require("../services/shoppingAssistantService");

const router = express.Router();

// POST /api/assistant/query
router.post("/query", async (req, res) => {
  try {
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    if (!message) {
      return res.status(400).json({ error: "Please provide a message." });
    }
    if (message.length > 1000) {
      return res.status(400).json({ error: "Message is too long (max 1000 characters)." });
    }

    const rawIds = Array.isArray(req.body?.productIds) ? req.body.productIds : [];
    const productIds = [...new Set(
      rawIds.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0)
    )].slice(0, 4);

    const result = await handleShoppingQuery({ message, productIds });
    return res.json(result);
  } catch (err) {
    console.error("Assistant query error:", err);
    return res.status(500).json({ error: "Failed to process shopping assistant query." });
  }
});

module.exports = router;

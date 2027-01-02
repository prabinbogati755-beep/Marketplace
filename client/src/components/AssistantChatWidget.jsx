import { useState, useRef, useEffect } from "react";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000";

function AssistantChatWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Namaste! Ask me about BuyWise products, compare options, or check reviews in English, Nepali (नेपाली), or Romanized Nepali.",
      products: [],
    },
  ]);

  const endRef = useRef(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, open]);

  async function handleSend(e) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;

    setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/api/assistant/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Request failed");
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: data.reply || "Sorry, I could not generate a response.",
          products: Array.isArray(data.products) ? data.products.slice(0, 3) : [],
          language: data.language,
          mode: data.mode,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: `Could not reach BuyWise Assistant: ${err.message}`,
          products: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {open && (
        <div className="mb-3 w-[350px] max-w-[calc(100vw-2rem)] h-[480px] bg-white border border-gray-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          <div className="bg-gray-900 text-white px-4 py-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold">BuyWise AI Assistant</h3>
              <p className="text-[11px] text-gray-300">English • नेपाली • Romanized</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-gray-300 hover:text-white text-lg leading-none px-1"
              aria-label="Close chat"
            >
              ×
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-gray-50">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap ${
                    msg.role === "user"
                      ? "bg-blue-600 text-white rounded-br-sm"
                      : "bg-white text-gray-800 border border-gray-200 rounded-bl-sm shadow-sm"
                  }`}
                >
                  {msg.text}
                </div>

                {msg.products?.length > 0 && (
                  <div className="mt-2 w-full max-w-[90%] space-y-1.5">
                    {msg.products.map((p) => (
                      <div
                        key={p.id}
                        className="bg-white border border-gray-200 rounded-lg px-2.5 py-2 text-xs shadow-sm"
                      >
                        <div className="font-semibold text-gray-900 truncate">
                          {p.name}
                        </div>
                        <div className="text-gray-600 flex items-center justify-between mt-0.5">
                          <span>NPR {Number(p.price).toLocaleString()}</span>
                          <span>★ {p.rating ?? "N/A"}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="text-xs text-gray-500 italic px-1">Thinking...</div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={handleSend}
            className="p-2.5 bg-white border-t border-gray-200 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about products or reviews..."
              className="flex-1 text-sm border border-gray-300 rounded-full px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-full transition"
            >
              Send
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="bg-blue-600 hover:bg-blue-700 text-white shadow-lg rounded-full px-4 py-3 text-sm font-semibold flex items-center gap-2 transition"
      >
        <span>{open ? "Close" : "Ask BuyWise AI"}</span>
      </button>
    </div>
  );
}

export default AssistantChatWidget;
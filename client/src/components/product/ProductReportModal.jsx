import { useEffect, useState } from "react";
import { X } from "lucide-react";

import { useToast } from "../../hooks/useToast";

const REASONS = [
  "Misleading product information",
  "Counterfeit or prohibited item",
  "Wrong item received",
  "Damaged item",
  "Other",
];

export default function ProductReportModal({ product, token, email, onClose }) {
  const showToast = useToast();
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !sending) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, sending]);

  async function submit(event) {
    event.preventDefault();
    setSending(true);
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          target_type: "product",
          target_id: product.id,
          reason,
          description: message.trim(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not send report.");
      showToast("Report sent.", "success");
      onClose();
    } catch (error) {
      showToast(error.message || "Could not send report.", "error");
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-3 sm:p-6"
      onClick={() => !sending && onClose()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-report-title"
        className="seller-add-modal max-h-[92vh] w-full max-w-[620px] overflow-y-auto rounded-[36px] bg-[#f7f5ee] px-5 py-7 shadow-2xl sm:px-10 sm:py-9"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="relative text-center">
          <h2 id="product-report-title" className="text-[clamp(1.75rem,4vw,2.25rem)] font-light tracking-tight text-slate-900">
            Report product
          </h2>
          <p className="mt-2 text-sm text-slate-600">{product.name}</p>
          <button
            type="button"
            disabled={sending}
            onClick={onClose}
            aria-label="Close product report"
            className="absolute right-0 top-0 rounded-full p-1 text-slate-500 hover:bg-black/5 disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>
        <form onSubmit={submit} className="mt-7 space-y-5">
          <label className="block text-xs font-semibold text-slate-700">
            Contact email
            <input
              type="email"
              value={email || ""}
              readOnly
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Reason
            <select
              required
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
            >
              <option value="">Choose a reason</option>
              {REASONS.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Message
            <textarea
              required
              minLength={3}
              maxLength={2000}
              rows={4}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              className="mt-1 w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
            />
          </label>
          <div className="flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              disabled={sending}
              onClick={onClose}
              className="w-full rounded-full border border-slate-900 px-5 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-900 disabled:opacity-60 sm:flex-1"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending || !reason || message.trim().length < 3}
              className="w-full rounded-full border border-slate-900 px-5 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-900 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-1"
            >
              {sending && <span className="mr-2 inline-block h-4 w-4 animate-spin rounded-full border-2 border-[#131921] border-t-transparent align-middle" />}
              {sending ? "Sending..." : "Send report"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

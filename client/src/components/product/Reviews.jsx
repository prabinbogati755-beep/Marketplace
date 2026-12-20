import { useState } from "react";
import { useLanguage } from "../../hooks/useLanguage";
import { useAuth } from "../../hooks/useAuth";

function Reviews({ product }) {
  const { t } = useLanguage();
  const { token, requireAuth } = useAuth();
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");

  async function submitReview(event) {
    event.preventDefault();
    setMessage("");
    try {
      const response = await fetch(`/api/reviews/product/${product.id}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ rating: Number(rating), review_text: text }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not submit review.");
      setMessage("Review submitted.");
      setText("");
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function reportProduct() {
    const reason = window.prompt("Why are you reporting this product?");
    if (!reason) return;
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ target_type: "product", target_id: product.id, reason }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not submit report.");
      setMessage("Report submitted.");
    } catch (err) {
      setMessage(err.message);
    }
  }

  if (!product || !product.reviews) {
    return null;
  }

  return (
    <div className="rounded-xl border border-[#e2e8f0] bg-[#ffffff] shadow-sm p-5">

      <h2 className="text-[#0f172a] font-bold text-xl mb-5">
        {t("customerReviews")}
      </h2>

      {product.reviews.length === 0 ? (
        <p className="text-[#475569]">{t("noReviews")}</p>
      ) : (

        product.reviews.map((review, index) => (

          <div
            key={index}
            className="border-b border-[#e2e8f0] py-4 last:border-0"
          >

            <h3 className="font-semibold text-[#0f172a]">
              {review.reviewer_name}
            </h3>

            <p className="text-[#f59e0b]">
              ⭐ {review.rating}/5
            </p>

            <p className="mt-1 text-sm text-[#475569]">
              {review.review_text}
            </p>

          </div>

        ))
      )}

      {message && <p className="mt-4 text-sm text-[#ffa41c]">{message}</p>}
      {token ? (
        <form onSubmit={submitReview} className="mt-5 space-y-3 border-t border-[#e2e8f0] pt-4">
          <div>
            <label className="mr-2 text-sm font-semibold text-[#0f172a]">Rating</label>
            <select value={rating} onChange={(e) => setRating(e.target.value)} className="rounded-lg border border-[#e2e8f0] bg-[#ffffff] px-2 py-1 text-sm text-[#0f172a] outline-none focus:border-[#ffa41c]">
              {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </div>
          <textarea required minLength={3} value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-lg border border-[#e2e8f0] bg-[#ffffff] p-2 text-sm text-[#0f172a] outline-none focus:border-[#ffa41c]" placeholder="Write a review" />
          <div className="flex gap-3">
            <button type="submit" className="rounded-xl bg-[#ffa41c] px-4 py-2 font-semibold text-[#0f172a] shadow-sm hover:bg-[#f89912]">Submit review</button>
            <button type="button" onClick={reportProduct} className="rounded-xl border border-[#e2e8f0] bg-[#ffffff] px-4 py-2 font-semibold text-[#475569] hover:bg-[#f1f3f5]">Report product</button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => requireAuth(null, "Please sign in to review.")} className="mt-5 text-sm font-semibold text-[#ffa41c] underline decoration-2 decoration-[#ffa41c]/30 hover:decoration-[#ffa41c]">
          Sign in to review or report
        </button>
      )}

    </div>
  );
}

export default Reviews;

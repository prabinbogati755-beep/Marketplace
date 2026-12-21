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
    <section>
      <h2 className="t-h2 mb-6">{t("customerReviews")}</h2>

      {product.reviews.length === 0 ? (
        <p className="t-body">{t("noReviews")}</p>
      ) : (
        <div>
          {product.reviews.map((review, index) => (
            <div
              key={index}
              className="border-t border-line py-5"
            >
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="t-product">{review.reviewer_name}</h3>
                <span className="t-small">{review.rating}/5</span>
              </div>
              <p className="t-body mt-2">{review.review_text}</p>
            </div>
          ))}
        </div>
      )}

      {message && <p className="t-small mt-4">{message}</p>}

      {token ? (
        <form
          onSubmit={submitReview}
          className="mt-6 space-y-4 border-t border-line pt-6"
        >
          <div className="flex items-center gap-3">
            <label htmlFor="review-rating" className="t-label">
              Rating
            </label>
            <select
              id="review-rating"
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              className="chip"
            >
              {[5, 4, 3, 2, 1].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>
          <textarea
            required
            minLength={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="t-body w-full rounded-[16px] border border-line bg-panel p-4 outline-none"
            placeholder="Write a review"
          />
          <div className="flex flex-wrap gap-3">
            <button type="submit" className="btn">
              Submit review
            </button>
            <button type="button" onClick={reportProduct} className="btn-outline">
              Report product
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => requireAuth(null, "Please sign in to review.")}
          className="btn-outline mt-6"
        >
          Sign in to review or report
        </button>
      )}
    </section>
  );
}

export default Reviews;

import { useLanguage } from "../../context/LanguageContext";

function Reviews({ product }) {
  const { t } = useLanguage();

  if (!product || !product.reviews) {
    return null;
  }

  return (
    <div className="bg-white rounded-xl shadow p-6">

      <h2 className="text-2xl font-bold mb-5">
        {t("customerReviews")}
      </h2>

      {product.reviews.length === 0 ? (
        <p>{t("noReviews")}</p>
      ) : (

        product.reviews.map((review, index) => (

          <div
            key={index}
            className="border-b py-4"
          >

            <h3 className="font-bold">
              {review.reviewer_name}
            </h3>

            <p>
              ⭐ {review.rating}/5
            </p>

            <p className="text-gray-600">
              {review.review_text}
            </p>

          </div>

        ))

      )}

    </div>
  );
}

export default Reviews;

import { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";

const API_URL = "http://localhost:5000";

// Find product images inside src/assets/products
const productImages = import.meta.glob(
  "../assets/products/**/*.{jpg,jpeg,png,webp}",
  {
    eager: true,
    query: "?url",
    import: "default",
  }
);

export default function SearchResults() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const query = searchParams.get("q")?.trim() || "";

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function searchProducts() {
      if (!query) {
        setProducts([]);
        setLoading(false);
        setError("");
        return;
      }

      setLoading(true);
      setError("");

      try {
        const response = await fetch(
          `${API_URL}/api/products?search=${encodeURIComponent(query)}`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error("Could not search products.");
        }

        const data = await response.json();
        setProducts(Array.isArray(data) ? data : []);
      } catch (err) {
        if (err.name !== "AbortError") {
          setError("Unable to search right now. Please try again.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    searchProducts();

    return () => controller.abort();
  }, [query]);

  function openProduct(product) {
    navigate(`/product/${product.id}`);
  }

  function getProductImage(product) {
    if (!product.image || !product.image_folder || !product.category) {
      return null;
    }

    const imagePath =
      `../assets/products/${product.category.toLowerCase()}/` +
      `${product.image_folder}/${product.image}`;

    return productImages[imagePath] || null;
  }

  return (
    <main className="min-h-screen bg-gray-100 px-5 py-8">
      <div className="mx-auto max-w-7xl">
        <h1 className="mb-2 text-2xl font-bold text-gray-900">
          Search results
        </h1>

        <p className="mb-6 text-gray-600">
          Results for "{query}"
        </p>

        {loading && (
          <p className="py-10 text-center">Searching products...</p>
        )}

        {!loading && error && (
          <div className="rounded-lg bg-white p-8 text-center">
            <p className="text-red-600">{error}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-4 rounded bg-orange-500 px-5 py-2 text-white"
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && products.length === 0 && (
          <div className="rounded-lg bg-white px-6 py-16 text-center shadow-sm">
            <h2 className="text-xl font-semibold text-gray-800">
              No items found
            </h2>
            <p className="mt-2 text-gray-500">
              Try another product name or brand.
            </p>
          </div>
        )}

        {!loading && !error && products.length > 0 && (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((product) => {
              const imageSrc = getProductImage(product);

              return (
                <button
                  key={product.id}
                  onClick={() => openProduct(product)}
                  className="overflow-hidden rounded-lg bg-white text-left shadow-sm transition hover:-translate-y-1 hover:shadow-md"
                >
                  {imageSrc ? (
                    <img
                      src={imageSrc}
                      alt={product.name}
                      className="h-52 w-full object-contain p-4"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                  ) : (
                    <div className="flex h-52 items-center justify-center bg-gray-50 text-gray-400">
                      No image
                    </div>
                  )}

                  <div className="p-4">
                    <p className="mb-1 text-sm text-gray-500">
                      {product.brand}
                    </p>

                    <h2 className="font-semibold text-gray-900">
                      {product.name}
                    </h2>

                    <p className="mt-3 font-bold text-orange-600">
                      Rs. {Number(product.price).toLocaleString()}
                    </p>

                    <p className="mt-1 text-sm text-gray-500">
                      ⭐ {product.rating} ({product.reviews} reviews)
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}

import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { SectionHeader } from "../components/common/SectionHeader";
import { ProductGrid } from "../components/common/ProductGrid";
import { ProductCard } from "../components/common/ProductCard";

export default function SearchResults() {
  const [searchParams] = useSearchParams();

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
          `/api/products?search=${encodeURIComponent(query)}`,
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

  return (
    <main className="min-h-screen bg-page px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1200px]">
        <SectionHeader title="Search results" viewAllHref="/home" />

        <p className="t-body mb-6">
          Results for <span className="text-ink">"{query}"</span>
        </p>

        {loading && (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-80 animate-pulse rounded-[24px] bg-surface" />
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="rounded-[24px] border border-[#fecaca] bg-panel px-4 py-3 t-body text-[#991b1b]">
            {error}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-outline btn-sm mt-3"
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && products.length === 0 && (
          <div className="rounded-[24px] border border-dashed border-line bg-page px-6 py-20 text-center">
            <h2 className="t-h3">No items found</h2>
            <p className="t-body mt-2">
              Try another product name or brand.
            </p>
          </div>
        )}

        {!loading && !error && products.length > 0 && (
          <ProductGrid>
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </ProductGrid>
        )}
      </div>
    </main>
  );
}

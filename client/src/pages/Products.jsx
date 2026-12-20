import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import axios from "axios";

import { SectionHeader } from "../components/common/SectionHeader";
import { ProductGrid } from "../components/common/ProductGrid";
import { ProductCard } from "../components/common/ProductCard";
import {
  categorizeProduct,
  getGroupDefinition,
} from "../lib/categoryUtils";

export default function Products() {
  const { category } = useParams();

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const groupDef = getGroupDefinition(String(category || "").toLowerCase());
  const displayTitle = groupDef ? groupDef.label : category;

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (groupDef) {
        const res = await axios.get("/api/products");
        const all = Array.isArray(res.data) ? res.data : [];
        setProducts(all.filter((p) => categorizeProduct(p) === groupDef.key));
      } else {
        const res = await axios.get(
          `/api/products/category/${encodeURIComponent(category)}`
        );
        setProducts(Array.isArray(res.data) ? res.data : []);
      }
    } catch {
      setError("Could not load products for this category.");
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [category, groupDef]);

  useEffect(() => {
    Promise.resolve().then(() => {
      fetchProducts();
    });
  }, [fetchProducts]);

  return (
    <main className="min-h-screen bg-page px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1200px]">
        <SectionHeader
          title={`${displayTitle} Products`}
          viewAllHref="/home"
          viewAllLabel="Back to home"
        />

        {loading && (
          <ProductGrid>
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-80 animate-pulse rounded-[24px] bg-surface"
              />
            ))}
          </ProductGrid>
        )}

        {error && (
          <div className="rounded-[24px] border border-[#fecaca] bg-panel px-4 py-4 t-body text-[#991b1b]">
            <p>{error}</p>
            <button
              type="button"
              onClick={fetchProducts}
              className="btn-outline btn-sm mt-3"
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !error && products.length === 0 && (
          <div className="rounded-[24px] border border-dashed border-line bg-page px-6 py-20 text-center">
            <p className="t-body">
              No {String(displayTitle || "").toLowerCase()} products found.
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

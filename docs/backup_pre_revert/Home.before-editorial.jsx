import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ShoppingCart } from "lucide-react";

import PromoPanels from "../components/home/PromoPanels";
import { ProductGrid } from "../components/common/ProductGrid";
import { ProductCard } from "../components/common/ProductCard";
import {
  groupProducts,
  getGroupLabel,
  getGroupRoute,
} from "../lib/categoryUtils";
import { useAuth } from "../hooks/useAuth";

function seededShuffle(array, seed) {
  let m = array.length;
  let t;
  let i;
  let s = seed;
  while (m) {
    s = (s * 9301 + 49297) % 233280;
    const rand = s / 233280;
    i = Math.floor(rand * m--);
    t = array[m];
    array[m] = array[i];
    array[i] = t;
  }
  return array;
}

export default function Home() {
  const { user } = useAuth();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [trendingSeed] = useState(() => Math.floor(Math.random() * 100000) + 1);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/products");
      const data = await response.json().catch(() => []);
      if (!response.ok) {
        throw new Error(data.message || "Could not load products.");
      }
      setProducts(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Could not load products.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    Promise.resolve().then(() => {
      loadProducts();
    });
  }, [loadProducts]);

  const activeProducts = useMemo(
    () => products.filter((p) => p.status !== "rejected" && p.is_active !== false),
    [products]
  );

  const groups = useMemo(() => groupProducts(activeProducts), [activeProducts]);

  const trending = useMemo(() => {
    if (activeProducts.length === 0) return [];
    return seededShuffle([...activeProducts], trendingSeed).slice(0, 4);
  }, [activeProducts, trendingSeed]);

  const trendingIds = useMemo(
    () => new Set(trending.map((p) => p.id)),
    [trending]
  );

  const pickCategoryItems = useCallback(
    (items) => {
      if (items.length <= 4) return items;
      const nonTrending = items.filter((p) => !trendingIds.has(p.id));
      if (nonTrending.length >= 4) return nonTrending.slice(0, 4);
      const rest = items.filter((p) => trendingIds.has(p.id));
      return [...nonTrending, ...rest].slice(0, 4);
    },
    [trendingIds]
  );

  return (
    <main className="min-h-screen w-full overflow-x-hidden bg-[#f7f8fa] pb-14 pt-4">
      <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-[12px] px-4 sm:px-6">
        {/* Same TARGET A Hero without Login Card */}
        <section className="relative overflow-hidden rounded-[20px] bg-[#142318] md:aspect-[3.4/1]">
          <img
            src="/assets/home/hero-people.png"
            alt="Smiling shoppers carrying BuyWise bags"
            className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[66%] object-cover object-[center_20%] md:block"
            style={{
              WebkitMaskImage:
                "linear-gradient(to right, transparent 0%, black 24%, black 100%)",
              maskImage:
                "linear-gradient(to right, transparent 0%, black 24%, black 100%)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(90deg,#122416_0%,#122416_34%,rgba(18,36,22,0.52)_55%,rgba(18,36,22,0)_74%)] md:block"
          />

          <div className="relative z-10 flex h-full flex-col justify-center px-6 py-8 md:px-[4%]">
            {user?.name && (
              <p className="mb-1 text-xs font-medium text-[#96E5AC]">
                Welcome back, {user.name.split(" ")[0]}
              </p>
            )}
            <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-[#66BB7E]">
              MARKETPLACE
            </p>
            <h1 className="mt-2 font-extrabold leading-[1.0] tracking-tight text-white text-[clamp(36px,4.8vw,64px)]">
              Shop Smarter.
              <span className="block text-[#96E5AC]">Live Better.</span>
            </h1>
            <p className="mt-3 max-w-[440px] text-[15px] leading-snug text-white/95 sm:text-[17px]">
              Discover premium products, unbeatable prices and a seamless
              shopping experience.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <a
                href="#trending-products"
                className="inline-flex h-[46px] items-center gap-2 rounded-full bg-[#168A4D] px-6 text-[14px] font-semibold text-white transition hover:bg-[#127340]"
              >
                <ShoppingCart size={16} />
                <span>Shop Now</span>
                <ArrowRight size={15} />
              </a>
              <Link
                to="/products/phones"
                className="inline-flex h-[46px] items-center rounded-full border border-white/60 bg-black/10 px-6 text-[14px] font-semibold text-white transition hover:bg-white/15"
              >
                Explore Deals
              </Link>
            </div>
          </div>
        </section>

        {/* Three Promo Panels: Phones, Fashion, Gaming */}
        <PromoPanels />
      </div>

      {/* Product Sections */}
      {loading && activeProducts.length === 0 ? (
        <section className="mx-auto mt-10 max-w-[1280px] px-4 sm:px-6">
          <ProductGrid>
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-80 animate-pulse rounded-xl border border-[#e2e8f0] bg-white"
              />
            ))}
          </ProductGrid>
        </section>
      ) : error && activeProducts.length === 0 ? (
        <section className="mx-auto mt-10 max-w-[1280px] px-4 sm:px-6">
          <div className="rounded-2xl border border-red-200 bg-white p-10 text-center">
            <p className="font-medium text-red-600">{error}</p>
            <button
              type="button"
              onClick={loadProducts}
              className="mt-4 rounded-xl border border-[#e2e8f0] bg-white px-5 py-2 text-sm font-semibold text-[#0f172a] hover:bg-[#f1f3f5]"
            >
              Retry
            </button>
          </div>
        </section>
      ) : (
        <div className="mx-auto mt-10 max-w-[1280px] space-y-12 px-4 sm:px-6">
          {/* Trending Products */}
          <section id="trending-products">
            <div className="mb-6 flex items-baseline justify-between gap-4">
              <h2 className="text-2xl font-bold tracking-tight text-[#0f172a] sm:text-3xl">
                Trending Products
              </h2>
              <Link
                to="/search?q=a"
                className="text-sm font-semibold text-[#168A4D] hover:underline"
              >
                View All →
              </Link>
            </div>
            <ProductGrid>
              {trending.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </ProductGrid>
          </section>

          {/* Category Sections: Phones, Fashion, Gaming */}
          {["phones", "fashion", "gaming"].map((groupKey) => {
            const items = pickCategoryItems(groups[groupKey] || []);
            if (items.length === 0) return null;
            const title = getGroupLabel(groupKey);
            return (
              <section key={groupKey}>
                <div className="mb-6 flex items-baseline justify-between gap-4">
                  <h2 className="text-2xl font-bold tracking-tight text-[#0f172a] sm:text-3xl">
                    {title}
                  </h2>
                  <Link
                    to={getGroupRoute(groupKey)}
                    className="text-sm font-semibold text-[#168A4D] hover:underline"
                  >
                    View All →
                  </Link>
                </div>
                <ProductGrid>
                  {items.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </ProductGrid>
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}

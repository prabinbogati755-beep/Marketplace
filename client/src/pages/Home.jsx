import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Heart } from "lucide-react";

import {
  categorizeProduct,
  getGroupLabel,
  getGroupRoute,
  groupProducts,
} from "../lib/categoryUtils";
import { resolveProductImage } from "../lib/productImage";
import { useAuth } from "../hooks/useAuth";
import { useCart } from "../hooks/useCart";
import { useToast } from "../hooks/useToast";
import { useWishlist } from "../hooks/useWishlist";
import { useCustomerActionBlocker } from "../hooks/useCustomerActionBlocker";
import ProductTrustBadge from "../components/common/ProductTrustBadge";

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

function EditorialProductTile({ product, wide = false }) {
  const { has: inWishlist, toggle: toggleWishlist } = useWishlist();
  const { addItem } = useCart();
  const toast = useToast();
  const { requireAuth } = useAuth();
  const blockCustomerAction = useCustomerActionBlocker();
  const liked = inWishlist(product.id);
  const imageUrl = resolveProductImage(product, product.category);
  const outOfStock = product.stock !== undefined && Number(product.stock) <= 0;

  function handleWishlist(e) {
    e.preventDefault();
    e.stopPropagation();
    if (
      blockCustomerAction(
        "Wishlists are only available to customer accounts."
      )
    ) {
      return;
    }
    requireAuth(() => toggleWishlist(product.id));
  }

  function handleAddToCart(e) {
    e.preventDefault();
    e.stopPropagation();
    if (outOfStock) return;
    if (
      blockCustomerAction(
        "Cart and checkout are only available to customer accounts."
      )
    ) {
      return;
    }
    requireAuth(() => {
      addItem(product.id, 1);
      toast(`${product.name} added to cart.`, "success");
    });
  }

  return (
    <div className={`flex flex-col ${wide ? "lg:col-span-2" : ""}`}>
      <Link
        to={`/product/${product.id}`}
        className="group block focus:outline-none"
      >
        <div
          className={`relative flex items-center justify-center overflow-hidden rounded-[24px] bg-surface ${
            wide ? "aspect-[4/5] lg:aspect-[1.63/1]" : "aspect-[4/5]"
          }`}
        >
          <ProductTrustBadge
            product={product}
            className="absolute left-3 top-3 z-10 shadow-sm"
          />
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={product.name}
              loading="lazy"
              className="h-full w-full object-contain p-[8%] mix-blend-multiply transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <span className="t-small">No image</span>
          )}

          <button
            type="button"
            onClick={handleWishlist}
            aria-label={liked ? "Remove from wishlist" : "Add to wishlist"}
            aria-pressed={liked}
            className={`absolute right-3 top-3 flex h-[34px] w-[34px] items-center justify-center rounded-full text-white transition ${
              liked
                ? "bg-[#F46262]"
                : "bg-[rgba(120,120,120,0.55)] hover:bg-[rgba(90,90,90,0.75)]"
            }`}
          >
            <Heart size={16} fill={liked ? "currentColor" : "none"} />
          </button>
        </div>

        <div className="mt-2.5 space-y-1">
          <h3 className="t-product line-clamp-2 group-hover:underline">
            {product.name}
          </h3>
          <div className="t-num">
            Rs.{" "}
            {Number(product.price || 0).toLocaleString("en-US", {
              maximumFractionDigits: 2,
            })}
          </div>
        </div>
      </Link>

      <button
        type="button"
        onClick={handleAddToCart}
        disabled={outOfStock}
        className="btn-outline btn-sm mt-2.5 w-fit"
      >
        {outOfStock ? "Out of stock" : "Add to cart"}
      </button>
    </div>
  );
}

export default function Home() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [trendingSeed] = useState(() => Math.floor(Math.random() * 100000) + 1);
  const [trendingHistory] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("buywise_trending_ids") || "[]");
      return new Set(Array.isArray(saved) ? saved.map(Number) : []);
    } catch {
      return new Set();
    }
  });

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
    () =>
      products.filter((p) => p.status !== "rejected" && p.is_active !== false),
    [products]
  );

  const groups = useMemo(() => groupProducts(activeProducts), [activeProducts]);

  const chipOptions = useMemo(() => {
    const base = [{ key: "all", label: "ALL" }];
    ["phones", "fashion", "gaming"].forEach((k) => {
      if ((groups[k] || []).length > 0) {
        base.push({ key: k, label: getGroupLabel(k).toUpperCase() });
      }
    });
    return base;
  }, [groups]);

  const shuffledAll = useMemo(() => {
    if (activeProducts.length === 0) return [];
    const unseen = activeProducts.filter((product) => !trendingHistory.has(Number(product.id)));
    const seen = activeProducts.filter((product) => trendingHistory.has(Number(product.id)));
    return [
      ...seededShuffle([...unseen], trendingSeed),
      ...seededShuffle([...seen], trendingSeed + 101),
    ];
  }, [activeProducts, trendingHistory, trendingSeed]);

  const filteredTrending = useMemo(() => {
    const pool =
      activeFilter === "all"
        ? shuffledAll
        : shuffledAll.filter((p) => categorizeProduct(p) === activeFilter);
    return pool.slice(0, activeFilter === "all" ? 6 : 5);
  }, [activeFilter, shuffledAll]);

  useEffect(() => {
    localStorage.setItem(
      "buywise_trending_ids",
      JSON.stringify(filteredTrending.map((product) => Number(product.id)))
    );
  }, [filteredTrending]);

  const trendingIds = useMemo(
    () => new Set(filteredTrending.map((p) => p.id)),
    [filteredTrending]
  );

  const pickCategoryItems = useCallback(
    (items) => {
      if (items.length <= 4) return items;
      const nonTrending = items.filter((p) => !trendingIds.has(p.id));
      if (nonTrending.length >= 4) return nonTrending.slice(0, 4);
      return [
        ...nonTrending,
        ...items.filter((p) => trendingIds.has(p.id)),
      ].slice(0, 4);
    },
    [trendingIds]
  );

  return (
    <main className="min-h-screen w-full overflow-x-hidden bg-page pb-16 pt-4">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        {/* Bento Block 1 (top): 2.72fr / 1fr */}
        <section
          data-testid="editorial-bento-1"
          className="grid grid-cols-1 gap-[10px] lg:grid-cols-[2.72fr_1fr]"
        >
          {/* Left Hero Tile */}
          <div
            data-testid="editorial-hero"
            className="relative aspect-[1.242/1] overflow-hidden rounded-[28px] bg-surface"
          >
            <img
              src="/assets/home/editorial/editorial-hero-woman.jpg"
              alt="Color of Summer Outfit"
              width={994}
              height={800}
              className="h-full w-full object-cover object-[60%_50%]"
            />
            <div className="absolute left-[6.3%] top-[8.1%] max-w-[75%]">
              <h1 className="t-hero whitespace-pre-line text-white">
                {"Color of\nSummer\nOutfit"}
              </h1>
              <p className="t-body mt-4 max-w-[18em] text-white/95 sm:mt-6">
                100+ Collections for your outfit inspirations in this summer
              </p>
              <Link
                to="/products/fashion"
                className="btn mt-4 sm:mt-5 sm:min-w-[240px]"
              >
                VIEW COLLECTIONS
              </Link>
            </div>
          </div>

          {/* Right Column: Two Stacked Tiles */}
          <div className="grid grid-cols-2 gap-[10px] lg:grid-cols-1 lg:grid-rows-2">
            <Link
              to="/products/fashion"
              data-testid="editorial-outdoor"
              className="group relative aspect-[0.925/1] overflow-hidden rounded-[28px] bg-surface lg:aspect-auto"
            >
              <img
                src="/assets/home/editorial/editorial-outdoor-cyclist.jpg"
                alt="Outdoor Active"
                width={592}
                height={640}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <span className="t-h3 absolute left-[8%] top-[7.5%] whitespace-pre-line text-ink">
                {"Outdoor\nActive"}
              </span>
            </Link>

            <Link
              to="/products/fashion"
              data-testid="editorial-comfort"
              className="group relative aspect-[0.925/1] overflow-hidden rounded-[28px] bg-surface lg:aspect-auto"
            >
              <img
                src="/assets/home/editorial/editorial-casual-comfort.jpg"
                alt="Casual Comfort"
                width={900}
                height={973}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <span className="t-h3 absolute left-[8%] top-[7.5%] whitespace-pre-line text-ink">
                {"Casual\nComfort"}
              </span>
            </Link>
          </div>
        </section>

        {/* Bento Block 2: 0.66fr / 1fr / 1fr */}
        <section
          data-testid="editorial-bento-2"
          className="mt-[10px] grid grid-cols-1 gap-[10px] sm:grid-cols-2 lg:grid-cols-[0.66fr_1fr_1fr]"
        >
          {/* Text Block */}
          <div
            data-testid="editorial-casual-text"
            className="flex flex-col justify-center py-6 sm:col-span-2 lg:col-span-1 lg:py-0 lg:pr-4"
          >
            <h2 className="t-display whitespace-pre-line">
              {"Casual\nInspirations"}
            </h2>
            <p className="t-body mt-4 max-w-[260px]">
              Our favorite combinations for casual outfit that can inspire you to
              apply on your daily activity.
            </p>
            <Link
              to="/products/fashion"
              className="btn-outline mt-6 w-fit sm:min-w-[240px]"
            >
              BROWSE INSPIRATIONS
            </Link>
          </div>

          {/* Say it with Shirt */}
          <Link
            to="/products/fashion"
            data-testid="editorial-say-it"
            className="group relative aspect-[1.26/1] overflow-hidden rounded-[24px] bg-surface"
          >
            <img
              src="/assets/home/editorial/editorial-say-it-shirt.jpg"
              alt="Say it with Shirt"
              width={736}
              height={584}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "linear-gradient(to top, rgba(0,0,0,.38), transparent 60%)",
              }}
            />
            <span
              className="t-h3 absolute bottom-[6%] left-[6%] whitespace-pre-line text-white"
              style={{ color: "#FFFFFF" }}
            >
              {"Say it\nwith Shirt"}
            </span>
            <ArrowUpRight
              size={26}
              strokeWidth={1.5}
              className="absolute bottom-[9%] right-[7%] text-white transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            />
          </Link>

          {/* Funky never get old */}
          <Link
            to="/products/fashion"
            data-testid="editorial-funky"
            className="group relative aspect-[1.26/1] overflow-hidden rounded-[24px] bg-surface"
          >
            <img
              src="/assets/home/editorial/editorial-funky-jacket.jpg"
              alt="Funky never get old"
              width={1200}
              height={948}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "linear-gradient(to top, rgba(0,0,0,.38), transparent 60%)",
              }}
            />
            <span
              className="t-h3 absolute bottom-[6%] left-[6%] whitespace-pre-line text-white"
              style={{ color: "#FFFFFF" }}
            >
              {"Funky never\nget old"}
            </span>
            <ArrowUpRight
              size={26}
              strokeWidth={1.5}
              className="absolute bottom-[9%] right-[7%] text-white transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            />
          </Link>
        </section>

        {/* Divider */}
        <hr className="my-7 border-line" />

        {/* Trending Section */}
        <section id="trending-section">
          <div
            data-testid="editorial-trending-header"
            className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <h2 className="t-h2">Trending</h2>

            <div className="flex gap-2 overflow-x-auto pb-1">
              {chipOptions.map((chip) => {
                const isActive = activeFilter === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setActiveFilter(chip.key)}
                    aria-pressed={isActive}
                    className={`chip shrink-0 whitespace-nowrap ${
                      isActive ? "is-active" : ""
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

          {loading && activeProducts.length === 0 ? (
            <div className="grid grid-cols-2 gap-[10px] lg:grid-cols-4">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="aspect-[4/5] animate-pulse rounded-[24px] bg-surface"
                />
              ))}
            </div>
          ) : error && activeProducts.length === 0 ? (
            <div className="rounded-[24px] border border-red-200 bg-panel p-10 text-center">
              <p className="t-body text-red-700">{error}</p>
              <button
                type="button"
                onClick={loadProducts}
                className="btn-outline mt-4"
              >
                Retry
              </button>
            </div>
          ) : filteredTrending.length === 0 ? (
            <div className="rounded-[24px] border border-dashed border-line p-12 text-center t-body">
              No products found for this filter.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-[10px] gap-y-6 lg:grid-cols-4">
              {filteredTrending.map((product, idx) => (
                <EditorialProductTile
                  key={product.id}
                  product={product}
                  wide={idx === 2 && filteredTrending.length >= 3}
                />
              ))}
            </div>
          )}
        </section>

        {/* Category Rows: Phones, Fashion, Gaming (heading itself is the link, no "View all") */}
        {!loading &&
          !error &&
          ["phones", "fashion", "gaming"].map((groupKey) => {
            const items = pickCategoryItems(groups[groupKey] || []);
            if (items.length === 0) return null;
            const title = getGroupLabel(groupKey);
            return (
              <section key={groupKey} className="mt-14">
                <div className="mb-5">
                  <Link
                    to={getGroupRoute(groupKey)}
                    className="t-h2 no-underline hover:opacity-75"
                  >
                    {title}
                  </Link>
                </div>
                <div className="grid grid-cols-2 gap-x-[10px] gap-y-6 lg:grid-cols-4">
                  {items.map((product) => (
                    <EditorialProductTile key={product.id} product={product} />
                  ))}
                </div>
              </section>
            );
          })}
      </div>
    </main>
  );
}

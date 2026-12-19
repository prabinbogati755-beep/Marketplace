import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Search,
  ShoppingCart,
  Heart,
  Languages,
  X,
} from "lucide-react";

import { useAuth } from "../../hooks/useAuth";
import { useCart } from "../../hooks/useCart";
import { useWishlist } from "../../hooks/useWishlist";
import { useLanguage } from "../../hooks/useLanguage";

// Resolve product image assets for wishlist items.
const wishlistAssetImages = import.meta.glob(
  "../../assets/products/**/*.{jpg,jpeg,png,webp}",
  {
    eager: true,
    query: "?url",
    import: "default",
  }
);

function firstImageValue(value) {
  if (typeof value === "string") return value;

  if (value && typeof value === "object") {
    return (
      value.image_url ||
      value.url ||
      value.src ||
      value.image ||
      null
    );
  }

  return null;
}

function resolveWishlistImage(item, catalogProduct) {
  const product = catalogProduct || {};

  const possibleImages = [
    item?.image,
    product.image,
    ...(Array.isArray(product.images)
      ? product.images.map(firstImageValue)
      : []),
  ]
    .map(firstImageValue)
    .filter(Boolean);

  const assetEntries = Object.entries(wishlistAssetImages);

  for (const raw of possibleImages) {
    if (/^(https?:|data:|blob:)/i.test(raw)) {
      return raw;
    }

    const normalized = raw
      .replace(/\\/g, "/")
      .split(/[?#]/)[0]
      .toLowerCase();

    const basename = normalized.split("/").pop();

    if (
      product.category &&
      product.image_folder &&
      product.image
    ) {
      const expected =
        `../../assets/products/${String(product.category).toLowerCase()}/${product.image_folder}/${product.image}`.toLowerCase();

      if (wishlistAssetImages[expected]) {
        return wishlistAssetImages[expected];
      }
    }

    const match = assetEntries.find(([path]) => {
      const key = path.toLowerCase();

      return (
        key === normalized ||
        key.endsWith(`/${normalized}`) ||
        key.endsWith(`/${basename}`)
      );
    });

    if (match) return match[1];

    if (raw.startsWith("/")) {
      return `${raw}`;
    }

    if (/^(uploads|images)\//i.test(raw)) {
      return `/${raw}`;
    }
  }

  return null;
}

function Navbar() {
  const [searchText, setSearchText] = useState("");
  const [wishOpen, setWishOpen] = useState(false);

  const wishRef = useRef(null);
  const navigate = useNavigate();

  const { user, seller, logout, requireAuth } = useAuth();
  const { pendingCount } = useCart();
  const { items: wishItems, remove: removeWish } = useWishlist();

  const { language, setLanguage, t } = useLanguage();

  const [catalogProducts, setCatalogProducts] = useState([]);

  // Load product data for wishlist image fallback.
  useEffect(() => {
    let active = true;

    fetch("/api/products")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Could not load product images.");
        }

        return response.json();
      })
      .then((data) => {
        if (active && Array.isArray(data)) {
          setCatalogProducts(data);
        }
      })
      .catch((error) => {
        console.error("Wishlist image fallback failed:", error);
      });

    return () => {
      active = false;
    };
  }, []);

  // Close wishlist dropdown when clicking outside or pressing Escape.
  useEffect(() => {
    if (!wishOpen) return;

    const onClick = (event) => {
      if (
        wishRef.current &&
        !wishRef.current.contains(event.target)
      ) {
        setWishOpen(false);
      }
    };

    const onKey = (event) => {
      if (event.key === "Escape") {
        setWishOpen(false);
      }
    };

    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [wishOpen]);

  const handleSearch = (event) => {
    event.preventDefault();

    const query = searchText.trim();

    if (!query) return;

    navigate(`/search?q=${encodeURIComponent(query)}`);
  };

  const handleLanguageChange = (event) => {
    setLanguage(event.target.value);
  };

  return (
    <nav className="bg-[#131921] text-white shadow-lg">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-3 md:flex-nowrap md:gap-4 md:px-6">

        {/* LEFT: Logo and language selector */}
        <div className="flex shrink-0 items-center gap-2 md:gap-5">

          {/* Logo */}
          <div
            className="cursor-pointer"
            onClick={() => navigate("/home")}
          >
            <h1 className="text-3xl font-extrabold">
              <span className="text-blue-500">Buy</span>
              <span className="text-orange-400">Wise</span>
            </h1>

            <p className="text-xs text-gray-300">
              {t("marketplace")}
            </p>
          </div>

          {/* Language dropdown */}
          <div className="hidden items-center gap-2 sm:flex">
            <Languages
              size={24}
              className="shrink-0 text-white"
            />

            <div className="flex min-w-0 flex-col">
              <label
                htmlFor="buywise-language"
                className="text-xs text-gray-300"
              >
                {t("language")}
              </label>

              <select
                id="buywise-language"
                value={language}
                onChange={handleLanguageChange}
                aria-label="Choose website language"
                className="max-w-[125px] cursor-pointer rounded bg-transparent py-1 text-sm font-semibold text-white outline-none focus:ring-1 focus:ring-orange-400"
              >
                <option
                  value="en"
                  className="bg-white text-black"
                >
                  English
                </option>

                <option
                  value="ne"
                  className="bg-white text-black"
                >
                  नेपाली
                </option>
              </select>
            </div>
          </div>
        </div>

        {/* SEARCH */}
        <form
          onSubmit={handleSearch}
          className="order-3 flex min-w-0 basis-full overflow-hidden rounded-md bg-white md:order-none md:max-w-[550px] md:flex-1"
        >
          <input
            type="search"
            value={searchText}
            onChange={(event) =>
              setSearchText(event.target.value)
            }
            placeholder={t("searchPlaceholder")}
            className="min-w-0 flex-1 px-4 py-3 text-black outline-none"
            aria-label={t("search")}
          />

          <button
            type="submit"
            aria-label={t("search")}
            className="bg-orange-400 px-5 transition hover:bg-orange-500"
          >
            <Search className="text-black" />
          </button>
        </form>

        {/* RIGHT: Wishlist, account and cart */}
        <div className="flex shrink-0 items-center gap-2 md:gap-6">

          {/* Wishlist */}
          <div className="relative" ref={wishRef}>
            <button
              type="button"
              aria-label={t("wishlist")}
              aria-expanded={wishOpen}
              onClick={() =>
                requireAuth(
                  () => setWishOpen((open) => !open),
                  t("wishlistLoginMessage")
                )
              }
              className="relative block hover:text-red-400"
            >
              <Heart
                size={28}
                fill={
                  wishItems.length > 0
                    ? "currentColor"
                    : "none"
                }
                className={
                  wishItems.length > 0
                    ? "text-red-400"
                    : ""
                }
              />

              {wishItems.length > 0 && (
                <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs text-white">
                  {wishItems.length}
                </span>
              )}
            </button>

            {wishOpen && (
              <div className="absolute right-0 top-full z-[9000] mt-3 w-80 overflow-hidden rounded-xl bg-white text-slate-900 shadow-2xl ring-1 ring-black/10">
                <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                  <p className="font-semibold">
                    {t("myWishlist")}
                  </p>

                  <p className="text-xs text-slate-500">
                    {wishItems.length}{" "}
                    {wishItems.length === 1
                      ? t("item")
                      : t("items")}
                  </p>
                </div>

                {wishItems.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-slate-500">
                    {t("emptyWishlist")}
                  </p>
                ) : (
                  <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
                    {wishItems.map((item) => {
                      const catalogProduct =
                        catalogProducts.find(
                          (product) =>
                            String(product.id) ===
                            String(item.id)
                        );

                      const wishlistImage =
                        resolveWishlistImage(
                          item,
                          catalogProduct
                        );

                      return (
                        <li
                          key={item.id}
                          className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setWishOpen(false);
                              navigate(`/product/${item.id}`);
                            }}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                          >
                            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                              {wishlistImage ? (
                                <img
                                  src={wishlistImage}
                                  alt={item.name}
                                  loading="lazy"
                                  className="h-full w-full object-contain p-1"
                                  onError={(event) => {
                                    event.currentTarget.style.display =
                                      "none";
                                  }}
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                                  {t("noImage")}
                                </div>
                              )}
                            </div>

                            <div className="min-w-0">
                              <p className="line-clamp-2 text-sm font-medium leading-snug">
                                {item.name}
                              </p>

                              <p className="text-sm font-bold text-slate-900">
                                Rs.{" "}
                                {Number(
                                  item.price
                                ).toLocaleString("en-US", {
                                  maximumFractionDigits: 2,
                                })}
                              </p>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              removeWish(item.id)
                            }
                            aria-label={t("removeFromWishlist", {
                              name: item.name,
                            })}
                            className="shrink-0 rounded-full p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <X size={16} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Sign In / Account */}
          {user ? (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate("/account")}
                className="whitespace-nowrap text-sm"
              >
                {t("hi")}, {user.name.split(" ")[0]}
              </button>
              {user.role === "admin" && (
                <button type="button" onClick={() => navigate("/admin")} className="text-sm font-semibold">
                  Admin
                </button>
              )}
              {(user.role === "seller" || seller) && (
                <button type="button" onClick={() => navigate("/seller")} className="text-sm font-semibold">
                  Seller
                </button>
              )}

              <button
                type="button"
                onClick={logout}
                className="rounded-full bg-yellow-400 px-4 py-2 font-semibold text-black transition hover:bg-yellow-300"
              >
                {t("logout")}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() =>
                requireAuth(null, t("loginGeneric"))
              }
              className="rounded-full bg-yellow-400 px-5 py-2 font-semibold text-black transition hover:bg-yellow-300"
            >
              {t("login")}
            </button>
          )}

          {/* Cart */}
          <button
            type="button"
            aria-label={t("shoppingCart")}
            className="relative"
            onClick={() =>
              requireAuth(
                () => navigate("/cart"),
                t("cartLoginMessage")
              )
            }
          >
            <ShoppingCart size={28} />

            {pendingCount > 0 && (
              <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs text-white">
                {pendingCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </nav>
  );
}

export default Navbar;
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Search,
  ShoppingCart,
  Heart,
  Languages,
  Store,
  Headphones,
  X,
} from "lucide-react";

import { useAuth } from "../../hooks/useAuth";
import { useCart } from "../../hooks/useCart";
import { useWishlist } from "../../hooks/useWishlist";
import { useLanguage } from "../../hooks/useLanguage";
import { useToast } from "../../hooks/useToast";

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
  const [supportOpen, setSupportOpen] = useState(false);
  const [sellerModalOpen, setSellerModalOpen] = useState(false);
  const [sellerForm, setSellerForm] = useState({
    store_name: "",
    store_description: "",
    contact_email: "",
    contact_phone: "",
    business_address: "",
  });
  const [sellerSubmitting, setSellerSubmitting] = useState(false);

  const wishRef = useRef(null);
  const navigate = useNavigate();

  const { user, seller, token, logout, requireAuth } = useAuth();
  const { pendingCount } = useCart();
  const { items: wishItems, remove: removeWish } = useWishlist();
  const { showToast } = useToast();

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

        {/* SEARCH (compact) */}
        <form
          onSubmit={handleSearch}
          className="order-3 flex min-w-0 basis-full overflow-hidden rounded-md bg-white md:order-none md:max-w-[360px] lg:max-w-[420px] md:flex-1"
        >
          <input
            type="search"
            value={searchText}
            onChange={(event) =>
              setSearchText(event.target.value)
            }
            placeholder={t("searchPlaceholder")}
            className="min-w-0 flex-1 px-3 py-2 text-sm text-black outline-none"
            aria-label={t("search")}
          />

          <button
            type="submit"
            aria-label={t("search")}
            className="bg-orange-400 px-3.5 transition hover:bg-orange-500"
          >
            <Search size={18} className="text-black" />
          </button>
        </form>

        {/* RIGHT: Become Seller, Support, Wishlist, Account and Cart */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3 md:gap-4">
          {/* Become Seller */}
          <button
            type="button"
            onClick={() => {
              if (user?.role === "seller" || seller?.status === "approved") {
                navigate("/seller/products");
                return;
              }
              requireAuth(() => {
                setSellerForm((prev) => ({
                  ...prev,
                  contact_email: user?.email || prev.contact_email,
                  contact_phone: user?.phone || prev.contact_phone,
                }));
                setSellerModalOpen(true);
              }, t("sellerLoginMessage"));
            }}
            className="hidden items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-white/10 sm:inline-flex md:text-sm"
          >
            <Store size={16} className="text-orange-400" />
            <span>{t("becomeSeller")}</span>
          </button>

          {/* Support */}
          <button
            type="button"
            onClick={() => setSupportOpen(true)}
            className="hidden items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-white/10 sm:inline-flex md:text-sm"
          >
            <Headphones size={16} className="text-orange-400" />
            <span>{t("support")}</span>
          </button>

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
            <div className="flex items-center gap-2 md:gap-3">
              <button
                type="button"
                onClick={() => navigate("/account")}
                className="flex items-center gap-2 whitespace-nowrap rounded-full px-2 py-1 text-sm hover:bg-white/10"
              >
                {user.avatar_url ? (
                  <img
                    src={user.avatar_url}
                    alt={user.name}
                    className="h-7 w-7 rounded-full object-cover ring-1 ring-white/40"
                  />
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-orange-400 text-xs font-bold text-black">
                    {(user.name || "U").charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="hidden sm:inline">
                  {t("hi")}, {user.name.split(" ")[0]}
                </span>
              </button>
              {user.role === "admin" && (
                <button
                  type="button"
                  onClick={() => navigate("/admin/dashboard")}
                  className="rounded-md bg-white/10 px-2.5 py-1 text-xs font-semibold hover:bg-white/20"
                >
                  Admin
                </button>
              )}
              {(user.role === "seller" || seller?.status === "approved") && (
                <button
                  type="button"
                  onClick={() => navigate("/seller/products")}
                  className="rounded-md bg-white/10 px-2.5 py-1 text-xs font-semibold hover:bg-white/20"
                >
                  Seller
                </button>
              )}

              <button
                type="button"
                onClick={logout}
                className="rounded-full bg-yellow-400 px-3.5 py-1.5 text-xs font-semibold text-black transition hover:bg-yellow-300 md:text-sm"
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
              className="rounded-full bg-yellow-400 px-4 py-1.5 text-sm font-semibold text-black transition hover:bg-yellow-300"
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
            <ShoppingCart size={26} />

            {pendingCount > 0 && (
              <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs text-white">
                {pendingCount}
              </span>
            )}
          </button>
        </div>

        {/* Mobile quick links for Become Seller & Support */}
        <div className="order-4 flex basis-full items-center justify-end gap-4 border-t border-white/10 pt-2 text-xs sm:hidden">
          <button
            type="button"
            onClick={() => {
              if (user?.role === "seller" || seller?.status === "approved") {
                navigate("/seller/products");
                return;
              }
              requireAuth(() => setSellerModalOpen(true), t("sellerLoginMessage"));
            }}
            className="inline-flex items-center gap-1 text-slate-200 hover:text-orange-400"
          >
            <Store size={14} className="text-orange-400" />
            <span>{t("becomeSeller")}</span>
          </button>
          <button
            type="button"
            onClick={() => setSupportOpen(true)}
            className="inline-flex items-center gap-1 text-slate-200 hover:text-orange-400"
          >
            <Headphones size={14} className="text-orange-400" />
            <span>{t("support")}</span>
          </button>
        </div>
      </div>

      {/* Support Modal */}
      {supportOpen && (
        <div
          className="fixed inset-0 z-[9500] flex items-center justify-center bg-black/50 p-4"
          onClick={() => setSupportOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-6 text-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-lg font-bold">BuyWise Support</h2>
              <button
                type="button"
                onClick={() => setSupportOpen(false)}
                aria-label="Close support modal"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm text-slate-600">
              <p>Need help with an order, delivery, or seller listing? Reach our team anytime:</p>
              <div className="rounded-lg bg-slate-50 p-3 text-slate-800">
                <p><span className="font-semibold">Email:</span> support@buywise.local</p>
                <p className="mt-1"><span className="font-semibold">Hours:</span> Sun–Fri, 9:00 AM – 6:00 PM</p>
              </div>
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    setSupportOpen(false);
                    navigate("/cart");
                  }}
                  className="w-full rounded-lg bg-[#131921] px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  View My Orders & Cart
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Become Seller Modal */}
      {sellerModalOpen && (
        <div
          className="fixed inset-0 z-[9500] flex items-center justify-center bg-black/50 p-4"
          onClick={() => setSellerModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-6 text-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-lg font-bold">Become a BuyWise Seller</h2>
              <button
                type="button"
                onClick={() => setSellerModalOpen(false)}
                aria-label="Close seller application modal"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            {seller?.status === "pending" ? (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                Your seller application for <strong>{seller.store_name}</strong> is currently pending admin review.
              </div>
            ) : (
              <form
                className="mt-4 space-y-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSellerSubmitting(true);
                  try {
                    const res = await fetch("/api/seller/apply", {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`,
                      },
                      body: JSON.stringify(sellerForm),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) throw new Error(data.message || "Application failed.");
                    showToast("Seller application submitted for review.", "success");
                    setSellerModalOpen(false);
                  } catch (err) {
                    showToast(err.message, "error");
                  } finally {
                    setSellerSubmitting(false);
                  }
                }}
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Store name</label>
                  <input
                    required
                    value={sellerForm.store_name}
                    onChange={(e) => setSellerForm({ ...sellerForm, store_name: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                    placeholder="e.g. Kathmandu Tech Hub"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Contact email</label>
                  <input
                    type="email"
                    required
                    value={sellerForm.contact_email}
                    onChange={(e) => setSellerForm({ ...sellerForm, contact_email: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Contact phone</label>
                  <input
                    required
                    value={sellerForm.contact_phone}
                    onChange={(e) => setSellerForm({ ...sellerForm, contact_phone: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                    placeholder="98XXXXXXXX"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Business address</label>
                  <input
                    required
                    value={sellerForm.business_address}
                    onChange={(e) => setSellerForm({ ...sellerForm, business_address: e.target.value })}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                    placeholder="City, Street"
                  />
                </div>
                <button
                  type="submit"
                  disabled={sellerSubmitting}
                  className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {sellerSubmitting ? "Submitting..." : "Submit Application"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}

export default Navbar;
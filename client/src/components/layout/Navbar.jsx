import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Search,
  ShoppingCart,
  Heart,
  Languages,
  Store,
  Mail,
  MapPin,
  Phone,
  Headphones,
  KeyRound,
  Eye,
  EyeOff,
  X,
  Truck,
} from "lucide-react";
import PortalAlertMenu from "./PortalAlertMenu";

import { useAuth } from "../../hooks/useAuth";
import { useCart } from "../../hooks/useCart";
import { useWishlist } from "../../hooks/useWishlist";
import { useLanguage } from "../../hooks/useLanguage";
import { useToast } from "../../hooks/useToast";
import { useCustomerActionBlocker } from "../../hooks/useCustomerActionBlocker";
import DeliveryAccessModal from "./DeliveryAccessModal";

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
    contact_email: "",
    contact_phone: "",
    business_address: "",
  });
  const [sellerSubmitting, setSellerSubmitting] = useState(false);
  const [sellerStatusLoading, setSellerStatusLoading] = useState(false);
  const [sellerStatusError, setSellerStatusError] = useState("");
  const [sellerSetupPassword, setSellerSetupPassword] = useState("");
  const [sellerSetupConfirm, setSellerSetupConfirm] = useState("");
  const [showSellerSetupPassword, setShowSellerSetupPassword] = useState(false);
  const [showSellerSetupConfirm, setShowSellerSetupConfirm] = useState(false);
  const [sellerSetupSubmitting, setSellerSetupSubmitting] = useState(false);
  const [sellerSetupError, setSellerSetupError] = useState("");
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [deliveryAccessOpen, setDeliveryAccessOpen] = useState(false);

  const wishRef = useRef(null);
  const navigate = useNavigate();

  const { user, seller, token, logout, requireAuth, openProfile, updateSeller } = useAuth();
  const { pendingCount } = useCart();
  const { items: wishItems, remove: removeWish } = useWishlist();
  const toast = useToast();
  const blockCustomerAction = useCustomerActionBlocker();

  const { language, setLanguage, t } = useLanguage();

  const [catalogProducts, setCatalogProducts] = useState([]);

  useEffect(() => {
    if (!logoutConfirmOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setLogoutConfirmOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [logoutConfirmOpen]);

  useEffect(() => {
    if (!sellerModalOpen || !user || !token) return undefined;
    let active = true;

    fetch("/api/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message || "Could not refresh seller status.");
        if (active) updateSeller(data.seller || null);
      })
      .catch((error) => {
        if (active) setSellerStatusError(error.message);
      })
      .finally(() => {
        if (active) setSellerStatusLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sellerModalOpen, token, user, updateSeller]);

  function openSellerApplication() {
    setSellerStatusLoading(true);
    setSellerStatusError("");
    setSellerSetupPassword("");
    setSellerSetupConfirm("");
    setSellerSetupError("");
    setSellerModalOpen(true);
  }

  async function handleSellerPasswordSetup(event) {
    event.preventDefault();
    setSellerSetupError("");
    if (sellerSetupPassword !== sellerSetupConfirm) {
      setSellerSetupError("Passwords do not match.");
      return;
    }

    setSellerSetupSubmitting(true);
    try {
      const response = await fetch("/api/seller/setup-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ password: sellerSetupPassword }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not save your seller password.");

      updateSeller({
        ...seller,
        seller_login_id: data.seller_id,
        password_setup_pending: false,
      });
      setSellerSetupPassword("");
      setSellerSetupConfirm("");
      toast("Seller password saved. You can now sign in with your Seller ID.", "success");
      setSellerModalOpen(false);
    } catch (error) {
      setSellerSetupError(error.message);
    } finally {
      setSellerSetupSubmitting(false);
    }
  }

  function handleBecomeSeller() {
    if (user?.role === "seller") {
      navigate("/seller/products");
      return;
    }
    if (user?.role === "admin") {
      blockCustomerAction(
        "Seller applications are not available to admin accounts."
      );
      return;
    }
    if (user) {
      openSellerApplication();
      return;
    }
    requireAuth(openSellerApplication, t("sellerLoginMessage"));
  }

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
          <button
            type="button"
            onClick={() => setDeliveryAccessOpen(true)}
            aria-label="Open delivery staff access"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-white/10 sm:px-2.5 md:text-sm"
          >
            <Truck size={16} className="text-orange-400" />
            <span className="hidden sm:inline">Delivery</span>
          </button>

          {/* Become Seller */}
          {(!user || user.role === "customer") && (
            <button
              type="button"
              onClick={handleBecomeSeller}
              className="hidden items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-white/10 sm:inline-flex md:text-sm"
            >
              <Store size={16} className="text-orange-400" />
              <span>
                {seller?.status === "pending"
                  ? "Application Status"
                  : seller?.status === "approved"
                    ? seller.password_setup_pending ? "Finish Seller Setup" : "Seller Login"
                    : t("becomeSeller")}
              </span>
            </button>
          )}

          {/* Support */}
          <button
            type="button"
            onClick={() => setSupportOpen(true)}
            className="hidden items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-white/10 sm:inline-flex md:text-sm"
          >
            <Headphones size={16} className="text-orange-400" />
            <span>{t("support")}</span>
          </button>

          <PortalAlertMenu />

          {/* Wishlist */}
          <div className="relative" ref={wishRef}>
            <button
              type="button"
              aria-label={t("wishlist")}
              aria-expanded={wishOpen}
              onClick={() => {
                if (
                  blockCustomerAction(
                    "Wishlists are only available to customer accounts."
                  )
                ) {
                  setWishOpen(false);
                  return;
                }
                requireAuth(
                  () => setWishOpen((open) => !open),
                  t("wishlistLoginMessage")
                );
              }}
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

            {wishOpen && user?.role === "customer" && (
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
                            onClick={() => {
                              if (
                                blockCustomerAction(
                                  "Wishlists are only available to customer accounts."
                                )
                              ) {
                                return;
                              }
                              removeWish(item.id);
                            }}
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
                onClick={openProfile}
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
              {user.role === "seller" && (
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
                onClick={() => setLogoutConfirmOpen(true)}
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
            onClick={() => {
              if (
                blockCustomerAction(
                  "Cart and checkout are only available to customer accounts."
                )
              ) {
                return;
              }
              requireAuth(
                () => navigate("/cart"),
                t("cartLoginMessage")
              );
            }}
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
          {(!user || user.role === "customer") && (
            <button
              type="button"
              onClick={handleBecomeSeller}
              className="inline-flex items-center gap-1 text-slate-200 hover:text-orange-400"
            >
              <Store size={14} className="text-orange-400" />
              <span>
                {seller?.status === "pending"
                  ? "Application Status"
                  : seller?.status === "approved"
                    ? seller.password_setup_pending ? "Finish Seller Setup" : "Seller Login"
                    : t("becomeSeller")}
              </span>
            </button>
          )}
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

      {logoutConfirmOpen && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4"
          onClick={() => setLogoutConfirmOpen(false)}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            aria-describedby="logout-confirm-message"
            className="glass-card w-full max-w-[400px] p-6 text-center sm:p-8"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="t-label">BuyWise</p>
            <h2
              id="logout-confirm-title"
              className="mt-5 text-[clamp(1.5rem,2vw,1.9rem)] font-light leading-tight tracking-tight text-ink"
            >
              Log out?
            </h2>
            <p id="logout-confirm-message" className="t-body mt-2">
              Are you sure you want to log out of your account?
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => setLogoutConfirmOpen(false)}
                className="btn-outline"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setLogoutConfirmOpen(false);
                  logout();
                  toast("You have been logged out.", "success");
                  navigate("/", { replace: true });
                }}
                className="btn-outline"
              >
                Log out
              </button>
            </div>
          </section>
        </div>
      )}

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
                    if (
                      blockCustomerAction(
                        "Orders and checkout are only available to customer accounts."
                      )
                    ) {
                      return;
                    }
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
          className="seller-apply-overlay"
          onClick={() => setSellerModalOpen(false)}
        >
          <section
            className="seller-apply-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="seller-apply-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSellerModalOpen(false)}
              aria-label="Close seller application"
              className="seller-apply-close"
            >
              <X size={20} />
            </button>
            <p className="t-label seller-apply-brand">BuyWise</p>
            <h2 id="seller-apply-title" className="seller-apply-title">
              Become a BuyWise seller
            </h2>
            {sellerStatusLoading ? (
              <p className="seller-apply-pending">Checking your application status...</p>
            ) : sellerStatusError ? (
              <p className="seller-apply-pending" role="alert">{sellerStatusError}</p>
            ) : seller?.status === "pending" ? (
              <p className="seller-apply-pending">
                Your application for {seller.store_name} is pending review.
              </p>
            ) : seller?.status === "approved" && seller.password_setup_pending ? (
              <form className="seller-apply-form" onSubmit={handleSellerPasswordSetup}>
                <p className="seller-apply-pending">
                  Your application is approved. Your Seller ID is{" "}
                  <strong>{seller.seller_login_id}</strong>. Choose a separate password to finish setup.
                </p>
                <label className="seller-apply-field seller-password-field">
                  <KeyRound size={18} aria-hidden="true" />
                  <input
                    type={showSellerSetupPassword ? "text" : "password"}
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    required
                    value={sellerSetupPassword}
                    onChange={(event) => setSellerSetupPassword(event.target.value)}
                    placeholder="Choose a password (8+ characters)"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSellerSetupPassword((visible) => !visible)}
                    aria-label={showSellerSetupPassword ? "Hide password" : "Show password"}
                    aria-pressed={showSellerSetupPassword}
                    className="auth-eye"
                  >
                    {showSellerSetupPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </label>
                <label className="seller-apply-field seller-password-field">
                  <KeyRound size={18} aria-hidden="true" />
                  <input
                    type={showSellerSetupConfirm ? "text" : "password"}
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    required
                    value={sellerSetupConfirm}
                    onChange={(event) => setSellerSetupConfirm(event.target.value)}
                    placeholder="Confirm password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSellerSetupConfirm((visible) => !visible)}
                    aria-label={showSellerSetupConfirm ? "Hide password" : "Show password"}
                    aria-pressed={showSellerSetupConfirm}
                    className="auth-eye"
                  >
                    {showSellerSetupConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </label>
                {sellerSetupError && (
                  <p className="seller-apply-pending" role="alert">{sellerSetupError}</p>
                )}
                <p className="seller-apply-note">
                  Choose a unique password. Do not use your contact phone number.
                </p>
                <button
                  type="submit"
                  disabled={sellerSetupSubmitting}
                  className="btn-outline seller-apply-submit"
                >
                  {sellerSetupSubmitting ? "Saving..." : "Save seller password"}
                </button>
              </form>
            ) : seller?.status === "approved" ? (
              <div className="space-y-4">
                <p className="seller-apply-pending">
                  Seller setup is complete. Sign out, then log in with Seller ID{" "}
                  <strong>{seller.seller_login_id}</strong> and the password you chose.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSellerModalOpen(false);
                    logout();
                    navigate("/");
                  }}
                  className="btn-outline seller-apply-submit"
                >
                  Sign in as seller
                </button>
              </div>
            ) : (
              <form
                className="seller-apply-form"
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
                      body: JSON.stringify({
                        ...sellerForm,
                        contact_email: sellerForm.contact_email || user?.email || "",
                        contact_phone: sellerForm.contact_phone || user?.phone || "",
                      }),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) throw new Error(data.message || "Application failed.");
                    updateSeller(data);
                    toast("Seller application submitted for review.", "success");
                    setSellerModalOpen(false);
                  } catch (err) {
                    toast(err.message, "error");
                  } finally {
                    setSellerSubmitting(false);
                  }
                }}
              >
                <label className="seller-apply-field">
                  <Store size={18} aria-hidden="true" />
                  <input
                    required
                    value={sellerForm.store_name}
                    onChange={(e) => setSellerForm({ ...sellerForm, store_name: e.target.value })}
                    placeholder="Store name"
                    maxLength={120}
                  />
                </label>
                <label className="seller-apply-field">
                  <Mail size={18} aria-hidden="true" />
                  <input
                    type="email"
                    required
                    value={sellerForm.contact_email || user?.email || ""}
                    onChange={(e) => setSellerForm({ ...sellerForm, contact_email: e.target.value })}
                    placeholder="Contact email"
                    autoComplete="email"
                  />
                </label>
                <label className="seller-apply-field">
                  <Phone size={18} aria-hidden="true" />
                  <input
                    type="tel"
                    inputMode="tel"
                    required
                    value={sellerForm.contact_phone || user?.phone || ""}
                    onChange={(e) => setSellerForm({ ...sellerForm, contact_phone: e.target.value })}
                    placeholder="Contact phone"
                    autoComplete="tel"
                  />
                </label>
                <label className="seller-apply-field">
                  <MapPin size={18} aria-hidden="true" />
                  <input
                    required
                    value={sellerForm.business_address}
                    onChange={(e) => setSellerForm({ ...sellerForm, business_address: e.target.value })}
                    placeholder="Business address"
                    maxLength={500}
                  />
                </label>
                <button
                  type="submit"
                  disabled={sellerSubmitting}
                  className="btn-outline seller-apply-submit"
                >
                  {sellerSubmitting ? "Submitting..." : "Submit application"}
                </button>
              </form>
            )}
            {!seller?.status && !sellerStatusLoading && !sellerStatusError && (
              <p className="seller-apply-note">
                After approval, return here to set up your seller login without needing an email link.
              </p>
            )}
          </section>
        </div>
      )}
      {deliveryAccessOpen && (
        <DeliveryAccessModal onClose={() => setDeliveryAccessOpen(false)} />
      )}
    </nav>
  );
}

export default Navbar;
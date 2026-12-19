import { useState } from "react";
import { Minus, Plus, ShoppingBag, ShoppingCart, Trash2 } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { useAuth } from "../hooks/useAuth";
import { useCart } from "../hooks/useCart";
import { useToast } from "../hooks/useToast";
import { useLanguage } from "../hooks/useLanguage";

const productImageFiles = import.meta.glob(
  "../assets/products/**/*.{png,jpg,jpeg,webp,avif}",
  { eager: true, query: "?url", import: "default" }
);

const money = (value) =>
  `Rs. ${Number(value || 0).toLocaleString("en-US", {
    maximumFractionDigits: 2,
  })}`;

function cartImage(item) {
  if (/^https?:\/\//i.test(item.image || "")) return item.image;

  const folder = String(item.image_folder || "").trim();
  const filename = String(item.image || "").trim();
  if (!folder || !filename) return "";

  const category = String(item.category || "").trim().toLowerCase();
  const possibleSuffixes = [
    `../assets/products/${category}/${folder}/${filename}`.toLowerCase(),
    `../assets/products/${folder}/${filename}`.toLowerCase(),
  ];
  const match = Object.entries(productImageFiles).find(([path]) => {
    const normalized = path.toLowerCase();
    return possibleSuffixes.some((suffix) => normalized.endsWith(suffix));
  });
  return match?.[1] || "";
}

export default function CartPage() {
  const { user, loading: authLoading, requireAuth } = useAuth();
  const {
    cart,
    orders,
    loading,
    error,
    refresh,
    updateItem,
    removeItem,
    clearCart,
  } = useCart();
  const toast = useToast();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState(null);
  const [clearing, setClearing] = useState(false);

  async function changeQuantity(item, quantity) {
    setBusyId(item.product_id);
    try {
      await updateItem(item.product_id, quantity);
    } catch (err) {
      toast(err.message || "Could not update the cart.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(productId) {
    setBusyId(productId);
    try {
      await removeItem(productId);
    } catch (err) {
      toast(err.message || "Could not remove the item.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function clear() {
    setClearing(true);
    try {
      await clearCart();
    } catch (err) {
      toast(err.message || "Could not clear the cart.", "error");
    } finally {
      setClearing(false);
    }
  }

  if (authLoading) {
    return <main className="min-h-screen bg-[#EAEDED]" />;
  }

  if (!user) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#EAEDED] px-4 text-center">
        <span className="grid h-20 w-20 place-items-center rounded-full bg-white shadow-sm">
          <ShoppingCart size={34} className="text-slate-400" />
        </span>
        <p className="text-lg font-semibold text-slate-900">
          {t("signInToSeeCart")}
        </p>
        <p className="-mt-2 text-sm text-slate-500">{t("signInCartSub")}</p>
        <button
          type="button"
          onClick={() => requireAuth(null, t("cartLoginMessage"))}
          className="rounded-xl bg-yellow-400 px-7 py-3 font-semibold text-black shadow-lg shadow-yellow-400/30 transition hover:bg-yellow-300 active:scale-[0.97]"
        >
          {t("signIn")}
        </button>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#EAEDED] py-8">
      <div className="mx-auto w-full max-w-6xl px-4">
        <div className="mb-5 flex items-baseline justify-between">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {t("yourCart")}
          </h1>
          {cart.items.length > 0 && (
            <div className="flex gap-4">
              <button
                type="button"
                disabled={clearing}
                onClick={clear}
                className="text-sm font-medium text-red-600 hover:text-red-700 disabled:opacity-50"
              >
                Clear cart
              </button>
              <button
                type="button"
                onClick={() => navigate("/checkout")}
                className="rounded-xl bg-[#FFA41C] px-5 py-2 text-sm font-semibold text-slate-900"
              >
                Proceed to checkout
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="mb-5 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{error}</span>
            <button type="button" onClick={refresh} className="font-semibold underline">
              Retry
            </button>
          </div>
        )}

        {loading && cart.items.length === 0 ? (
          <div className="grid gap-4">
            {[0, 1].map((item) => (
              <div key={item} className="h-32 animate-pulse rounded-xl bg-white/70" />
            ))}
          </div>
        ) : cart.items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <ShoppingBag size={40} className="mx-auto text-slate-300" />
            <h3 className="mt-3 font-semibold text-slate-900">
              {t("cartEmptyTitle")}
            </h3>
            <p className="mx-auto mb-5 mt-1 max-w-sm text-sm text-slate-500">
              {t("cartEmptyHint")}
            </p>
            <Link
              to="/home"
              className="inline-block rounded-xl bg-[#FFA41C] px-6 py-3 text-sm font-semibold text-slate-900 transition hover:bg-[#F89912] active:scale-[0.97]"
            >
              {t("browseProducts")}
            </Link>
          </div>
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
            <div className="grid gap-4">
              {cart.items.map((item) => {
                const image = cartImage(item);
                const busy = busyId === item.product_id;
                return (
                  <article
                    key={item.id}
                    className="flex gap-4 rounded-xl bg-white p-4 shadow-sm"
                  >
                    <div className="h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                      {image ? (
                        <img src={image} alt="" className="h-full w-full object-contain" />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="font-semibold text-slate-900">{item.name}</h2>
                      {item.brand && (
                        <p className="text-sm text-slate-500">{item.brand}</p>
                      )}
                      <p className="mt-1 font-semibold text-slate-800">
                        {money(item.price)}
                      </p>
                      {!item.available && (
                        <p className="mt-1 text-xs font-medium text-red-600">
                          Currently unavailable
                        </p>
                      )}
                      <div className="mt-3 flex items-center justify-between gap-3">
                        <div className="inline-flex h-9 items-stretch overflow-hidden rounded-lg border border-slate-300">
                          <button
                            type="button"
                            disabled={busy || item.quantity <= 1}
                            onClick={() => changeQuantity(item, item.quantity - 1)}
                            className="flex w-9 items-center justify-center hover:bg-slate-50 disabled:opacity-40"
                            aria-label="Decrease quantity"
                          >
                            <Minus size={14} />
                          </button>
                          <span className="flex min-w-10 items-center justify-center border-x border-slate-300 text-sm">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={busy || item.quantity >= 100}
                            onClick={() => changeQuantity(item, item.quantity + 1)}
                            className="flex w-9 items-center justify-center hover:bg-slate-50 disabled:opacity-40"
                            aria-label="Increase quantity"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => remove(item.product_id)}
                          className="flex items-center gap-1 text-sm font-medium text-red-600 disabled:opacity-50"
                        >
                          <Trash2 size={15} />
                          Remove
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            <aside className="rounded-xl bg-white p-5 shadow-sm">
              <h2 className="font-bold text-slate-900">Order summary</h2>
              <div className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Items ({cart.total_items})</span>
                  <span>{money(cart.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Delivery</span>
                  <span>{money(cart.delivery_charge)}</span>
                </div>
              </div>
              <div className="mt-4 flex justify-between border-t border-slate-200 pt-4 text-lg font-bold">
                <span>Total</span>
                <span>{money(cart.total)}</span>
              </div>
            </aside>
          </div>
        )}

        {orders.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-4 text-xl font-bold text-slate-900">My orders</h2>
            <div className="grid gap-3">
              {orders.map((order) => (
                <Link
                  key={order.id}
                  to={`/orders/${order.id}`}
                  className="flex items-center justify-between rounded-xl bg-white p-4 shadow-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">Order #{order.id}</p>
                    <p className="text-sm text-slate-500">
                      {order.status} · {order.payment_method?.replace(/_/g, " ") || "Cash on Delivery"}
                    </p>
                  </div>
                  <span className="font-bold text-slate-900">{money(order.total)}</span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

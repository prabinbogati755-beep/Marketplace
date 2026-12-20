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
    return <main className="min-h-screen bg-[#f7f8fa]" />;
  }

  if (!user) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#f7f8fa] px-4 text-center">
        <span className="grid h-20 w-20 place-items-center rounded-full bg-[#ffffff] shadow-sm">
          <ShoppingCart size={34} className="text-[#94a3b8]" />
        </span>
        <p className="text-lg font-bold text-[#0f172a]">
          {t("signInToSeeCart")}
        </p>
        <p className="-mt-2 text-sm text-[#475569]">{t("signInCartSub")}</p>
        <button
          type="button"
          onClick={() => requireAuth(null, t("cartLoginMessage"))}
          className="rounded-xl bg-[#ffa41c] px-7 py-3 font-bold text-[#0f172a] shadow-lg shadow-[#ffa41c]/30 transition hover:bg-[#f89912] active:scale-[0.97]"
        >
          {t("signIn")}
        </button>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f7f8fa] py-8 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-6xl">
        <div className="mb-6 flex items-baseline justify-between">
          <h1 className="text-[#0f172a] font-bold text-2xl tracking-tight">
            {t("yourCart")}
          </h1>
          {cart.items.length > 0 && (
            <div className="flex gap-4">
              <button
                type="button"
                disabled={clearing}
                onClick={clear}
                className="text-sm font-medium text-[#b91c1c] hover:text-[#991b1b] disabled:opacity-50 underline decoration-2 decoration-[#fecaca]/40"
              >
                Clear cart
              </button>
              <button
                type="button"
                onClick={() => navigate("/checkout")}
                className="rounded-xl bg-[#ffa41c] px-5 py-2 text-sm font-bold text-[#0f172a] shadow-sm hover:bg-[#f89912] transition-colors"
              >
                Proceed to checkout
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="mb-6 flex items-center justify-between rounded-xl border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-sm text-[#991b1b]">
            <span>{error}</span>
            <button type="button" onClick={refresh} className="font-semibold underline">
              Retry
            </button>
          </div>
        )}

        {loading && cart.items.length === 0 ? (
          <div className="grid gap-4 p-4 sm:p-0">
            {[0, 1].map((item) => (
              <div key={item} className="h-40 animate-pulse rounded-xl bg-[#ffffff]/60" />
            ))}
          </div>
        ) : cart.items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#e2e8f0] bg-[#ffffff] px-6 py-20 text-center shadow-sm">
            <ShoppingBag size={40} className="mx-auto text-[#94a3b8]" />
            <h3 className="mt-3 font-bold text-[#0f172a]">
              {t("cartEmptyTitle")}
            </h3>
            <p className="mx-auto mb-6 mt-1 max-w-sm text-sm text-[#475569]">
              {t("cartEmptyHint")}
            </p>
            <Link
              to="/home"
              className="inline-block rounded-xl bg-[#ffa41c] px-6 py-3 text-sm font-bold text-[#0f172a] shadow-sm hover:bg-[#f89912] active:scale-[0.97] transition-colors"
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
                    className="flex gap-4 rounded-xl border border-[#e2e8f0] bg-[#ffffff] p-4 shadow-sm"
                  >
                    <div className="h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-[#f1f3f5]">
                      {image ? (
                        <img src={image} alt="" className="h-full w-full object-contain" />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="font-bold text-[#0f172a]">{item.name}</h2>
                      {item.brand && (
                        <p className="text-sm text-[#475569]">{item.brand}</p>
                      )}
                      <p className="mt-1 font-bold text-[#0f172a]">
                        {money(item.price)}
                      </p>
                      {!item.available && (
                        <p className="mt-1 text-xs font-medium text-[#b91c1c]">
                          Currently unavailable
                        </p>
                      )}
                      <div className="mt-3 flex items-center justify-between gap-3">
                        <div className="inline-flex h-9 items-stretch overflow-hidden rounded-lg border border-[#e2e8f0] bg-[#ffffff]">
                          <button
                            type="button"
                            disabled={busy || item.quantity <= 1}
                            onClick={() => changeQuantity(item, item.quantity - 1)}
                            className="flex w-9 items-center justify-center hover:bg-[#f1f3f5] disabled:opacity-40"
                            aria-label="Decrease quantity"
                          >
                            <Minus size={14} />
                          </button>
                          <span className="flex min-w-10 items-center justify-center border-x border-[#e2e8f0] text-sm">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={busy || item.quantity >= 100}
                            onClick={() => changeQuantity(item, item.quantity + 1)}
                            className="flex w-9 items-center justify-center hover:bg-[#f1f3f5] disabled:opacity-40"
                            aria-label="Increase quantity"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => remove(item.product_id)}
                          className="flex items-center gap-1 text-sm font-medium text-[#b91c1c] disabled:opacity-50"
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

            <aside className="rounded-xl border border-[#e2e8f0] bg-[#ffffff] p-5 shadow-sm sticky top-6">
              <h2 className="font-bold text-[#0f172a]">Order summary</h2>
              <div className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between text-[#475569]">
                  <span>Items ({cart.total_items})</span>
                  <span>{money(cart.subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#475569]">
                  <span>Delivery</span>
                  <span>{money(cart.delivery_charge)}</span>
                </div>
              </div>
              <div className="mt-4 flex justify-between border-t border-[#e2e8f0] pt-4 text-lg font-bold">
                <span className="text-[#0f172a]">Total</span>
                <span className="text-[#0f172a]">{money(cart.total)}</span>
              </div>
            </aside>
          </div>
        )}

        {orders.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-4 font-bold text-[#0f172a] text-xl">My orders</h2>
            <div className="grid gap-3">
              {orders.map((order) => (
                <Link
                  key={order.id}
                  to={`/orders/${order.id}`}
                  className="flex items-center justify-between rounded-xl border border-[#e2e8f0] bg-[#ffffff] p-4 shadow-sm"
                >
                  <div>
                    <p className="font-bold text-[#0f172a]">Order #{order.id}</p>
                    <p className="text-sm text-[#475569]">
                      {order.status} · {order.payment_method?.replace(/_/g, " ") || "Cash on Delivery"}
                    </p>
                  </div>
                  <span className="font-bold text-[#0f172a]">{money(order.total)}</span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

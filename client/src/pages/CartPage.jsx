import { useState } from "react";
import { ShoppingCart, ShoppingBag } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { useLanguage } from "../context/LanguageContext";

const money = (n) =>
  `Rs. ${Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

const STAMP = {
  pending: { key: "inCart", cls: "border-amber-500 text-amber-600" },
  confirmed: { key: "confirmed", cls: "border-emerald-600 text-emerald-700" },
  cancelled: { key: "cancelled", cls: "border-red-500 text-red-600" },
};

// torn paper edge at the bottom of every receipt
const ZIGZAG = {
  height: 10,
  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='10' viewBox='0 0 20 10'%3E%3Cpath d='M0 0h20l-10 10z' fill='%23fffefb'/%3E%3C/svg%3E")`,
  backgroundRepeat: "repeat-x",
  backgroundSize: "20px 10px",
};

function Divider() {
  return <div className="my-3 border-t border-dashed border-slate-300" />;
}

function Receipt({ order, number, children }) {
  const { t } = useLanguage();
  const stamp = STAMP[order.status] || STAMP.pending;
  const cancelled = order.status === "cancelled";
  const inCart = order.status === "pending";
  const itemCount = order.items.reduce((sum, i) => sum + Number(i.quantity), 0);

  return (
    <div
      className={`drop-shadow-[0_12px_14px_rgba(15,23,42,0.18)] ${
        cancelled ? "opacity-75" : ""
      }`}
    >
      <article className="rounded-t-lg bg-[#fffefb] px-5 pb-5 pt-6 font-mono text-[13px] text-slate-800">
        {/* store header */}
        <div className="text-center">
          <p className="text-lg font-bold tracking-wide">BUYWISE</p>
          <p className="text-xs text-slate-500">{t("orderReceipt")}</p>
        </div>

        <Divider />

        {/* order info + status stamp */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-bold">{t("orderNumber", { id: number })}</p>
            <p className="text-xs text-slate-500">
              {new Date(order.created_at).toLocaleString()}
            </p>
          </div>
          <span
            className={`-rotate-6 rounded border-2 px-2 py-0.5 text-xs font-bold ${stamp.cls}`}
          >
            {t(stamp.key)}
          </span>
        </div>

        <Divider />

        {/* items */}
        <ul className="space-y-2.5">
          {order.items.map((item, i) => (
            <li key={i}>
              <p className="font-semibold leading-snug">{item.product_name}</p>
              <div className="flex justify-between text-slate-500">
                <span>
                  {item.quantity} × {money(item.unit_price)}
                </span>
                <span className="font-semibold text-slate-800">
                  {money(item.line_total)}
                </span>
              </div>
            </li>
          ))}
        </ul>

        <Divider />

        {/* total */}
        <div className="flex justify-between text-xs text-slate-500">
          <span>{t("itemsLabel")}</span>
          <span>{itemCount}</span>
        </div>
        <div className="mt-1 flex items-baseline justify-between">
          <span className="text-base font-bold uppercase">{t("total")}</span>
          <span className="text-lg font-extrabold">{money(order.total)}</span>
        </div>

        <Divider />

        {/* delivery */}
        <div className="text-xs">
          <p className="font-bold">{t("deliverTo")}</p>
          <p className="mt-0.5 break-words text-slate-600">
            {order.ship_receiver_name}
            <br />
            {order.ship_phone}
            <br />
            {order.ship_address}
            {order.ship_landmark ? ` (${order.ship_landmark})` : ""}
          </p>
        </div>

        {!cancelled && (
          <>
            <Divider />
            <p className="text-xs text-slate-600">
              {inCart
                ? t("paymentPending")
                : t("paymentCod", {
                    status: t(`status_${order.payment_status}`),
                  })}
            </p>
          </>
        )}

        {/* actions */}
        {children && (
          <div className="mt-4 flex flex-wrap justify-end gap-2 font-sans">
            {children}
          </div>
        )}
      </article>
      <div style={ZIGZAG} />
    </div>
  );
}

export default function CartPage() {
  const { user, loading: authLoading, requireAuth } = useAuth();
  const { orders, loading, updateOrder } = useCart();
  const toast = useToast();
  const navigate = useNavigate();
  const { t } = useLanguage();

  const [busyId, setBusyId] = useState(null);
  const [confirmCancelId, setConfirmCancelId] = useState(null);

  async function run(order, action) {
    setBusyId(order.id);
    try {
      await updateOrder(order.id, action);
      if (action === "checkout") {
        toast(t("orderConfirmedToast", { id: order.id }), "success");
      } else {
        toast(t("orderCancelledToast", { id: order.id }), "info");
      }
    } catch (err) {
      toast(t(err.message), "error");
    } finally {
      setBusyId(null);
      setConfirmCancelId(null);
    }
  }

  function renderCancel(order) {
    if (confirmCancelId === order.id) {
      return (
        <>
          <button
            type="button"
            disabled={busyId === order.id}
            onClick={() => run(order, "cancel")}
            className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700 active:scale-[0.97] disabled:opacity-60"
          >
            {t("yesCancel")}
          </button>
          <button
            type="button"
            onClick={() => setConfirmCancelId(null)}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 active:scale-[0.97]"
          >
            {t("keep")}
          </button>
        </>
      );
    }
    return (
      <button
        type="button"
        onClick={() => setConfirmCancelId(order.id)}
        className="rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:border-red-300 hover:bg-red-50 active:scale-[0.97]"
      >
        {t("cancelOrder")}
      </button>
    );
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

  // each customer's own count: their first order is #1, second is #2, ...
  const numberOf = new Map(
    [...orders]
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
      .map((o, i) => [o.id, i + 1])
  );

  const cart = orders.filter((o) => o.status === "pending");
  const history = orders.filter((o) => o.status !== "pending");

  const gridCls = "grid items-start gap-8 sm:grid-cols-2 lg:grid-cols-3";

  return (
    <main className="min-h-screen bg-[#EAEDED] py-8">
      <div className="mx-auto w-full max-w-6xl space-y-12 px-4">
        <section>
          <div className="mb-5 flex items-baseline justify-between">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {t("yourCart")}
            </h1>
            {cart.length > 0 && (
              <span className="text-sm text-slate-500">
                {cart.length === 1
                  ? t("ordersWaitingOne")
                  : t("ordersWaitingMany", { count: cart.length })}
              </span>
            )}
          </div>

          {loading && orders.length === 0 ? (
            <div className={gridCls}>
              {[0, 1, 2].map((n) => (
                <div key={n} className="h-96 animate-pulse rounded-lg bg-white/70" />
              ))}
            </div>
          ) : cart.length === 0 ? (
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
            <div className={gridCls}>
              {cart.map((order) => (
                <Receipt key={order.id} order={order} number={numberOf.get(order.id)}>
                  {renderCancel(order)}
                  <button
                    type="button"
                    onClick={() => navigate(`/pay/${order.id}`)}
                    className="rounded-md bg-[#FFA41C] px-4 py-1.5 text-xs font-semibold text-slate-900 transition hover:bg-[#F89912] active:scale-[0.97]"
                  >
                    {t("checkout")}
                  </button>
                </Receipt>
              ))}
            </div>
          )}
        </section>

        {history.length > 0 && (
          <section>
            <h2 className="mb-5 text-2xl font-bold tracking-tight text-slate-900">
              {t("myOrders")}
            </h2>
            <div className={gridCls}>
              {history.map((order) => (
                <Receipt key={order.id} order={order} number={numberOf.get(order.id)}>
                  {order.status === "confirmed" ? renderCancel(order) : null}
                </Receipt>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
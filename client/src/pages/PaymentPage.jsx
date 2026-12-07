import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Banknote, CreditCard, MapPin, ArrowLeft } from "lucide-react";

import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { useLanguage } from "../context/LanguageContext";

const money = (n) =>
  `Rs. ${Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

// flip to true when eSewa / Khalti is connected
const ONLINE_ENABLED = false;

export default function PaymentPage() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading, requireAuth } = useAuth();
  const { orders, loading, updateOrder } = useCart();
  const toast = useToast();
  const { t } = useLanguage();

  const [method, setMethod] = useState("cod");
  const [busy, setBusy] = useState(false);

  if (authLoading || (loading && orders.length === 0)) {
    return <main className="min-h-screen bg-[#EAEDED]" />;
  }

  if (!user) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#EAEDED] px-4 text-center">
        <p className="text-slate-700">{t("signInToPay")}</p>
        <button
          type="button"
          onClick={() => requireAuth(null, t("loginToPay"))}
          className="rounded-xl bg-yellow-400 px-7 py-3 font-semibold text-black hover:bg-yellow-300"
        >
          {t("signIn")}
        </button>
      </main>
    );
  }

  const order = orders.find((o) => String(o.id) === String(orderId));

  if (!order || order.status !== "pending") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#EAEDED] px-4 text-center">
        <p className="text-lg font-semibold text-slate-900">
          {t("notWaiting")}
        </p>
        <Link
          to="/cart"
          className="rounded-xl bg-[#FFA41C] px-6 py-3 text-sm font-semibold text-slate-900 hover:bg-[#F89912]"
        >
          {t("backToCart")}
        </Link>
      </main>
    );
  }

  async function confirm() {
    if (method !== "cod") return; // online payment comes later
    setBusy(true);
    try {
      await updateOrder(order.id, "checkout");
      toast(t("orderConfirmedToast", { id: order.id }), "success");
      navigate("/cart");
    } catch (err) {
      toast(t(err.message), "error");
    } finally {
      setBusy(false);
    }
  }

  const options = [
    {
      id: "cod",
      title: t("codTitle"),
      desc: t("codDesc"),
      Icon: Banknote,
      enabled: true,
    },
    {
      id: "online",
      title: t("onlineTitle"),
      desc: ONLINE_ENABLED ? t("onlineDescOn") : t("onlineDescSoon"),
      Icon: CreditCard,
      enabled: ONLINE_ENABLED,
    },
  ];

  return (
    <main className="min-h-screen bg-[#EAEDED] py-8">
      <div className="mx-auto w-full max-w-3xl px-4">
        <Link
          to="/cart"
          className="mb-4 inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft size={16} /> {t("backToCart")}
        </Link>

        <h1 className="mb-5 text-2xl font-bold tracking-tight text-slate-900">
          {t("choosePay")}
        </h1>

        <div className="grid items-start gap-6 md:grid-cols-5">
          {/* payment options */}
          <section className="space-y-3 md:col-span-3">
            {options.map(({ id, title, desc, Icon, enabled }) => {
              const selected = method === id;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={!enabled}
                  onClick={() => setMethod(id)}
                  className={`flex w-full items-center gap-4 rounded-2xl border-2 bg-white p-4 text-left transition ${
                    selected
                      ? "border-[#FFA41C] shadow-md"
                      : "border-transparent hover:border-slate-300"
                  } ${!enabled ? "cursor-not-allowed opacity-60" : ""}`}
                >
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-700">
                    <Icon size={22} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-slate-900">
                      {title}
                    </span>
                    <span className="block text-sm text-slate-500">{desc}</span>
                  </span>
                  <span
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${
                      selected ? "border-[#FFA41C]" : "border-slate-300"
                    }`}
                  >
                    {selected && (
                      <span className="h-2.5 w-2.5 rounded-full bg-[#FFA41C]" />
                    )}
                  </span>
                </button>
              );
            })}
          </section>

          {/* order summary */}
          <aside className="rounded-2xl bg-white p-5 shadow-sm md:col-span-2">
            <p className="font-semibold text-slate-900">{t("orderSummary")}</p>
            <ul className="mt-3 space-y-2 text-sm">
              {order.items.map((item, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="min-w-0 text-slate-700">
                    {item.product_name}{" "}
                    <span className="text-slate-500">× {item.quantity}</span>
                  </span>
                  <span className="shrink-0 font-medium">
                    {money(item.line_total)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-4 flex items-baseline justify-between border-t border-slate-100 pt-4">
              <span className="font-semibold">{t("total")}</span>
              <span className="text-xl font-extrabold">{money(order.total)}</span>
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
              <MapPin size={15} className="mt-0.5 shrink-0" />
              <p className="break-words">
                {order.ship_receiver_name} · {order.ship_phone} ·{" "}
                {order.ship_address}
              </p>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={confirm}
              className="mt-5 w-full rounded-xl bg-[#FFA41C] px-4 py-3 text-sm font-semibold text-slate-900 shadow-md shadow-amber-400/40 transition hover:bg-[#F89912] active:scale-[0.98] disabled:opacity-60"
            >
              {method === "cod" ? t("confirmOrder") : t("payNow")}
            </button>
          </aside>
        </div>
      </div>
    </main>
  );
}
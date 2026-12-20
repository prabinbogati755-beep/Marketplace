import { useCallback, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";

import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";

const money = (value) =>
  `Rs. ${Number(value || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

export default function OrderDetailPage() {
  const { id } = useParams();
  const { token } = useAuth();
  const toast = useToast();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/orders/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not load order.");
      setOrder(data);
    } catch (err) {
      setError(err.message || "Could not load order.");
    } finally {
      setLoading(false);
    }
  }, [id, token]);

  useEffect(() => {
    if (token) Promise.resolve().then(load);
  }, [token, id, load]);

  async function cancelOrder() {
    try {
      const response = await fetch(`/api/orders/${id}/cancel`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not cancel order.");
      toast("Order cancelled.", "success");
      load();
    } catch (err) {
      toast(err.message || "Could not cancel order.", "error");
    }
  }

  if (loading) return <main className="min-h-screen bg-page" />;

  if (error || !order) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-page">
        <div className="rounded-[24px] border border-line bg-panel px-6 py-8 text-center">
          <p className="t-body text-red-600">{error || "Order not found."}</p>
        </div>
      </main>
    );
  }

  const canCancel = ["pending", "placed", "confirmed"].includes(order.status);

  return (
    <main className="min-h-screen bg-page px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        <Link to="/cart" className="t-label mb-4 inline-flex items-center gap-1.5 hover:opacity-70">
          <ArrowLeft size={16} /> Back to cart
        </Link>
        <div className="rounded-[24px] border border-line bg-page p-5 sm:p-7">
          <div className="mb-1 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="t-h2">
                Order #{order.id}
              </h1>
              <p className="text-sm text-[#475569]">
                {order.status} · {order.payment_method?.replace(/_/g, " ")} · payment {order.payment_status || "pending"}
              </p>
            </div>
            {canCancel && (
              <button type="button" onClick={cancelOrder} className="rounded-lg border border-[#e2e8f0] bg-[#ffffff] px-4 py-2 text-sm font-medium text-red-600 hover:bg-[#fef2f2] hover:border-red-200 transition-colors">
                Cancel order
              </button>
            )}
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <section>
              <h2 className="font-bold text-[#0f172a] text-sm uppercase tracking-wider">
                Items
              </h2>
              <div className="mt-3 space-y-2 border-t border-[#e2e8f0] pt-3">
                {order.items?.map((item) => (
                  <div key={item.id} className="flex justify-between gap-3 border-b border-[#e2e8f0] pb-2 text-sm last:border-0">
                    <span className="text-[#475569]">{item.product_name} × {item.quantity}</span>
                    <span className="font-semibold text-[#0f172a]">{money(item.line_total)}</span>
                  </div>
                ))}
              </div>
            </section>
            <section>
              <h2 className="font-bold text-[#0f172a] text-sm uppercase tracking-wider">
                Delivery
              </h2>
              <p className="mt-3 text-sm text-[#475569] leading-relaxed">
                {order.ship_receiver_name}<br />
                {order.ship_phone}<br />
                {order.ship_address}
              </p>
            </section>
          </div>

          <div className="mt-6 flex justify-end gap-6 border-t border-[#e2e8f0] pt-4">
            <span className="text-[#475569]">Delivery {money(order.delivery_charge)}</span>
            <strong className="text-[#0f172a]">Total {money(order.total)}</strong>
          </div>

          {order.history?.length > 0 && (
            <section className="mt-6">
              <h2 className="font-bold text-[#0f172a] text-sm uppercase tracking-wider">
                Tracking
              </h2>
              <div className="mt-3 space-y-2">
                {order.history.map((event) => (
                  <div key={event.id} className="rounded-lg border border-[#e2e8f0] bg-[#f1f3f5] p-3 text-sm">
                    <strong className="text-[#0f172a]">{event.status}</strong> · {event.note || ""}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

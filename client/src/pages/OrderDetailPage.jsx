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

  if (loading) return <main className="min-h-screen bg-[#EAEDED]" />;

  if (error || !order) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#EAEDED]">
        <p className="text-red-700">{error || "Order not found."}</p>
      </main>
    );
  }

  const canCancel = ["pending", "placed", "confirmed"].includes(order.status);

  return (
    <main className="min-h-screen bg-[#EAEDED] py-8">
      <div className="mx-auto max-w-4xl px-4">
        <Link to="/cart" className="mb-4 inline-flex items-center gap-1.5 text-sm text-slate-600">
          <ArrowLeft size={16} /> Back to cart
        </Link>
        <div className="rounded-xl bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold">Order #{order.id}</h1>
              <p className="text-sm text-slate-500">
                {order.status} · {order.payment_method?.replace(/_/g, " ")} · payment {order.payment_status || "pending"}
              </p>
            </div>
            {canCancel && (
              <button type="button" onClick={cancelOrder} className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-600">
                Cancel order
              </button>
            )}
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <section>
              <h2 className="font-bold">Items</h2>
              <div className="mt-3 space-y-2">
                {order.items?.map((item) => (
                  <div key={item.id} className="flex justify-between gap-3 border-b pb-2 text-sm">
                    <span>{item.product_name} × {item.quantity}</span>
                    <span className="font-semibold">{money(item.line_total)}</span>
                  </div>
                ))}
              </div>
            </section>
            <section>
              <h2 className="font-bold">Delivery</h2>
              <p className="mt-3 text-sm text-slate-600">
                {order.ship_receiver_name}<br />
                {order.ship_phone}<br />
                {order.ship_address}
              </p>
            </section>
          </div>

          <div className="mt-6 flex justify-end gap-6 border-t pt-4">
            <span>Delivery {money(order.delivery_charge)}</span>
            <strong>Total {money(order.total)}</strong>
          </div>

          {order.history?.length > 0 && (
            <section className="mt-6">
              <h2 className="font-bold">Tracking</h2>
              <div className="mt-3 space-y-2">
                {order.history.map((event) => (
                  <div key={event.id} className="rounded-lg bg-slate-50 p-3 text-sm">
                    <strong>{event.status}</strong> · {event.note || ""}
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

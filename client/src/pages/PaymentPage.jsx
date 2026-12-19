import { useEffect, useState } from "react";
import { ArrowLeft, Banknote, MapPin } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { useAuth } from "../hooks/useAuth";
import { useCart } from "../hooks/useCart";
import { useToast } from "../hooks/useToast";

const money = (value) =>
  `Rs. ${Number(value || 0).toLocaleString("en-US", {
    maximumFractionDigits: 2,
  })}`;

export default function PaymentPage() {
  const navigate = useNavigate();
  const { user, token, loading: authLoading, requireAuth } = useAuth();
  const { cart, refresh, refreshOrders } = useCart();
  const toast = useToast();
  const [addresses, setAddresses] = useState([]);
  const [addressId, setAddressId] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    let active = true;
    async function loadAddresses() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch("/api/addresses", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json().catch(() => []);
        if (!response.ok) throw new Error(data.message || "Could not load addresses.");
        if (active) {
          setAddresses(Array.isArray(data) ? data : []);
          const defaultAddress = data.find((address) => address.is_default) || data[0];
          setAddressId(defaultAddress ? String(defaultAddress.id) : "");
        }
      } catch (err) {
        if (active) setError(err.message || "Could not load addresses.");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadAddresses();
    return () => {
      active = false;
    };
  }, [token]);

  if (authLoading) return <main className="min-h-screen bg-[#EAEDED]" />;

  if (!user) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#EAEDED] px-4 text-center">
        <p className="text-slate-700">Please sign in to check out.</p>
        <button
          type="button"
          onClick={() => requireAuth(null, "Please sign in to check out.")}
          className="rounded-xl bg-yellow-400 px-7 py-3 font-semibold text-black"
        >
          Sign in
        </button>
      </main>
    );
  }

  async function placeCodOrder() {
    if (!addressId) {
      setError("Please select or add a delivery address.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const idempotencyKey =
        globalThis.crypto?.randomUUID?.() ||
        `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          address_id: Number(addressId),
          payment_method: "cash_on_delivery",
          from_cart: true,
          idempotency_key: idempotencyKey,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not place your order.");
      await refresh();
      await refreshOrders();
      toast(`Order #${data.id} placed successfully.`, "success");
      navigate(`/orders/${data.id}`);
    } catch (err) {
      setError(err.message || "Could not place your order.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#EAEDED] py-8">
      <div className="mx-auto w-full max-w-4xl px-4">
        <Link to="/cart" className="mb-4 inline-flex items-center gap-1.5 text-sm text-slate-600">
          <ArrowLeft size={16} /> Back to cart
        </Link>
        <h1 className="mb-5 text-2xl font-bold text-slate-900">Checkout</h1>

        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-32 animate-pulse rounded-xl bg-white/70" />
        ) : (
          <div className="grid gap-6 md:grid-cols-[1fr_320px]">
            <div className="space-y-5">
              <section className="rounded-xl bg-white p-5">
                <h2 className="font-bold text-slate-900">Delivery address</h2>
                {addresses.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-600">
                    No addresses found.{" "}
                    <Link to="/account" className="font-semibold text-blue-700 underline">
                      Add an address
                    </Link>
                  </p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {addresses.map((address) => (
                      <label
                        key={address.id}
                        className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${
                          String(addressId) === String(address.id)
                            ? "border-[#FFA41C]"
                            : "border-slate-200"
                        }`}
                      >
                        <input
                          type="radio"
                          name="address"
                          value={address.id}
                          checked={String(addressId) === String(address.id)}
                          onChange={() => setAddressId(String(address.id))}
                        />
                        <MapPin size={18} className="mt-0.5 shrink-0 text-slate-500" />
                        <span className="text-sm">
                          <strong>{address.receiver_name}</strong> · {address.phone}
                          <br />
                          {address.address}
                          {address.landmark ? `, ${address.landmark}` : ""}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-xl bg-white p-5">
                <h2 className="font-bold text-slate-900">Payment method</h2>
                <div className="mt-3 flex items-center gap-3 rounded-lg border-2 border-[#FFA41C] p-4">
                  <Banknote className="text-amber-700" />
                  <div>
                    <p className="font-semibold">Cash on Delivery</p>
                    <p className="text-sm text-slate-500">
                      Pay when the order is delivered. No online payment is required.
                    </p>
                  </div>
                </div>
              </section>
            </div>

            <aside className="h-fit rounded-xl bg-white p-5">
              <h2 className="font-bold text-slate-900">Order summary</h2>
              <div className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span>Items ({cart.total_items})</span>
                  <span>{money(cart.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Delivery</span>
                  <span>{money(cart.delivery_charge)}</span>
                </div>
                <div className="flex justify-between border-t pt-3 text-lg font-bold">
                  <span>Total</span>
                  <span>{money(cart.total)}</span>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting || cart.items.length === 0}
                onClick={placeCodOrder}
                className="mt-5 w-full rounded-xl bg-[#FFA41C] px-4 py-3 font-semibold text-slate-900 disabled:opacity-50"
              >
                {submitting ? "Placing order..." : "Place COD order"}
              </button>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}

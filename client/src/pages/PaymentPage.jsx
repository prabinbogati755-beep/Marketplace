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

  if (authLoading) return <main className="min-h-screen bg-page" />;

  if (!user) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-page px-4 text-center">
        <p className="t-body">Please sign in to check out.</p>
        <button
          type="button"
          onClick={() => requireAuth(null, "Please sign in to check out.")}
          className="btn"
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
    <main className="min-h-screen bg-[#f7f8fa] py-8 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-4xl">
        <Link to="/cart" className="mb-6 inline-flex items-center gap-1.5 text-sm text-[#475569] hover:text-[#0f172a]">
          <ArrowLeft size={16} /> Back to cart
        </Link>
        <h1 className="mb-6 text-[#0f172a] font-bold text-2xl tracking-tight">Checkout</h1>

        {error && (
          <div className="mb-4 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-sm text-[#991b1b]">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-40 animate-pulse rounded-xl bg-[#ffffff]/60" />
        ) : (
          <div className="grid gap-6 md:grid-cols-[1fr_320px]">
            <div className="space-y-5">
              <section className="rounded-xl border border-[#e2e8f0] bg-[#ffffff] p-5 shadow-sm">
                <h2 className="font-bold text-[#0f172a]">Delivery address</h2>
                {addresses.length === 0 ? (
                  <p className="mt-3 text-sm text-[#475569]">
                    No addresses found.{" "}
                    <Link to="/account" className="font-semibold text-[#ffa41c] underline decoration-2 decoration-[#ffa41c]/30 hover:decoration-[#ffa41c]">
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
                            ? "border-[#ffa41c] bg-[#fff7e6]"
                            : "border-[#e2e8f0]"
                        }`}
                      >
                        <input
                          type="radio"
                          name="address"
                          value={address.id}
                          checked={String(addressId) === String(address.id)}
                          onChange={() => setAddressId(String(address.id))}
                        />
                        <MapPin size={18} className="mt-0.5 shrink-0 text-[#475569]" />
                        <span className="text-sm">
                          <strong className="text-[#0f172a]">{address.receiver_name}</strong> · {address.phone}
                          <br />
                          {address.address}
                          {address.landmark ? `, ${address.landmark}` : ""}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-xl border border-[#e2e8f0] bg-[#ffffff] p-5 shadow-sm">
                <h2 className="font-bold text-[#0f172a]">Payment method</h2>
                <div className="mt-3 flex items-center gap-3 rounded-xl border-2 border-[#ffa41c] p-4 bg-[#fff7e6]">
                  <Banknote className="text-amber-700" />
                  <div>
                    <p className="font-bold text-[#0f172a]">Cash on Delivery</p>
                    <p className="text-sm text-[#475569]">
                      Pay when the order is delivered. No online payment is required.
                    </p>
                  </div>
                </div>
              </section>
            </div>

            <aside className="h-fit rounded-xl border border-[#e2e8f0] bg-[#ffffff] p-5 shadow-sm">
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
                <div className="flex justify-between border-t border-[#e2e8f0] pt-3 text-lg font-bold">
                  <span className="text-[#0f172a]">Total</span>
                  <span className="text-[#0f172a]">{money(cart.total)}</span>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting || cart.items.length === 0}
                onClick={placeCodOrder}
                className="mt-5 w-full rounded-xl bg-[#ffa41c] px-4 py-3 font-bold text-[#0f172a] shadow-sm disabled:opacity-60 hover:bg-[#f89912] transition-colors"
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

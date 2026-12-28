import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Banknote,
  Check,
  ChevronRight,
  Clock3,
  MapPin,
  ShoppingBag,
  ShieldCheck,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import LocationModal from "../components/product/LocationModal";
import { useAuth } from "../hooks/useAuth";
import { useCart } from "../hooks/useCart";
import { useToast } from "../hooks/useToast";
import { loadSavedLocation } from "../lib/location";
import { resolveProductImage } from "../lib/productImage";

const STEPS = ["Delivery", "Payment", "Review"];
const CHECKOUT_KEY = "buywise_cod_checkout_key";

const money = (value) =>
  `Rs. ${Number(value || 0).toLocaleString("en-US", {
    maximumFractionDigits: 2,
  })}`;

function randomKey() {
  return globalThis.crypto?.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function makeDraft(user, location) {
  return {
    receiver_name: user?.name || "",
    phone: user?.phone || "",
    address: location?.address || "",
    landmark: location?.landmark || "",
    city: location?.city || "",
    state: location?.state || "",
    postal_code: location?.postal_code || "",
    latitude: location?.lat ?? null,
    longitude: location?.lng ?? null,
  };
}

function draftFromAddress(address, fallback) {
  return {
    receiver_name: address.receiver_name || fallback.receiver_name,
    phone: address.phone || fallback.phone,
    address: address.address || fallback.address,
    landmark: address.landmark || "",
    city: address.city || fallback.city,
    state: address.state || fallback.state,
    postal_code: address.postal_code || "",
    latitude: address.latitude ?? fallback.latitude,
    longitude: address.longitude ?? fallback.longitude,
  };
}

function getVisibleAddresses(addresses) {
  const seen = new Set();
  return addresses.filter((address) => {
    const key = JSON.stringify([
      address.label,
      address.receiver_name,
      address.phone,
      address.address,
      address.city,
      address.state,
      address.postal_code,
      address.landmark,
      address.latitude,
      address.longitude,
    ].map((value) => String(value ?? "").trim().toLocaleLowerCase()));
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export default function PaymentPage() {
  const navigate = useNavigate();
  const { user, token, loading: authLoading, requireAuth } = useAuth();
  const { cart, refresh, refreshOrders } = useCart();
  const toast = useToast();
  const [fallbackLocation] = useState(() => loadSavedLocation());
  const [step, setStep] = useState(0);
  const [addresses, setAddresses] = useState([]);
  const [addressId, setAddressId] = useState("");
  const [draft, setDraft] = useState(() => makeDraft(user, fallbackLocation));
  const [deliveryNotes, setDeliveryNotes] = useState("");
  const [locationOpen, setLocationOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const formRef = useRef(null);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  useEffect(() => {
    if (!token) return undefined;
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
        if (!active) return;
        const rows = Array.isArray(data) ? data : [];
        setAddresses(rows);
        const preferred = rows.find((address) => address.is_default) || rows[0];
        if (preferred) {
          setAddressId(String(preferred.id));
          setDraft(draftFromAddress(preferred, makeDraft(user, fallbackLocation)));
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
  }, [fallbackLocation, token, user]);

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

  function updateDraft(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
    setError("");
  }

  function chooseAddress(address) {
    setAddressId(String(address.id));
    setDraft(draftFromAddress(address, makeDraft(user, fallbackLocation)));
    setError("");
  }

  async function saveDeliveryAddress() {
    const body = {
      label: addresses.find((address) => String(address.id) === addressId)?.label || "Home",
      receiver_name: draft.receiver_name.trim(),
      phone: draft.phone.trim(),
      address: draft.address.trim(),
      landmark: draft.landmark.trim(),
      city: draft.city.trim(),
      state: draft.state.trim(),
      postal_code: draft.postal_code.trim(),
      latitude: draft.latitude,
      longitude: draft.longitude,
    };
    const existing = addresses.find((address) => String(address.id) === addressId);
    const response = await fetch(existing ? `/api/addresses/${existing.id}` : "/api/addresses", {
      method: existing ? "PUT" : "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Could not save your delivery address.");
    setAddresses((current) => existing
      ? current.map((address) => address.id === data.id ? data : address)
      : [data, ...current]);
    setAddressId(String(data.id));
    return data;
  }

  async function continueFromDelivery(event) {
    event.preventDefault();
    if (!formRef.current?.reportValidity()) return;
    setSavingAddress(true);
    setError("");
    try {
      await saveDeliveryAddress();
      setStep(1);
    } catch (err) {
      setError(err.message || "Could not save your delivery address.");
    } finally {
      setSavingAddress(false);
    }
  }

  function goToReview() {
    if (!addressId) {
      setError("Add a delivery address before continuing.");
      setStep(0);
      return;
    }
    setError("");
    setStep(2);
  }

  async function placeCodOrder() {
    if (!addressId) {
      setError("Please add a delivery address.");
      setStep(0);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      let idempotencyKey;
      try {
        idempotencyKey = sessionStorage.getItem(CHECKOUT_KEY);
        if (!idempotencyKey) {
          idempotencyKey = randomKey();
          sessionStorage.setItem(CHECKOUT_KEY, idempotencyKey);
        }
      } catch {
        idempotencyKey = randomKey();
      }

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
          notes: deliveryNotes.trim(),
          idempotency_key: idempotencyKey,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not place your order.");
      try {
        sessionStorage.removeItem(CHECKOUT_KEY);
      } catch {
        // The server-side idempotency key still protects the order request.
      }
      await Promise.all([refresh(), refreshOrders()]);
      toast(`Order #${data.id} placed successfully.`, "success");
      navigate(`/orders/${data.id}`, {
        state: { codDeliveryCodes: data.cod_delivery_codes || [] },
      });
    } catch (err) {
      setError(err.message || "Could not place your order.");
    } finally {
      setSubmitting(false);
    }
  }

  function changeLocation(location) {
    setDraft((current) => ({
      ...current,
      address: location.address || "",
      landmark: location.landmark || "",
      city: location.city || "",
      state: location.state || "",
      postal_code: location.postal_code || "",
      latitude: location.lat,
      longitude: location.lng,
    }));
    setLocationOpen(false);
  }

  if (!cart.items.length) {
    return (
      <main className="min-h-[55vh] bg-page px-4 py-16 text-center">
        <h1 className="t-h2">Your cart is empty</h1>
        <p className="t-body mt-3">Add something to your cart before checking out.</p>
        <Link to="/cart" className="btn mt-6">Back to cart</Link>
      </main>
    );
  }

  const selectedAddress = addresses.find((address) => String(address.id) === addressId);
  const visibleAddresses = getVisibleAddresses(addresses);

  return (
    <main className="min-h-screen bg-page px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <Link to="/cart" className="t-small mb-5 inline-flex items-center gap-2 hover:text-ink">
          <ArrowLeft size={16} /> Back to cart
        </Link>
        <h1 className="t-h2 mb-7">Checkout</h1>

        <ol className="mb-8 grid grid-cols-3 border-y border-line py-4">
          {STEPS.map((label, index) => (
            <li key={label} className="flex items-center justify-center gap-2 text-center">
              <span className={`grid h-7 w-7 place-items-center rounded-full border text-xs ${
                index <= step ? "border-ink bg-ink text-white" : "border-line text-muted"
              }`}>
                {index < step ? <Check size={14} /> : index + 1}
              </span>
              <span className={`text-xs uppercase tracking-[0.12em] sm:text-sm ${
                index === step ? "font-medium text-ink" : "text-muted"
              }`}>{label}</span>
            </li>
          ))}
        </ol>

        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
            {error}
          </div>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section className="rounded-2xl border border-line bg-panel p-5 sm:p-7">
            {step === 0 && (
              <form ref={formRef} onSubmit={continueFromDelivery}>
                <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="t-label">Step 1 of 3</p>
                    <h2 className="t-h3 mt-2">Delivery address</h2>
                    <p className="t-small mt-2">We’ll use this address for every item in your cart.</p>
                  </div>
                  <button type="button" className="btn-outline btn-sm" onClick={() => setLocationOpen(true)}>
                    <MapPin size={15} className="mr-2" /> Choose on map
                  </button>
                </div>

                {addresses.length > 0 && (
                  <div className="mb-6 grid gap-2 sm:grid-cols-2">
                    {visibleAddresses.map((address) => (
                      <button
                        key={address.id}
                        type="button"
                        onClick={() => chooseAddress(address)}
                        aria-pressed={String(addressId) === String(address.id)}
                        className={`rounded-xl border p-4 text-left transition ${
                          String(addressId) === String(address.id)
                            ? "border-ink bg-surface"
                            : "border-line hover:border-ink"
                        }`}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="t-product">{address.label || "Saved address"}</span>
                          {String(addressId) === String(address.id) && <Check size={16} />}
                        </span>
                        <span className="t-small mt-2 block">{address.receiver_name} · {address.phone}</span>
                        <span className="t-small mt-1 block">{address.address}{address.city ? `, ${address.city}` : ""}</span>
                      </button>
                    ))}
                  </div>
                )}

                {loading && addresses.length === 0 ? (
                  <div className="h-24 animate-pulse rounded-xl bg-surface" />
                ) : (
                  <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
                    <label className="t-small">
                      Receiver name *
                      <input className="mt-1 w-full border-0 border-b border-line bg-transparent px-1 py-3 text-ink outline-none focus:border-ink" autoComplete="name" required maxLength={100} value={draft.receiver_name} onChange={(event) => updateDraft("receiver_name", event.target.value)} />
                    </label>
                    <label className="t-small">
                      Phone number *
                      <input className="mt-1 w-full border-0 border-b border-line bg-transparent px-1 py-3 text-ink outline-none focus:border-ink" type="tel" autoComplete="tel" required pattern="\+?[0-9\s\x2D]{7,18}" value={draft.phone} onChange={(event) => updateDraft("phone", event.target.value)} placeholder="98XXXXXXXX" />
                    </label>
                    <label className="t-small sm:col-span-2">
                      Email
                      <input className="mt-1 w-full border-0 border-b border-line bg-transparent px-1 py-3 text-muted outline-none" type="email" autoComplete="email" value={user.email || ""} readOnly />
                    </label>
                    <label className="t-small sm:col-span-2">
                      Street / delivery address *
                      <input className="mt-1 w-full border-0 border-b border-line bg-transparent px-1 py-3 text-ink outline-none focus:border-ink" autoComplete="street-address" required minLength={3} maxLength={500} value={draft.address} onChange={(event) => updateDraft("address", event.target.value)} />
                    </label>
                    <label className="t-small">
                      City *
                      <input className="mt-1 w-full border-0 border-b border-line bg-transparent px-1 py-3 text-ink outline-none focus:border-ink" autoComplete="address-level2" required maxLength={120} value={draft.city} onChange={(event) => updateDraft("city", event.target.value)} />
                    </label>
                    <label className="t-small">
                      State / Province *
                      <input className="mt-1 w-full border-0 border-b border-line bg-transparent px-1 py-3 text-ink outline-none focus:border-ink" autoComplete="address-level1" required maxLength={120} value={draft.state} onChange={(event) => updateDraft("state", event.target.value)} />
                    </label>
                    <label className="t-small">
                      Postal code <span className="text-muted">(optional)</span>
                      <input className="mt-1 w-full border-0 border-b border-line bg-transparent px-1 py-3 text-ink outline-none focus:border-ink" autoComplete="postal-code" maxLength={20} value={draft.postal_code} onChange={(event) => updateDraft("postal_code", event.target.value)} />
                    </label>
                    <label className="t-small">
                      Landmark <span className="text-muted">(optional)</span>
                      <input className="mt-1 w-full border-0 border-b border-line bg-transparent px-1 py-3 text-ink outline-none focus:border-ink" value={draft.landmark} onChange={(event) => updateDraft("landmark", event.target.value)} maxLength={200} />
                    </label>
                    <label className="t-small sm:col-span-2">
                      Delivery instructions <span className="text-muted">(optional)</span>
                      <textarea className="auth-bubble-textarea mt-1" rows={3} maxLength={500} value={deliveryNotes} onChange={(event) => setDeliveryNotes(event.target.value)} placeholder="Anything the delivery person should know?" />
                    </label>
                  </div>
                )}
                <div className="mt-7 flex flex-wrap justify-end gap-3 border-t border-line pt-5">
                  <Link to="/cart" className="btn-outline">Back to cart</Link>
                  <button type="submit" className="btn" disabled={loading || savingAddress}>
                    {savingAddress ? "Saving address..." : "Continue to payment"}
                    <ChevronRight size={16} className="ml-2" />
                  </button>
                </div>
              </form>
            )}

            {step === 1 && (
              <div>
                <p className="t-label">Step 2 of 3</p>
                <h2 className="t-h3 mt-2">Payment method</h2>
                <p className="t-small mt-2">Choose how you’ll pay for this order.</p>
                <div className="mt-6 grid gap-3">
                  <div className="flex items-start gap-4 rounded-xl border border-ink bg-surface p-5">
                    <Banknote className="mt-0.5 shrink-0" size={22} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="t-product">Cash on Delivery</h3>
                        <span className="t-label">Available</span>
                      </div>
                      <p className="t-small mt-2">Pay the delivery person when your order arrives. Payment stays pending until verified by marketplace staff.</p>
                    </div>
                    <Check size={18} />
                  </div>
                  <div className="flex items-center gap-4 rounded-xl border border-line p-5 opacity-60">
                    <span className="grid h-8 w-8 place-items-center rounded-full border border-line text-xs">eS</span>
                    <div className="flex-1">
                      <h3 className="t-product">eSewa</h3>
                      <p className="t-small mt-1">Online payment is not available yet.</p>
                    </div>
                    <span className="t-label text-muted">Coming soon</span>
                  </div>
                </div>
                <div className="mt-7 flex justify-between gap-3 border-t border-line pt-5">
                  <button type="button" className="btn-outline" onClick={() => setStep(0)}>
                    <ArrowLeft size={15} className="mr-2" /> Back
                  </button>
                  <button type="button" className="btn" onClick={goToReview}>
                    Continue to review <ChevronRight size={16} className="ml-2" />
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div>
                <p className="t-label">Step 3 of 3</p>
                <h2 className="t-h3 mt-2">Review and place order</h2>
                <p className="t-small mt-2">Check your items and delivery details before confirming.</p>
                <section className="mt-6 border-y border-line py-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="t-product flex items-center gap-2"><MapPin size={16} /> Deliver to</h3>
                      <p className="t-body mt-3">{draft.receiver_name} · {draft.phone}</p>
                      {user.email && <p className="t-small mt-1">{user.email}</p>}
                      <p className="t-small mt-1">{draft.address}, {draft.city}, {draft.state}{draft.postal_code ? ` ${draft.postal_code}` : ""}</p>
                      {draft.landmark && <p className="t-small mt-1">Landmark: {draft.landmark}</p>}
                      {deliveryNotes && <p className="t-small mt-2">Instructions: {deliveryNotes}</p>}
                    </div>
                    <button type="button" className="t-small underline" onClick={() => setStep(0)}>Change</button>
                  </div>
                </section>
                <section className="border-b border-line py-5">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="t-product flex items-center gap-2"><Banknote size={16} /> Cash on Delivery</h3>
                    <button type="button" className="t-small underline" onClick={() => setStep(1)}>Change</button>
                  </div>
                  <p className="t-small mt-2">Please pay only when the order is delivered. Staff will verify collection and update the order status.</p>
                </section>
                <div className="mt-7 flex justify-between gap-3">
                  <button type="button" className="btn-outline" onClick={() => setStep(1)}>
                    <ArrowLeft size={15} className="mr-2" /> Back
                  </button>
                  <button type="button" className="btn" onClick={placeCodOrder} disabled={submitting}>
                    {submitting ? "Placing order..." : "Place COD order"}
                  </button>
                </div>
              </div>
            )}
          </section>

          <aside className="rounded-2xl border border-line bg-panel p-5 lg:sticky lg:top-6">
            <h2 className="t-product">Your order</h2>
            <div className="mt-4 max-h-64 space-y-4 overflow-y-auto">
              {cart.items.map((item) => {
                const image = resolveProductImage(item);
                return (
                  <div key={item.id} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-3">
                        <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface">
                          {image ? <img src={image} alt="" className="h-full w-full object-contain p-1" /> : <ShoppingBag size={18} className="text-muted" />}
                        </span>
                        <p className="t-small text-ink">{item.name}</p>
                      </div>
                      <p className="t-small">Qty {item.quantity}</p>
                    </div>
                    <span className="t-num shrink-0">{money(Number(item.price) * item.quantity)}</span>
                  </div>
                );
              })}
            </div>
            <div className="mt-5 space-y-3 border-t border-line pt-4 text-sm">
              <div className="flex justify-between gap-3"><span className="text-muted">Subtotal ({cart.total_items} items)</span><span>{money(cart.subtotal)}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted">Delivery</span><span>{money(cart.delivery_charge)}</span></div>
              <div className="flex justify-between gap-3 border-t border-line pt-4 text-base font-medium"><span>Total</span><span>{money(cart.total)}</span></div>
            </div>
            <p className="t-small mt-5 flex items-start gap-2 border-t border-line pt-4">
              <ShieldCheck className="mt-0.5 shrink-0" size={16} />
              You won’t be charged until delivery. COD payments are recorded after staff verification.
            </p>
            {selectedAddress && (
              <p className="t-small mt-3 flex items-center gap-2">
                <Clock3 size={15} /> Delivery details saved to {selectedAddress.label || "your address"}.
              </p>
            )}
          </aside>
        </div>
      </div>

      {locationOpen && (
        <LocationModal
          open={locationOpen}
          initialLocation={{
            lat: draft.latitude ?? fallbackLocation.lat,
            lng: draft.longitude ?? fallbackLocation.lng,
            address: draft.address,
            landmark: draft.landmark,
            city: draft.city,
            state: draft.state,
            postal_code: draft.postal_code,
          }}
          onCancel={() => setLocationOpen(false)}
          onConfirm={changeLocation}
        />
      )}
    </main>
  );
}

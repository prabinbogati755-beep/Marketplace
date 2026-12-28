import { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Download,
  MapPin,
  Minus,
  PackageCheck,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { useAuth } from "../hooks/useAuth";
import { useCart } from "../hooks/useCart";
import { useToast } from "../hooks/useToast";
import { useLanguage } from "../hooks/useLanguage";
import { downloadOrderBill } from "../lib/orderBill";
import {
  canRequestCancellation,
  hasPendingCancellationRequest,
} from "../lib/orderCancellation";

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
  return Object.entries(productImageFiles).find(([path]) =>
    possibleSuffixes.some((suffix) => path.toLowerCase().endsWith(suffix))
  )?.[1] || "";
}

function orderDate(value) {
  return value
    ? new Date(value).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Date unavailable";
}

function canCancel(order) {
  return ["pending", "placed", "confirmed", "processing", "packed"].includes(order.status) &&
    !(order.items || []).some((item) => ["shipped", "out_for_delivery", "delivered"].includes(item.status));
}

function hasExhaustedDeliveryPin(order) {
  return (order.items || []).some((item) => Number(item.cod_failed_attempts) >= 3);
}

function orderHistoryLabel(status) {
  if (status === "cod_pin_attempts_exhausted") return "PIN verification failed";
  if (status === "delivered") return "Completed";
  return String(status || "Update").replace(/_/g, " ");
}

export default function CartPage() {
  const { user, token, loading: authLoading, requireAuth } = useAuth();
  const {
    cart,
    orders,
    loading,
    error,
    refresh,
    refreshOrders,
    updateItem,
    removeItem,
    clearCart,
  } = useCart();
  const toast = useToast();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState(null);
  const [clearing, setClearing] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderLoading, setOrderLoading] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [requestingCancellation, setRequestingCancellation] = useState(false);
  const [orderError, setOrderError] = useState("");

  async function changeQuantity(item, quantity) {
    setBusyId(item.product_id);
    try {
      await updateItem(item.product_id, quantity);
      toast("Cart quantity updated.", "success");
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
      toast("Item removed from cart.", "success");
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
      toast("Cart cleared.", "success");
    } catch (err) {
      toast(err.message || "Could not clear the cart.", "error");
    } finally {
      setClearing(false);
    }
  }

  async function openOrder(orderId) {
    setSelectedOrder(null);
    setOrderError("");
    setOrderLoading(true);
    try {
      const response = await fetch(`/api/orders/${orderId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not load order details.");
      setSelectedOrder(data);
    } catch (err) {
      setOrderError(err.message || "Could not load order details.");
    } finally {
      setOrderLoading(false);
    }
  }

  async function cancelOrder() {
    if (!selectedOrder || !window.confirm(`Cancel order #${selectedOrder.id}?`)) return;
    setCanceling(true);
    setOrderError("");
    try {
      const response = await fetch(`/api/orders/${selectedOrder.id}/cancel`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not cancel order.");
      toast(`Order #${selectedOrder.id} cancelled.`, "success");
      await refreshOrders();
      await openOrder(selectedOrder.id);
    } catch (err) {
      setOrderError(err.message || "Could not cancel order.");
    } finally {
      setCanceling(false);
    }
  }

  async function requestCancellation() {
    if (
      !selectedOrder ||
      !window.confirm(`Send a cancellation request for order #${selectedOrder.id}? The order remains active until BuyWise reviews it.`)
    ) {
      return;
    }
    setRequestingCancellation(true);
    setOrderError("");
    try {
      const response = await fetch(`/api/orders/${selectedOrder.id}/cancellation-request`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not send cancellation request.");
      toast(
        data.status === "already_requested"
          ? "A cancellation request is already awaiting review."
          : "Cancellation request sent to the seller and BuyWise admin.",
        "success"
      );
      await refreshOrders();
      await openOrder(selectedOrder.id);
    } catch (err) {
      setOrderError(err.message || "Could not send cancellation request.");
    } finally {
      setRequestingCancellation(false);
    }
  }

  if (authLoading) return <main className="min-h-screen bg-page" />;

  if (!user) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-page px-4 text-center">
        <span className="grid h-20 w-20 place-items-center rounded-full bg-panel">
          <ShoppingCart size={34} className="text-muted" />
        </span>
        <p className="t-product">{t("signInToSeeCart")}</p>
        <p className="t-small">{t("signInCartSub")}</p>
        <button type="button" onClick={() => requireAuth(null, t("cartLoginMessage"))} className="btn">
          {t("signIn")}
        </button>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-page px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-6xl">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="t-label mb-3">BuyWise · Marketplace</p>
            <h1 className="t-h2">{t("yourCart")}</h1>
          </div>
          {cart.items.length > 0 && (
            <button type="button" disabled={clearing} onClick={clear} className="t-small underline disabled:opacity-50">
              {clearing ? "Clearing..." : "Clear cart"}
            </button>
          )}
        </div>

        {error && (
          <div className="mb-6 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{error}</span>
            <button type="button" onClick={refresh} className="font-medium underline">Retry</button>
          </div>
        )}

        {loading && cart.items.length === 0 ? (
          <div className="grid gap-4">
            {[0, 1].map((item) => <div key={item} className="h-36 animate-pulse rounded-2xl bg-surface" />)}
          </div>
        ) : cart.items.length === 0 ? (
          <div className="rounded-2xl border border-line bg-panel px-6 py-20 text-center">
            <ShoppingBag size={40} className="mx-auto text-muted" />
            <h2 className="t-h3 mt-4">{t("cartEmptyTitle")}</h2>
            <p className="t-small mx-auto mb-6 mt-2 max-w-sm">{t("cartEmptyHint")}</p>
            <Link to="/home" className="btn">{t("browseProducts")}</Link>
          </div>
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <section className="rounded-2xl border border-line bg-panel px-4 sm:px-6" aria-label="Cart items">
              {cart.items.map((item, index) => {
                const image = cartImage(item);
                const busy = busyId === item.product_id;
                return (
                  <article key={item.id} className={`flex gap-4 py-5 sm:gap-6 ${index > 0 ? "border-t border-line" : ""}`}>
                    <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface sm:h-28 sm:w-28">
                      {image ? <img src={image} alt={item.name} className="h-full w-full object-contain p-2" /> : <ShoppingBag size={24} className="text-muted" />}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="min-w-0">
                        <h2 className="t-product truncate">{item.name}</h2>
                        {item.brand && <p className="t-small mt-1">{item.brand}</p>}
                        <p className="t-num mt-2">{money(item.price)}</p>
                        {!item.available && <p className="mt-1 text-xs text-red-700">Currently unavailable</p>}
                      </div>
                      <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                        <div className="inline-flex h-10 items-center overflow-hidden rounded-full border border-line">
                          <button type="button" disabled={busy || item.quantity <= 1} onClick={() => changeQuantity(item, item.quantity - 1)} className="grid h-10 w-10 place-items-center hover:bg-surface disabled:opacity-40" aria-label="Decrease quantity">
                            <Minus size={14} />
                          </button>
                          <span className="grid h-10 min-w-10 place-items-center border-x border-line text-sm">{item.quantity}</span>
                          <button type="button" disabled={busy || item.quantity >= 100} onClick={() => changeQuantity(item, item.quantity + 1)} className="grid h-10 w-10 place-items-center hover:bg-surface disabled:opacity-40" aria-label="Increase quantity">
                            <Plus size={14} />
                          </button>
                        </div>
                        <button type="button" disabled={busy} onClick={() => remove(item.product_id)} className="t-small inline-flex items-center gap-1.5 hover:text-red-700 disabled:opacity-50">
                          <Trash2 size={14} /> Remove
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>

            <aside className="rounded-2xl border border-line bg-panel p-5 sm:p-6 lg:sticky lg:top-6">
              <h2 className="t-h3">Order summary</h2>
              <div className="mt-5 space-y-3 text-sm">
                <div className="flex justify-between gap-3 text-ink-2">
                  <span>Subtotal ({cart.total_items} items)</span>
                  <span>{money(cart.subtotal)}</span>
                </div>
                <div className="flex justify-between gap-3 text-ink-2">
                  <span>Delivery</span>
                  <span>{money(cart.delivery_charge)}</span>
                </div>
                <div className="flex justify-between gap-3 border-t border-line pt-4 text-base font-medium">
                  <span>Total</span>
                  <span>{money(cart.total)}</span>
                </div>
              </div>
              <button type="button" onClick={() => navigate("/checkout")} className="btn mt-6 w-full">
                Proceed to checkout <ArrowRight size={16} className="ml-2" />
              </button>
              <p className="t-small mt-4 text-center">Delivery is calculated for the whole cart.</p>
            </aside>
          </div>
        )}

        {orders.length > 0 && (
          <section className="mt-14">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="t-label mb-2">Order history</p>
                <h2 className="t-h3">My orders</h2>
              </div>
              <p className="t-small">Select an order to view items, delivery, and tracking.</p>
            </div>
            <div className="grid gap-3">
              {orders.map((order) => (
                <button key={order.id} type="button" onClick={() => openOrder(order.id)} className="group flex w-full flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-panel p-5 text-left transition hover:border-ink">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="t-product">Order #{order.id}</span>
                      <span className="rounded-full border border-line px-2.5 py-1 text-xs capitalize">
                        {order.status === "delivered" ? "Completed" : order.status?.replace(/_/g, " ")}
                      </span>
                      {hasExhaustedDeliveryPin(order) && (
                        <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700">
                          PIN failed
                        </span>
                      )}
                    </span>
                    <span className="t-small mt-2 block">
                      {order.payment_method?.replace(/_/g, " ") || "Cash on Delivery"}
                      {" · Payment "}
                      {order.payment_status || "pending"}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="t-num">{money(order.total)}</span>
                    <ArrowRight size={16} className="transition group-hover:translate-x-1" />
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      {(selectedOrder || orderLoading || orderError) && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-3 sm:p-6" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            setSelectedOrder(null);
            setOrderError("");
          }
        }}>
          <section className="modal-scroll max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-page p-4 shadow-2xl sm:p-6" role="dialog" aria-modal="true" aria-labelledby="order-dialog-title">
            <div className="flex items-start justify-between gap-4 border-b border-line pb-5">
              <div>
                <p className="t-label mb-2">Order details</p>
                <h2 id="order-dialog-title" className="t-h3">
                  {selectedOrder ? `Order #${selectedOrder.id}` : "Loading order"}
                </h2>
                {selectedOrder && (
                  <p className="t-small mt-2 capitalize">
                    {selectedOrder.status === "delivered" ? "Completed" : selectedOrder.status?.replace(/_/g, " ")}
                    {" · Cash on Delivery · payment "}{selectedOrder.payment_status || "pending"}
                    {hasExhaustedDeliveryPin(selectedOrder) && (
                      <span className="ml-2 inline-flex rounded-full border border-red-200 bg-red-50 px-2 py-0.5 font-medium text-red-700">
                        PIN failed
                      </span>
                    )}
                  </p>
                )}
              </div>
              <button type="button" onClick={() => { setSelectedOrder(null); setOrderError(""); }} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line" aria-label="Close order details"><X size={17} /></button>
            </div>

            {orderLoading && <div className="h-32 animate-pulse bg-surface" />}
            {orderError && <p className="mt-4 text-sm text-red-700" role="alert">{orderError}</p>}
            {selectedOrder && (
              <>
                <p className="t-small mt-4 flex items-center gap-2"><Clock3 size={15} /> Placed {orderDate(selectedOrder.created_at)}</p>
                <div className="mt-6 grid gap-6 md:grid-cols-[1fr_0.8fr]">
                  <section>
                    <h3 className="t-label">Items</h3>
                    <div className="mt-3 divide-y divide-line border-y border-line">
                      {selectedOrder.items?.map((item) => (
                        <div key={item.id} className="flex justify-between gap-3 py-3 text-sm">
                          <span>
                            {item.product_name} × {item.quantity}
                            {Number(item.cod_failed_attempts) >= 3 && (
                              <span className="mt-1 block text-xs font-medium text-red-700">
                                PIN verification failed · seller and admin notified
                              </span>
                            )}
                          </span>
                          <span className="shrink-0">{money(item.line_total)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 space-y-2 text-sm">
                      <div className="flex justify-between"><span className="text-muted">Subtotal</span><span>{money(selectedOrder.subtotal)}</span></div>
                      <div className="flex justify-between"><span className="text-muted">Delivery</span><span>{money(selectedOrder.delivery_charge)}</span></div>
                      <div className="flex justify-between border-t border-line pt-3 font-medium"><span>Total</span><span>{money(selectedOrder.total)}</span></div>
                    </div>
                  </section>
                  <section>
                    <h3 className="t-label flex items-center gap-2"><MapPin size={15} /> Delivery</h3>
                    <p className="t-body mt-3">{selectedOrder.ship_receiver_name}</p>
                    <p className="t-small mt-1">{selectedOrder.ship_phone}</p>
                    {selectedOrder.ship_email && <p className="t-small mt-1">{selectedOrder.ship_email}</p>}
                    <p className="t-small mt-2">
                      {[selectedOrder.ship_address, selectedOrder.ship_city, selectedOrder.ship_state, selectedOrder.ship_postal_code].filter(Boolean).join(", ")}
                    </p>
                    {selectedOrder.ship_landmark && <p className="t-small mt-1">Landmark: {selectedOrder.ship_landmark}</p>}
                    {selectedOrder.notes && <p className="t-small mt-2">Instructions: {selectedOrder.notes}</p>}
                    <p className="t-small mt-4 rounded-xl bg-surface p-3">
                      COD is marked collected only after BuyWise staff verifies delivery payment. Current payment status: {selectedOrder.payment_status || "pending"}.
                    </p>
                  </section>
                </div>
                <section className="mt-7 border-t border-line pt-5">
                  <h3 className="t-label flex items-center gap-2"><PackageCheck size={15} /> Tracking history</h3>
                  <div className="mt-3 space-y-2">
                    {(selectedOrder.history || []).map((event) => (
                      <div key={event.id} className="flex gap-3 rounded-xl border border-line bg-panel p-3">
                        <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
                        <div>
                          <p className="text-sm font-medium capitalize">{orderHistoryLabel(event.status)}</p>
                          <p className="t-small mt-1">{event.note || ""}</p>
                          <p className="t-small mt-1">{orderDate(event.created_at)}</p>
                        </div>
                      </div>
                    ))}
                    {!selectedOrder.history?.length && <p className="t-small">No tracking updates yet.</p>}
                  </div>
                </section>
                <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-line pt-5">
                  <button type="button" onClick={() => downloadOrderBill(selectedOrder)} className="btn-outline">
                    <Download size={15} className="mr-2" /> Download bill
                  </button>
                  {canCancel(selectedOrder) && (
                    <button type="button" onClick={cancelOrder} disabled={canceling} className="btn-outline text-red-700">
                      {canceling ? "Cancelling..." : "Cancel order"}
                    </button>
                  )}
                  {canRequestCancellation(selectedOrder) && (
                    <button type="button" onClick={requestCancellation} disabled={requestingCancellation} className="btn-outline text-red-700">
                      {requestingCancellation ? "Sending request..." : "Request cancellation"}
                    </button>
                  )}
                  {hasPendingCancellationRequest(selectedOrder) && (
                    <p className="t-small self-center text-amber-800">Cancellation request sent; awaiting seller and admin review.</p>
                  )}
                  {!canCancel(selectedOrder) &&
                    !canRequestCancellation(selectedOrder) &&
                    !hasPendingCancellationRequest(selectedOrder) &&
                    !["cancelled", "delivered"].includes(selectedOrder.status) && (
                    <p className="t-small self-center">This order can no longer be cancelled.</p>
                  )}
                  <Link to={`/orders/${selectedOrder.id}`} className="btn">
                    Full tracking
                  </Link>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

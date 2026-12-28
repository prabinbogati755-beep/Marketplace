import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Check, Clock3, RefreshCw } from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";

import { useAuth } from "../hooks/useAuth";
import { useCart } from "../hooks/useCart";
import { useToast } from "../hooks/useToast";
import { downloadOrderBill } from "../lib/orderBill";
import {
  canRequestCancellation,
  hasPendingCancellationRequest,
} from "../lib/orderCancellation";

const money = (value) =>
  `Rs. ${Number(value || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

const TRACKING_STAGES = [
  { status: "placed", label: "Order placed" },
  { status: "confirmed", label: "Seller confirmed" },
  { status: "processing", label: "Preparing order" },
  { status: "shipped", label: "Handed to delivery" },
  { status: "out_for_delivery", label: "Out for delivery" },
  { status: "delivered", label: "Delivered" },
];

const STATUS_LABELS = {
  placed: "Order placed",
  confirmed: "Confirmed",
  processing: "Preparing order",
  packed: "Packed",
  shipped: "Handed to delivery",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
  return_requested: "Return requested",
  returned: "Returned",
  refunded: "Refunded",
  payment_pending: "COD payment pending",
  payment_reported: "COD collection reported",
  payment_collected: "COD payment verified",
  payment_refunded: "COD payment refunded",
  cod_pin_attempts_exhausted: "PIN verification failed",
  cancellation_requested: "Cancellation requested",
  cancellation_request_rejected: "Cancellation request declined",
};

function statusLabel(status) {
  return STATUS_LABELS[status] || String(status || "Update").replace(/_/g, " ");
}

function formatTrackingDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time unavailable";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function OrderDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const { token } = useAuth();
  const { refreshOrders } = useCart();
  const toast = useToast();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportDescription, setReportDescription] = useState("");
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [cancellationRequestSubmitting, setCancellationRequestSubmitting] = useState(false);
  const [codActionItemId, setCodActionItemId] = useState(null);
  const [codCodeModalCodes, setCodCodeModalCodes] = useState(
    () => location.state?.codDeliveryCodes || []
  );
  const [codCodeModalOpen, setCodCodeModalOpen] = useState(
    () => Boolean(location.state?.codDeliveryCodes?.length)
  );

  const load = useCallback(async ({ background = false } = {}) => {
    if (background) {
      setRefreshing(true);
      setRefreshError("");
    } else {
      setLoading(true);
      setError("");
    }
    try {
      const response = await fetch(`/api/orders/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not load order.");
      setOrder(data);
      setRefreshError("");
    } catch (err) {
      if (background) setRefreshError(err.message || "Could not refresh tracking.");
      else setError(err.message || "Could not load order.");
    } finally {
      if (background) setRefreshing(false);
      else setLoading(false);
    }
  }, [id, token]);

  useEffect(() => {
    if (token) Promise.resolve().then(load);
  }, [token, id, load]);

  useEffect(() => {
    if (!token || !order) return undefined;
    const intervalId = window.setInterval(() => {
      load({ background: true });
    }, 30000);
    return () => window.clearInterval(intervalId);
  }, [load, order, token]);

  async function cancelOrder() {
    try {
      const response = await fetch(`/api/orders/${id}/cancel`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not cancel order.");
      toast("Order cancelled.", "success");
      await Promise.all([load(), refreshOrders()]);
    } catch (err) {
      toast(err.message || "Could not cancel order.", "error");
    }
  }

  async function requestCancellation() {
    if (
      !window.confirm(`Send a cancellation request for order #${id}? The order remains active until BuyWise reviews it.`)
    ) {
      return;
    }
    setCancellationRequestSubmitting(true);
    try {
      const response = await fetch(`/api/orders/${id}/cancellation-request`, {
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
      await Promise.all([load(), refreshOrders()]);
    } catch (err) {
      toast(err.message || "Could not send cancellation request.", "error");
    } finally {
      setCancellationRequestSubmitting(false);
    }
  }

  async function submitProblemReport(event) {
    event.preventDefault();
    setReportSubmitting(true);
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          target_type: "order",
          target_id: Number(id),
          reason: reportReason,
          description: reportDescription.trim(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not send your report.");
      toast("Problem reported to the order sellers and BuyWise admin.", "success");
      setReportOpen(false);
      setReportReason("");
      setReportDescription("");
      await load({ background: true });
    } catch (err) {
      toast(err.message || "Could not send your report.", "error");
    } finally {
      setReportSubmitting(false);
    }
  }

  async function issueCodCode(item) {
    setCodActionItemId(item.id);
    try {
      const response = await fetch(`/api/orders/${id}/items/${item.id}/cod-code`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not issue a new handoff PIN.");
      setCodCodeModalCodes([data]);
      setCodCodeModalOpen(true);
      await load({ background: true });
    } catch (err) {
      toast(err.message || "Could not issue a new handoff PIN.", "error");
    } finally {
      setCodActionItemId(null);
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

  const canCancel =
    ["pending", "placed", "confirmed", "processing", "packed"].includes(order.status) &&
    !(order.items || []).some((item) => ["shipped", "out_for_delivery", "delivered"].includes(item.status));
  const isTerminal = ["cancelled", "returned", "refunded"].includes(order.status);
  const progressStatus = order.status === "return_requested"
    ? "delivered"
    : TRACKING_STAGES.some((stage) => stage.status === order.status)
      ? order.status
      : order.status === "packed"
        ? "processing"
      : [...(order.history || [])].reverse()
        .find((event) => TRACKING_STAGES.some((stage) => stage.status === event.status))
        ?.status;
  const progressIndex = TRACKING_STAGES.findIndex((stage) => stage.status === progressStatus);
  const paymentStatus = order.payment_status || "pending";
  const driverConfirmedItems = (order.items || []).filter((item) => item.cod_driver_confirmed_at);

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
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => load({ background: true })}
                className="btn-outline btn-sm"
                disabled={refreshing}
              >
                <RefreshCw size={14} className={`mr-2 ${refreshing ? "animate-spin" : ""}`} />
                Refresh tracking
              </button>
              <button type="button" onClick={() => downloadOrderBill(order)} className="btn-outline btn-sm">
                Download bill
              </button>
              {canCancel && (
                <button type="button" onClick={cancelOrder} className="btn-outline btn-sm text-red-700">
                  Cancel order
                </button>
              )}
              {canRequestCancellation(order) && (
                <button
                  type="button"
                  onClick={requestCancellation}
                  disabled={cancellationRequestSubmitting}
                  className="btn-outline btn-sm text-red-700"
                >
                  {cancellationRequestSubmitting ? "Sending request..." : "Request cancellation"}
                </button>
              )}
            </div>
          </div>

          {hasPendingCancellationRequest(order) && (
            <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              Your cancellation request was sent to the seller and BuyWise admin. The order remains active while they review it and coordinate parcel recovery.
            </p>
          )}

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <section>
              <h2 className="font-bold text-[#0f172a] text-sm uppercase tracking-wider">
                Items
              </h2>
              <div className="mt-3 space-y-2 border-t border-[#e2e8f0] pt-3">
                {order.items?.map((item) => (
                  <div key={item.id} className="flex justify-between gap-3 border-b border-[#e2e8f0] pb-2 text-sm last:border-0">
                    <span className="text-[#475569]">
                      {item.product_name} × {item.quantity}
                      <span className="mt-1 block text-xs capitalize text-muted">{statusLabel(item.status)}</span>
                    </span>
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
                {[order.ship_address, order.ship_city, order.ship_state, order.ship_postal_code].filter(Boolean).join(", ")}
                {order.ship_landmark && <><br />Landmark: {order.ship_landmark}</>}
                {order.ship_email && <><br />{order.ship_email}</>}
              </p>
            </section>
          </div>

          {order.notes && (
            <p className="mt-4 text-sm text-[#475569]">
              <strong className="text-[#0f172a]">Delivery instructions:</strong> {order.notes}
            </p>
          )}

          {order.payment_method === "cash_on_delivery" && (
            <section className="mt-5 rounded-xl border border-line bg-panel p-4">
              <p className="text-sm text-ink-2">
                COD payment: <strong className="capitalize text-ink">{paymentStatus}</strong>.
                {paymentStatus === "collected"
                  ? " Delivery staff verified the handoff PIN and reported collecting the cash. No further payment is due."
                  : paymentStatus === "refunded"
                    ? " BuyWise recorded a refund for this payment."
                    : ` ${driverConfirmedItems.length} of ${order.items?.filter((item) => item.status !== "cancelled").length || 0} item handoffs confirmed by delivery staff.`}
              </p>
              {paymentStatus === "pending" && (
                <p className="mt-2 text-xs leading-5 text-amber-900">
                  Keep the PIN private until the delivery person hands over the item and collects the cash. The delivery person enters it to record the handoff.
                </p>
              )}
            </section>
          )}

          {order.payment_method === "cash_on_delivery" && (order.items || []).map((item) => {
            return (
              <section key={item.id} className="mt-3 rounded-xl border border-line bg-page p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-ink">{item.product_name}</h3>
                      {item.status === "delivered" && (
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                          Completed
                        </span>
                      )}
                      {!item.cod_driver_confirmed_at && Number(item.cod_failed_attempts) >= 3 && (
                        <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700">
                          PIN failed
                        </span>
                      )}
                    </div>
                    <p className="t-small mt-1">Seller: {item.seller_name || "BuyWise Direct"}</p>
                  </div>
                  <div className="text-right text-xs text-muted">
                    <p>
                      {item.cod_driver_confirmed_at
                        ? `Delivery confirmed · ${formatTrackingDate(item.cod_driver_confirmed_at)}`
                        : Number(item.cod_failed_attempts) >= 3
                          ? "PIN attempts exhausted · replace the PIN to continue"
                          : "Waiting for delivery person to verify the PIN"}
                    </p>
                  </div>
                </div>
                {item.cod_code_expires_at && !item.cod_driver_confirmed_at && (
                  <p className="t-small mt-2">PIN expires {formatTrackingDate(item.cod_code_expires_at)}.</p>
                )}
                {!item.cod_driver_confirmed_at && Number(item.cod_failed_attempts) >= 3 && (
                  <p className="mt-2 text-xs leading-5 text-red-700">
                    Three incorrect attempts were reported to the seller and admin. Replace the PIN before another delivery attempt.
                  </p>
                )}
                {!item.cod_driver_confirmed_at && order.payment_status === "pending" && (
                  <button
                    type="button"
                    onClick={() => issueCodCode(item)}
                    disabled={codActionItemId === item.id}
                    className="btn-outline btn-sm mt-3"
                  >
                    {codActionItemId === item.id ? "Issuing..." : "Lost your PIN? Replace it"}
                  </button>
                )}
              </section>
            );
          })}

          <div className="mt-6 flex justify-end gap-6 border-t border-[#e2e8f0] pt-4">
            <span className="text-[#475569]">Delivery {money(order.delivery_charge)}</span>
            <strong className="text-[#0f172a]">Total {money(order.total)}</strong>
          </div>

          <section className="mt-7 border-t border-line pt-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="t-label">Tracking</h2>
                <p className="t-small mt-1">Status updates from the seller and BuyWise team.</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <p className="t-small flex items-center gap-1.5 text-muted">
                  <Clock3 size={14} /> Refreshes about every 30 seconds while this page is open
                </p>
                <button
                  type="button"
                  onClick={() => setReportOpen(true)}
                  className="btn-outline btn-sm"
                >
                  Report a problem
                </button>
              </div>
            </div>

            {refreshError && (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">
                {refreshError} The last loaded tracking information is still shown.
              </p>
            )}

            {!isTerminal && (
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" aria-label="Order progress">
                {TRACKING_STAGES.map((stage, index) => {
                  const complete = progressIndex >= 0 && index < progressIndex;
                  const current = index === progressIndex;
                  return (
                    <div key={stage.status} className="rounded-xl border border-line bg-panel p-3">
                      <span className={`grid h-7 w-7 place-items-center rounded-full ${
                        complete || current ? "bg-ink text-white" : "bg-surface text-muted"
                      }`}>
                        {complete ? <Check size={15} /> : <span className="text-xs">{index + 1}</span>}
                      </span>
                      <p className={`t-small mt-2 ${current ? "font-semibold text-ink" : "text-ink-2"}`}>
                        {stage.label}
                      </p>
                      <p className="mt-1 text-[11px] uppercase tracking-wide text-muted">
                        {current ? "Current" : complete ? "Complete" : "Upcoming"}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {order.status === "cancelled" && (
              <p className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                This order was cancelled. See the updates below for when it was cancelled.
              </p>
            )}
            {order.status === "return_requested" && (
              <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                A return request is being reviewed. The delivery history remains below.
              </p>
            )}

            {order.history?.length > 0 ? (
              <ol className="mt-5 space-y-3">
                {[...order.history].reverse().map((event) => {
                  const item = order.items?.find(
                    (orderItem) => String(orderItem.id) === String(event.order_item_id)
                  );
                  return (
                    <li key={event.id} className="rounded-xl border border-line bg-panel p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <strong className="text-sm text-ink">{statusLabel(event.status)}</strong>
                        <time className="t-small text-muted" dateTime={event.created_at}>
                          {formatTrackingDate(event.created_at)}
                        </time>
                      </div>
                      {item && <p className="t-small mt-2">Item: {item.product_name}</p>}
                      {event.note && <p className="t-small mt-1 text-ink-2">{event.note}</p>}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="t-small mt-5 rounded-xl border border-line bg-panel p-4">
                No tracking updates have been recorded yet.
              </p>
            )}
            <p className="t-small mt-4 text-muted">
              This timeline shows confirmed order updates; live courier GPS and an estimated delivery time are not available.
            </p>
          </section>
          {(order.issue_reports || []).length > 0 && (
            <section className="mt-7 border-t border-line pt-6">
              <h2 className="t-label">Problem reports</h2>
              <ul className="mt-3 space-y-3">
                {order.issue_reports.map((report) => (
                  <li key={report.id} className="rounded-xl border border-line bg-panel p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-sm text-ink">{report.reason}</strong>
                      <span className="t-small capitalize text-muted">{report.status.replace(/_/g, " ")}</span>
                    </div>
                    {report.description && <p className="t-small mt-2 whitespace-pre-wrap text-ink-2">{report.description}</p>}
                    {report.resolution_note && (
                      <p className="t-small mt-2 rounded-lg bg-surface p-3 text-ink-2">
                        BuyWise update: {report.resolution_note}
                      </p>
                    )}
                    <time className="t-small mt-2 block text-muted" dateTime={report.created_at}>
                      Reported {formatTrackingDate(report.created_at)}
                    </time>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
      {codCodeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setCodCodeModalOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="cod-pin-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-lg rounded-[24px] border border-line bg-page p-5 shadow-xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="cod-pin-title" className="t-h3">Your COD delivery PIN</h2>
                <p className="t-small mt-1">Save this securely. Each PIN expires after 3 days; replacing it invalidates the previous PIN.</p>
              </div>
              <button type="button" onClick={() => setCodCodeModalOpen(false)} aria-label="Close PIN dialog" className="rounded-full px-2 py-1 text-muted hover:bg-surface">×</button>
            </div>
            <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              Share this PIN with the delivery person only after they hand over the item and collect the cash. Sellers and admins cannot see it.
            </p>
            <div className="mt-4 space-y-3">
              {codCodeModalCodes.map((entry) => (
                <div key={entry.order_item_id} className="rounded-xl border border-line bg-panel p-4">
                  <p className="t-small">{entry.product_name}</p>
                  <p className="mt-2 font-mono text-3xl font-bold tracking-[0.3em] text-ink">{entry.code}</p>
                  <p className="t-small mt-2">Expires {formatTrackingDate(entry.expires_at)}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-end">
              <button type="button" onClick={() => setCodCodeModalOpen(false)} className="btn-outline btn-sm">I saved it</button>
            </div>
          </section>
        </div>
      )}
      {reportOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !reportSubmitting && setReportOpen(false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-issue-title"
            onSubmit={submitProblemReport}
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-lg rounded-[24px] border border-line bg-page p-5 shadow-xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="order-issue-title" className="t-h3">Report a problem</h2>
                <p className="t-small mt-1">Order #{order.id} · Sent to its sellers and BuyWise admin.</p>
              </div>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                disabled={reportSubmitting}
                aria-label="Close report form"
                className="rounded-full px-2 py-1 text-muted hover:bg-surface disabled:opacity-50"
              >
                ×
              </button>
            </div>
            <label className="mt-5 block text-sm font-medium text-ink" htmlFor="order-issue-reason">
              What went wrong?
            </label>
            <select
              id="order-issue-reason"
              required
              value={reportReason}
              onChange={(event) => setReportReason(event.target.value)}
              className="mt-1 w-full rounded-xl border border-line bg-panel px-3 py-2.5 text-sm text-ink"
            >
              <option value="">Choose an issue</option>
              <option value="Delivery delay">Delivery delay</option>
              <option value="Damaged or wrong item">Damaged or wrong item</option>
              <option value="Payment issue">Payment issue</option>
              <option value="Seller communication">Seller communication</option>
              <option value="Other">Other</option>
            </select>
            <label className="mt-4 block text-sm font-medium text-ink" htmlFor="order-issue-details">
              Details
            </label>
            <textarea
              id="order-issue-details"
              required
              minLength={10}
              maxLength={2000}
              rows={5}
              value={reportDescription}
              onChange={(event) => setReportDescription(event.target.value)}
              placeholder="Describe the problem so the seller and admin can investigate."
              className="mt-1 w-full resize-y rounded-xl border border-line bg-panel px-3 py-2.5 text-sm text-ink"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                disabled={reportSubmitting}
                className="btn-outline btn-sm"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={reportSubmitting}
                className="btn-outline btn-sm"
              >
                {reportSubmitting ? "Sending..." : "Send report"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

const CANCELLATION_EVENTS = new Set([
  "cancellation_requested",
  "cancellation_request_rejected",
]);

export function latestCancellationRequestStatus(order) {
  const events = (order?.history || []).filter((event) =>
    CANCELLATION_EVENTS.has(event.status)
  );
  return events[events.length - 1]?.status || null;
}

export function hasPendingCancellationRequest(order) {
  if (["cancelled", "delivered", "return_requested", "returned", "refunded"].includes(order?.status)) {
    return false;
  }
  return latestCancellationRequestStatus(order) === "cancellation_requested";
}

export function canRequestCancellation(order) {
  const items = order?.items || [];
  return Boolean(
    order &&
    order.payment_status === "pending" &&
    !["cancelled", "delivered", "return_requested", "returned", "refunded"].includes(order.status) &&
    items.some((item) => ["shipped", "out_for_delivery"].includes(item.status)) &&
    !items.some((item) => item.status === "delivered") &&
    !hasPendingCancellationRequest(order)
  );
}

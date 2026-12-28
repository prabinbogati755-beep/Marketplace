function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

export function downloadOrderBill(order) {
  const date = order.created_at
    ? new Date(order.created_at).toLocaleString()
    : "Date unavailable";
  const rows = (order.items || []).map((item) => `
    <tr>
      <td>${escapeHtml(item.product_name)} × ${escapeHtml(item.quantity)}</td>
      <td>${escapeHtml(`Rs. ${Number(item.line_total || 0).toLocaleString("en-US")}`)}</td>
    </tr>`).join("");
  const address = [
    order.ship_address,
    order.ship_city,
    order.ship_state,
    order.ship_postal_code,
    order.ship_landmark && `Landmark: ${order.ship_landmark}`,
  ].filter(Boolean).map(escapeHtml).join(", ");
  const codHandoffChecks = (order.items || []).map((item) => `
    <p>${escapeHtml(item.product_name)} — delivery PIN verified: ${escapeHtml(item.cod_driver_confirmed_at ? new Date(item.cod_driver_confirmed_at).toLocaleString() : "pending")}</p>`).join("");
  const documentHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>BuyWise Order #${escapeHtml(order.id)}</title>
<style>
body{font:15px Arial,sans-serif;color:#171717;margin:48px auto;max-width:760px;padding:0 24px}
h1{font-size:28px;font-weight:500}.muted{color:#666}.row{display:flex;justify-content:space-between;gap:24px}
table{width:100%;border-collapse:collapse;margin:24px 0}td{padding:12px 0;border-bottom:1px solid #ddd}
td:last-child{text-align:right;white-space:nowrap}.total{font-size:20px;font-weight:700}
</style></head><body>
<h1>BuyWise · Order #${escapeHtml(order.id)}</h1>
<p class="muted">${escapeHtml(date)} · ${escapeHtml(order.status)} · Cash on Delivery (${escapeHtml(order.payment_status || "pending")})</p>
<h2>Items</h2><table>${rows}</table>
<div class="row"><span>Subtotal</span><span>Rs. ${Number(order.subtotal || 0).toLocaleString("en-US")}</span></div>
<div class="row" style="margin-top:10px"><span>Delivery</span><span>Rs. ${Number(order.delivery_charge || 0).toLocaleString("en-US")}</span></div>
<div class="row total" style="border-top:1px solid #aaa;margin-top:14px;padding-top:14px"><span>Total</span><span>Rs. ${Number(order.total || 0).toLocaleString("en-US")}</span></div>
<h2>Delivery</h2><p>${escapeHtml(order.ship_receiver_name)} · ${escapeHtml(order.ship_phone)}</p><p>${address}</p>
${order.ship_email ? `<p>${escapeHtml(order.ship_email)}</p>` : ""}
${order.notes ? `<p><strong>Delivery instructions:</strong> ${escapeHtml(order.notes)}</p>` : ""}
${order.payment_method === "cash_on_delivery" ? `<h2>COD handoff record</h2>${codHandoffChecks}<p class="muted">Delivery staff verified the customer PIN and reported collecting cash. This record does not confirm courier remittance to the seller.</p>` : ""}
</body></html>`;
  const blob = new Blob([documentHtml], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `buywise-order-${order.id}.html`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

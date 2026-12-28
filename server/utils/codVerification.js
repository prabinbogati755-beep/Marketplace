const crypto = require("crypto");
const { createNotification, logActivity } = require("./logger");

const CODE_TTL_MS = 3 * 24 * 60 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 3;
const MAX_RESENDS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;

function generateCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function hashCode(orderItemId, code) {
  const secret = process.env.COD_OTP_SECRET || process.env.JWT_SECRET;
  if (!secret) throw new Error("COD verification secret is not configured.");
  return crypto
    .createHmac("sha256", secret)
    .update(`${orderItemId}:${code}`)
    .digest("hex");
}

function matchesCode(orderItemId, code, storedHash) {
  const expected = Buffer.from(hashCode(orderItemId, code), "hex");
  const actual = Buffer.from(String(storedHash || ""), "hex");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

async function completeCodOrderIfReady(client, orderId) {
  const { rows } = await client.query(
    `SELECT o.user_id, o.status, o.payment_status,
            COUNT(*) FILTER (WHERE i.status <> 'cancelled') AS active_item_count,
            BOOL_AND(
              i.status = 'cancelled'
              OR (
                i.status = 'delivered'
                AND c.driver_confirmed_at IS NOT NULL
              )
            ) AS confirmations_complete
     FROM orders o
     JOIN order_items i ON i.order_id = o.id
     LEFT JOIN cod_delivery_confirmations c ON c.order_item_id = i.id
     WHERE o.id = $1
     GROUP BY o.id;`,
    [orderId]
  );
  const order = rows[0];
  if (
    !order ||
    order.status !== "delivered" ||
    order.payment_status !== "pending" ||
    Number(order.active_item_count) === 0 ||
    !order.confirmations_complete
  ) {
    return false;
  }

  const updated = await client.query(
    `UPDATE orders
     SET payment_status = 'collected', updated_at = NOW()
     WHERE id = $1 AND payment_status = 'pending'
     RETURNING user_id;`,
    [orderId]
  );
  if (updated.rows.length === 0) return false;

  const note = "Delivery staff verified the customer handoff PIN and reported COD cash collected.";
  await client.query(
    `INSERT INTO order_status_history (order_id, status, note)
     VALUES ($1, 'payment_collected', $2);`,
    [orderId, note]
  );
  await createNotification(client, {
    userId: updated.rows[0].user_id,
    title: `Delivery and COD recorded for Order #${orderId}`,
    message: "Delivery staff verified your handoff PIN and reported collecting the COD cash.",
    type: "order",
    link: `/orders/${orderId}`,
  });

  const sellers = await client.query(
    `SELECT DISTINCT COALESCE(s.seller_user_id, s.user_id) AS user_id
     FROM order_items i
     JOIN sellers s ON s.id = i.seller_id
     WHERE i.order_id = $1;`,
    [orderId]
  );
  for (const seller of sellers.rows) {
    await createNotification(client, {
      userId: seller.user_id,
      title: `Delivery confirmed for Order #${orderId}`,
      message: "Delivery staff verified the handoff PIN and reported collecting COD cash for this order.",
      type: "order",
      link: "/seller/products",
    });
  }
  await logActivity(client, {
    action: "cod_delivery_staff_confirmed",
    entityType: "order",
    entityId: orderId,
    details: { verification: "delivery_staff_pin_and_cash_attestation" },
  });
  return true;
}

module.exports = {
  CODE_TTL_MS,
  MAX_FAILED_ATTEMPTS,
  MAX_RESENDS,
  RESEND_COOLDOWN_MS,
  generateCode,
  hashCode,
  matchesCode,
  completeCodOrderIfReady,
};

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../config/db");
const { completeCodOrderIfReady, matchesCode, MAX_FAILED_ATTEMPTS } = require("../utils/codVerification");
const { createNotification, logActivity } = require("../utils/logger");

const DELIVERY_ID_REGEX = /^[a-z0-9_]{3,30}$/;
const MIN_PASSWORD_LENGTH = 12;
const MAX_LOGIN_ATTEMPTS = 5;
const PIN_FAILURE_REASON = "Delivery PIN attempts exhausted";

async function recordExhaustedPinReport(client, item, driverId, failedAttempts = Number(item.failed_attempts)) {
  const existing = await client.query(
    `SELECT id FROM reports
     WHERE source = 'delivery'
       AND target_type = 'order'
       AND target_id = $1
       AND reason = $2
       AND created_at >= $3
     LIMIT 1;`,
    [item.order_id, PIN_FAILURE_REASON, item.last_issued_at]
  );
  if (existing.rows[0]) return existing.rows[0].id;

  const title = `Delivery PIN failed for Order #${item.order_id}`;
  const description = `Order item #${item.order_item_id}: Delivery staff entered an incorrect PIN ${failedAttempts} times (limit ${MAX_FAILED_ATTEMPTS}) for ${item.product_name}. Further attempts are locked until the customer issues a new PIN.`;
  const report = await client.query(
    `INSERT INTO reports
       (reporter_id, target_type, target_id, reason, description, seller_id, product_id, title, source)
     VALUES ($1, 'order', $2, $3, $4, $5, $6, $7, 'delivery')
     RETURNING id;`,
    [
      driverId,
      item.order_id,
      PIN_FAILURE_REASON,
      description,
      item.seller_id,
      item.product_id,
      title,
    ]
  );
  const reportId = report.rows[0].id;
  await client.query(
    `INSERT INTO order_status_history (order_id, order_item_id, status, note, changed_by)
     VALUES ($1, $2, 'cod_pin_attempts_exhausted', $3, $4);`,
    [
      item.order_id,
      item.order_item_id,
      `Delivery PIN locked after ${failedAttempts} incorrect attempts. Seller and admin were notified; a new customer PIN is required.`,
      driverId,
    ]
  );

  if (item.seller_id) {
    await client.query(
      `INSERT INTO report_seller_recipients (report_id, seller_id)
       VALUES ($1, $2) ON CONFLICT (report_id, seller_id) DO NOTHING;`,
      [reportId, item.seller_id]
    );
    const seller = await client.query(
      "SELECT COALESCE(seller_user_id, user_id) AS user_id FROM sellers WHERE id = $1;",
      [item.seller_id]
    );
    if (seller.rows[0]?.user_id) {
      await createNotification(client, {
        userId: seller.rows[0].user_id,
        title: `Delivery PIN failed for Order #${item.order_id}`,
        message: `${item.product_name}: three incorrect delivery PIN attempts. The customer must issue a new PIN before another attempt.`,
        type: "order",
        link: "/seller/products",
      });
    }
  }

  await createNotification(client, {
    userId: item.customer_id,
    title: `Delivery PIN locked for Order #${item.order_id}`,
    message: `The delivery PIN for ${item.product_name} was entered incorrectly three times. The seller and admin were notified; issue a new PIN before another attempt.`,
    type: "order",
    link: `/orders/${item.order_id}`,
  });
  const admins = await client.query(
    "SELECT id FROM users WHERE role = 'admin' AND status = 'active';"
  );
  for (const admin of admins.rows) {
    await createNotification(client, {
      userId: admin.id,
      title: `Delivery PIN attempts exhausted for Order #${item.order_id}`,
      message: `${item.product_name} is still out for delivery. Review the delivery failure report and contact the seller/customer.`,
      type: "order",
      link: "/admin/dashboard",
    });
  }
  await logActivity(client, {
    actorId: driverId,
    actorRole: "delivery",
    action: "cod_pin_attempts_exhausted",
    entityType: "order",
    entityId: item.order_id,
    details: { orderItemId: item.order_item_id, reportId, failedAttempts },
  });
  return reportId;
}

function createDeliveryToken(userId) {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: "12h" });
}

exports.login = async (req, res) => {
  const deliveryId = String(req.body.delivery_id || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  if (!DELIVERY_ID_REGEX.test(deliveryId) || password.length < MIN_PASSWORD_LENGTH || password.length > 128) {
    return res.status(400).json({
      message: `Enter your Delivery ID and a password between ${MIN_PASSWORD_LENGTH} and 128 characters.`,
    });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query(
      `SELECT id, name, username, password_hash
       FROM users
       WHERE LOWER(username) = $1 AND role = 'delivery' AND status = 'active'
       FOR UPDATE;`,
      [deliveryId]
    );
    if (found.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(401).json({ message: "Delivery ID or password is incorrect." });
    }

    const user = found.rows[0];
    const attemptsResult = await client.query(
      "SELECT failed_attempts, locked_until FROM delivery_login_attempts WHERE user_id = $1 FOR UPDATE;",
      [user.id]
    );
    const attempts = attemptsResult.rows[0];
    if (attempts?.locked_until && new Date(attempts.locked_until).getTime() > Date.now()) {
      await client.query("ROLLBACK");
      return res.status(429).json({ message: "Too many sign-in attempts. Try again in 15 minutes." });
    }

    const validPassword = user.password_hash
      ? await bcrypt.compare(password, user.password_hash)
      : false;
    if (!validPassword) {
      const nextAttempts = Math.min(Number(attempts?.failed_attempts || 0) + 1, MAX_LOGIN_ATTEMPTS);
      await client.query(
        `INSERT INTO delivery_login_attempts (user_id, failed_attempts, locked_until, updated_at)
         VALUES ($1, $2, CASE WHEN $2 >= $3 THEN NOW() + INTERVAL '15 minutes' ELSE NULL END, NOW())
         ON CONFLICT (user_id) DO UPDATE
         SET failed_attempts = EXCLUDED.failed_attempts,
             locked_until = EXCLUDED.locked_until,
             updated_at = NOW();`,
        [user.id, nextAttempts, MAX_LOGIN_ATTEMPTS]
      );
      await client.query("COMMIT");
      return res.status(nextAttempts >= MAX_LOGIN_ATTEMPTS ? 429 : 401).json({
        message: nextAttempts >= MAX_LOGIN_ATTEMPTS
          ? "Too many sign-in attempts. Try again in 15 minutes."
          : "Delivery ID or password is incorrect.",
      });
    }

    await client.query("DELETE FROM delivery_login_attempts WHERE user_id = $1;", [user.id]);
    await client.query("UPDATE users SET last_login_at = NOW() WHERE id = $1;", [user.id]);
    await logActivity(client, {
      actorId: user.id,
      actorRole: "delivery",
      action: "delivery_staff_login",
      entityType: "user",
      entityId: user.id,
    });
    await client.query("COMMIT");
    res.json({
      token: createDeliveryToken(user.id),
      user: { id: user.id, name: user.name, delivery_id: user.username },
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Delivery sign-in error:", err);
    res.status(500).json({ message: "Could not sign in to the delivery portal." });
  } finally {
    client.release();
  }
};

exports.listDeliveries = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT oi.id AS order_item_id, oi.order_id, oi.product_name, oi.quantity,
              oi.line_total, oi.status AS item_status, o.created_at AS order_created_at,
              o.total AS order_total, o.ship_receiver_name, o.ship_phone, o.ship_address,
              o.ship_city, o.ship_state, o.ship_postal_code, o.ship_landmark,
              c.expires_at AS code_expires_at, c.failed_attempts
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN cod_delivery_confirmations c ON c.order_item_id = oi.id
       WHERE o.payment_method = 'cash_on_delivery'
         AND o.payment_status = 'pending'
         AND oi.status = 'out_for_delivery'
         AND c.driver_confirmed_at IS NULL
       ORDER BY o.created_at, oi.id;`
    );
    res.json(rows);
  } catch (err) {
    console.error("Delivery staff orders error:", err);
    res.status(500).json({ message: "Could not load delivery tasks." });
  }
};

exports.confirmHandoff = async (req, res) => {
  const itemId = Number(req.params.orderItemId);
  const code = String(req.body.code || "").trim();
  if (!Number.isInteger(itemId) || itemId <= 0 || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ message: "Enter a valid order item and six-digit customer PIN." });
  }
  if (req.body.cash_collected !== true) {
    return res.status(400).json({ message: "Confirm that you collected the full COD cash amount." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query(
      `SELECT oi.id AS order_item_id, oi.order_id, oi.status AS item_status,
              oi.product_id, oi.product_name, oi.seller_id, o.user_id AS customer_id,
              o.status AS order_status, o.payment_method, o.payment_status,
              c.code_hash, c.expires_at, c.last_issued_at, c.failed_attempts, c.driver_confirmed_at
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN cod_delivery_confirmations c ON c.order_item_id = oi.id
       WHERE oi.id = $1
       FOR UPDATE OF oi, o, c;`,
      [itemId]
    );
    if (found.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Delivery task not found." });
    }
    const item = found.rows[0];
    if (item.driver_confirmed_at) {
      await client.query("COMMIT");
      return res.json({ delivered_at: item.driver_confirmed_at, already_confirmed: true });
    }
    if (
      item.payment_method !== "cash_on_delivery" ||
      item.payment_status !== "pending" ||
      item.item_status !== "out_for_delivery" ||
      item.order_status === "cancelled"
    ) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "This item is not awaiting a COD delivery handoff." });
    }
    if (new Date(item.expires_at).getTime() <= Date.now()) {
      await client.query("ROLLBACK");
      return res.status(410).json({ message: "The customer PIN expired. Ask the customer to replace it from order tracking." });
    }
    if (Number(item.failed_attempts) >= MAX_FAILED_ATTEMPTS) {
      const reportId = await recordExhaustedPinReport(client, item, req.userId);
      await client.query("COMMIT");
      return res.status(429).json({
        message: "Too many incorrect PIN attempts. The seller and admin have been alerted; the customer must issue a new PIN.",
        failed_attempts: Number(item.failed_attempts),
        attempts_remaining: 0,
        attempts_exhausted: true,
        report_id: reportId,
      });
    }
    if (!matchesCode(itemId, code, item.code_hash)) {
      const attempt = await client.query(
        `UPDATE cod_delivery_confirmations
         SET failed_attempts = failed_attempts + 1, updated_at = NOW()
         WHERE order_item_id = $1
         RETURNING failed_attempts;`,
        [itemId]
      );
      const failedAttempts = Number(attempt.rows[0].failed_attempts);
      const exhausted = failedAttempts >= MAX_FAILED_ATTEMPTS;
      const reportId = exhausted
        ? await recordExhaustedPinReport(client, item, req.userId, failedAttempts)
        : null;
      await client.query("COMMIT");
      return res.status(exhausted ? 429 : 400).json({
        message: exhausted
          ? "Too many incorrect PIN attempts. The seller and admin have been alerted; the customer must issue a new PIN."
          : "That customer PIN does not match.",
        failed_attempts: failedAttempts,
        attempts_remaining: Math.max(0, MAX_FAILED_ATTEMPTS - failedAttempts),
        attempts_exhausted: exhausted,
        ...(reportId ? { report_id: reportId } : {}),
      });
    }
    const confirmed = await client.query(
      `UPDATE cod_delivery_confirmations
       SET driver_confirmed_at = NOW(), driver_confirmed_by = $1, updated_at = NOW()
       WHERE order_item_id = $2
       RETURNING driver_confirmed_at;`,
      [req.userId, itemId]
    );
    await client.query(
      `UPDATE order_items SET status = 'delivered', updated_at = NOW()
       WHERE id = $1;`,
      [itemId]
    );
    const note = `Delivery staff verified the customer PIN and reported COD cash collected for '${item.product_name}'.`;
    await client.query(
      `INSERT INTO order_status_history (order_id, order_item_id, status, note, changed_by)
       VALUES ($1, $2, 'delivered', $3, $4),
              ($1, $2, 'cod_driver_handoff_confirmed', $3, $4);`,
      [item.order_id, itemId, note, req.userId]
    );

    const orderStatus = await client.query(
      `SELECT BOOL_AND(status IN ('delivered', 'cancelled')) AS all_items_delivered
       FROM order_items WHERE order_id = $1;`,
      [item.order_id]
    );
    if (orderStatus.rows[0]?.all_items_delivered) {
      await client.query(
        `UPDATE orders SET status = 'delivered', updated_at = NOW()
         WHERE id = $1 AND status <> 'cancelled';`,
        [item.order_id]
      );
    }

    await createNotification(client, {
      userId: item.customer_id,
      title: `Order #${item.order_id} delivery confirmed`,
      message: "The delivery person verified your PIN and reported collecting the COD cash.",
      type: "order",
      link: `/orders/${item.order_id}`,
    });
    if (item.seller_id) {
      const seller = await client.query(
        `SELECT COALESCE(seller_user_id, user_id) AS user_id
         FROM sellers WHERE id = $1;`,
        [item.seller_id]
      );
      if (seller.rows[0]) {
        await createNotification(client, {
          userId: seller.rows[0].user_id,
          title: `Order #${item.order_id} delivered`,
          message: `Delivery staff verified the PIN and reported COD cash collected for ${item.product_name}.`,
          type: "order",
          link: "/seller/products",
        });
      }
    }
    const admins = await client.query("SELECT id FROM users WHERE role = 'admin' AND status = 'active';");
    for (const admin of admins.rows) {
      await createNotification(client, {
        userId: admin.id,
        title: `Delivery handoff recorded for Order #${item.order_id}`,
        message: `Delivery staff confirmed the PIN and reported cash collection for ${item.product_name}.`,
        type: "order",
        link: "/admin/dashboard",
      });
    }
    await logActivity(client, {
      actorId: req.userId,
      actorRole: "delivery",
      action: "delivery_staff_confirmed_cod_handoff",
      entityType: "order",
      entityId: item.order_id,
      details: { orderItemId: itemId },
    });

    const paymentCollected = await completeCodOrderIfReady(client, item.order_id);
    await client.query("COMMIT");
    res.json({
      delivered_at: confirmed.rows[0].driver_confirmed_at,
      item_status: "delivered",
      payment_status: paymentCollected ? "collected" : "pending",
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Delivery handoff confirmation error:", err);
    res.status(500).json({ message: "Could not confirm the delivery handoff." });
  } finally {
    client.release();
  }
};

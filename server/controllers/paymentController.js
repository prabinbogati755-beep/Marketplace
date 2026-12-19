const crypto = require("crypto");
const pool = require("../config/db");
const { createNotification, logActivity } = require("../utils/logger");

function isEsewaConfigured() {
  return Boolean(process.env.ESEWA_MERCHANT_CODE && process.env.ESEWA_SECRET_KEY);
}

function isKhaltiConfigured() {
  return Boolean(process.env.KHALTI_SECRET_KEY);
}

// GET /api/payments/config
exports.getConfig = (req, res) => {
  res.json({
    cash_on_delivery: true,
    esewa: isEsewaConfigured(),
    khalti: isKhaltiConfigured(),
  });
};

// POST /api/payments/esewa/initiate
exports.initiateEsewa = async (req, res) => {
  if (!isEsewaConfigured()) {
    return res.status(503).json({
      message: "eSewa is awaiting merchant credentials configuration. Please use Cash on Delivery.",
    });
  }

  const orderId = Number(req.body.order_id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ message: "Invalid order." });
  }

  try {
    const { rows } = await pool.query(
      "SELECT id, total, status, payment_status FROM orders WHERE id = $1 AND user_id = $2;",
      [orderId, req.userId]
    );
    if (rows.length === 0) return res.status(404).json({ message: "Order not found." });
    const order = rows[0];
    if (order.payment_status === "paid") {
      return res.status(409).json({ message: "Order is already paid." });
    }

    const totalAmount = Number(order.total).toFixed(2);
    const transactionUuid = `BW-${order.id}-${Date.now()}`;
    const productCode = process.env.ESEWA_MERCHANT_CODE;
    const message = `total_amount=${totalAmount},transaction_uuid=${transactionUuid},product_code=${productCode}`;
    const signature = crypto
      .createHmac("sha256", process.env.ESEWA_SECRET_KEY)
      .update(message)
      .digest("base64");

    const origin = process.env.CLIENT_ORIGIN || "http://localhost:5173";
    const formUrl =
      process.env.ESEWA_ENV === "production"
        ? "https://epay.esewa.com.np/api/epay/main/v2/form"
        : "https://rc-epay.esewa.com.np/api/epay/main/v2/form";

    res.json({
      formUrl,
      fields: {
        amount: totalAmount,
        tax_amount: "0",
        total_amount: totalAmount,
        transaction_uuid: transactionUuid,
        product_code: productCode,
        product_service_charge: "0",
        product_delivery_charge: "0",
        success_url: `${origin}/pay/${order.id}?gateway=esewa&status=success`,
        failure_url: `${origin}/pay/${order.id}?gateway=esewa&status=failure`,
        signed_field_names: "total_amount,transaction_uuid,product_code",
        signature,
      },
    });
  } catch (err) {
    console.error("eSewa initiate error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// POST /api/payments/esewa/verify
exports.verifyEsewa = async (req, res) => {
  if (!isEsewaConfigured()) {
    return res.status(503).json({
      message: "eSewa is awaiting merchant credentials configuration.",
    });
  }

  const orderId = Number(req.body.order_id);
  const encodedData = String(req.body.data || "");
  if (!Number.isInteger(orderId) || orderId <= 0 || !encodedData) {
    return res.status(400).json({ message: "Missing eSewa verification payload." });
  }

  try {
    const decoded = JSON.parse(Buffer.from(encodedData, "base64").toString("utf8"));
    const orderRes = await pool.query(
      "SELECT id, total, payment_status FROM orders WHERE id = $1 AND user_id = $2;",
      [orderId, req.userId]
    );
    if (orderRes.rows.length === 0) return res.status(404).json({ message: "Order not found." });

    const totalAmount = Number(orderRes.rows[0].total).toFixed(2);
    const statusUrl =
      process.env.ESEWA_ENV === "production"
        ? "https://epay.esewa.com.np/api/epay/transaction/status/"
        : "https://rc-epay.esewa.com.np/api/epay/transaction/status/";

    const url = `${statusUrl}?product_code=${encodeURIComponent(
      process.env.ESEWA_MERCHANT_CODE
    )}&total_amount=${encodeURIComponent(totalAmount)}&transaction_uuid=${encodeURIComponent(
      decoded.transaction_uuid
    )}`;

    const resp = await fetch(url);
    const verifyData = await resp.json();

    if (!resp.ok || verifyData.status !== "COMPLETE") {
      return res.status(400).json({ message: "eSewa payment could not be verified." });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const updated = await client.query(
        `UPDATE orders
         SET payment_method = 'esewa',
             payment_status = 'paid',
             payment_reference = $1,
             status = CASE WHEN status = 'pending' THEN 'placed' ELSE status END,
             updated_at = NOW()
         WHERE id = $2 AND user_id = $3
         RETURNING *;`,
        [decoded.transaction_code || decoded.transaction_uuid, orderId, req.userId]
      );
      await client.query(
        "UPDATE order_items SET status = 'placed', updated_at = NOW() WHERE order_id = $1 AND status = 'pending';",
        [orderId]
      );
      await client.query(
        "INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES ($1, 'placed', $2, $3);",
        [orderId, `eSewa payment verified (${decoded.transaction_code || decoded.transaction_uuid}).`, req.userId]
      );
      await createNotification(client, {
        userId: req.userId,
        title: `Payment Verified for Order #${orderId}`,
        message: "Your eSewa payment has been verified.",
        type: "payment",
        link: `/orders/${orderId}`,
      });
      await logActivity(client, {
        actorId: req.userId,
        actorRole: req.userRole,
        action: "payment_verified_esewa",
        entityType: "order",
        entityId: orderId,
      });
      await client.query("COMMIT");
      res.json(updated.rows[0]);
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error("eSewa verify error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// POST /api/payments/khalti/initiate
exports.initiateKhalti = async (req, res) => {
  if (!isKhaltiConfigured()) {
    return res.status(503).json({
      message: "Khalti is awaiting merchant credentials configuration. Please use Cash on Delivery.",
    });
  }

  const orderId = Number(req.body.order_id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ message: "Invalid order." });
  }

  try {
    const orderRes = await pool.query(
      "SELECT id, total, ship_receiver_name, ship_phone FROM orders WHERE id = $1 AND user_id = $2;",
      [orderId, req.userId]
    );
    if (orderRes.rows.length === 0) return res.status(404).json({ message: "Order not found." });
    const order = orderRes.rows[0];

    const origin = process.env.CLIENT_ORIGIN || "http://localhost:5173";
    const apiBase =
      process.env.KHALTI_ENV === "production"
        ? "https://khalti.com/api/v2"
        : "https://a.khalti.com/api/v2";

    const resp = await fetch(`${apiBase}/epayment/initiate/`, {
      method: "POST",
      headers: {
        Authorization: `Key ${process.env.KHALTI_SECRET_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        return_url: `${origin}/pay/${order.id}?gateway=khalti`,
        website_url: origin,
        amount: Math.round(Number(order.total) * 100), // paisa
        purchase_order_id: `BW-${order.id}`,
        purchase_order_name: `BuyWise Order #${order.id}`,
        customer_info: {
          name: order.ship_receiver_name,
          phone: order.ship_phone,
        },
      }),
    });

    const data = await resp.json();
    if (!resp.ok || !data.payment_url) {
      return res.status(400).json({ message: data.detail || "Unable to initiate Khalti payment." });
    }
    res.json(data);
  } catch (err) {
    console.error("Khalti initiate error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// POST /api/payments/khalti/verify
exports.verifyKhalti = async (req, res) => {
  if (!isKhaltiConfigured()) {
    return res.status(503).json({
      message: "Khalti is awaiting merchant credentials configuration.",
    });
  }

  const orderId = Number(req.body.order_id);
  const pidx = String(req.body.pidx || "").trim();
  if (!Number.isInteger(orderId) || orderId <= 0 || !pidx) {
    return res.status(400).json({ message: "Missing Khalti pidx." });
  }

  try {
    const apiBase =
      process.env.KHALTI_ENV === "production"
        ? "https://khalti.com/api/v2"
        : "https://a.khalti.com/api/v2";

    const resp = await fetch(`${apiBase}/epayment/lookup/`, {
      method: "POST",
      headers: {
        Authorization: `Key ${process.env.KHALTI_SECRET_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ pidx }),
    });
    const lookup = await resp.json();
    if (!resp.ok || lookup.status !== "Completed") {
      return res.status(400).json({ message: "Khalti payment not completed." });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const updated = await client.query(
        `UPDATE orders
         SET payment_method = 'khalti',
             payment_status = 'paid',
             payment_reference = $1,
             status = CASE WHEN status = 'pending' THEN 'placed' ELSE status END,
             updated_at = NOW()
         WHERE id = $2 AND user_id = $3
         RETURNING *;`,
        [lookup.transaction_id || pidx, orderId, req.userId]
      );
      await client.query(
        "UPDATE order_items SET status = 'placed', updated_at = NOW() WHERE order_id = $1 AND status = 'pending';",
        [orderId]
      );
      await client.query(
        "INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES ($1, 'placed', $2, $3);",
        [orderId, `Khalti payment verified (${lookup.transaction_id || pidx}).`, req.userId]
      );
      await client.query("COMMIT");
      res.json(updated.rows[0]);
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error("Khalti verify error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

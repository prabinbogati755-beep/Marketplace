const pool = require("../config/db");
const { logActivity, createNotification } = require("../utils/logger");
const {
  CODE_TTL_MS,
  MAX_RESENDS,
  RESEND_COOLDOWN_MS,
  generateCode,
  hashCode,
} = require("../utils/codVerification");

const MAX_QUANTITY = 1000;
const ALLOWED_PAYMENTS = new Set(["cash_on_delivery"]);

async function getPlatformSettings(client) {
  const { rows } = await client.query(
    "SELECT key, value FROM platform_settings WHERE key IN ('default_commission_rate', 'delivery_charge', 'free_delivery_threshold');"
  );
  const map = Object.fromEntries(rows.map((r) => [r.key, Number(r.value)]));
  return {
    defaultCommission: Number.isFinite(map.default_commission_rate) ? map.default_commission_rate : 10,
    deliveryCharge: Number.isFinite(map.delivery_charge) ? map.delivery_charge : 0,
    freeThreshold: Number.isFinite(map.free_delivery_threshold) ? map.free_delivery_threshold : 2000,
  };
}

// POST /api/orders
// Body: { address_id, payment_method?, from_cart?, items?: [{ product_id, quantity }], notes? }
exports.create = async (req, res) => {
  const addressId = Number(req.body.address_id);
  const idempotencyKey = String(
    req.get("Idempotency-Key") || req.body.idempotency_key || ""
  ).trim().slice(0, 120);
  const codReference = idempotencyKey ? `COD:${idempotencyKey}` : null;
  const paymentMethod = "cash_on_delivery";
  if (
    req.body.payment_method &&
    !ALLOWED_PAYMENTS.has(req.body.payment_method)
  ) {
    return res.status(400).json({
      message: "Only Cash on Delivery is available.",
    });
  }
  const fromCart = Boolean(req.body.from_cart) || !Array.isArray(req.body.items);
  const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
  const notes = String(req.body.notes || "").trim().slice(0, 500) || null;

  if (!Number.isInteger(addressId) || addressId <= 0) {
    return res.status(400).json({ message: "Please choose a delivery address." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    if (codReference) {
      const existing = await client.query(
        "SELECT * FROM orders WHERE user_id = $1 AND payment_reference = $2;",
        [req.userId, codReference]
      );
      if (existing.rows.length > 0) {
        const items = await client.query(
          "SELECT * FROM order_items WHERE order_id = $1 ORDER BY id;",
          [existing.rows[0].id]
        );
        await client.query("ROLLBACK");
        return res.status(200).json({ ...existing.rows[0], items: items.rows, duplicate: true });
      }
    }

    // Address ownership check
    const addr = await client.query(
      "SELECT * FROM addresses WHERE id = $1 AND user_id = $2;",
      [addressId, req.userId]
    );
    if (addr.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Address not found." });
    }
    const a = addr.rows[0];

    // Determine items either from cart_items or explicit items
    const wanted = new Map();
    if (fromCart) {
      const cartRows = await client.query(
        "SELECT product_id, quantity FROM cart_items WHERE user_id = $1 FOR UPDATE;",
        [req.userId]
      );
      if (cartRows.rows.length === 0) {
        await client.query("ROLLBACK");
        return res.status(400).json({ message: "Your cart is empty." });
      }
      for (const r of cartRows.rows) {
        wanted.set(r.product_id, r.quantity);
      }
    } else {
      if (rawItems.length === 0 || rawItems.length > 50) {
        await client.query("ROLLBACK");
        return res.status(400).json({ message: "Your order has no items." });
      }
      for (const item of rawItems) {
        const productId = Number(item.product_id);
        const quantity = Number(item.quantity);
        if (
          !Number.isInteger(productId) ||
          productId <= 0 ||
          !Number.isInteger(quantity) ||
          quantity < 1 ||
          quantity > MAX_QUANTITY
        ) {
          await client.query("ROLLBACK");
          return res.status(400).json({ message: "Invalid product or quantity." });
        }
        wanted.set(productId, (wanted.get(productId) || 0) + quantity);
      }
    }

    const settings = await getPlatformSettings(client);
    const lines = [];
    let subtotal = 0;

    for (const [productId, quantity] of wanted) {
      // Lock product row and deduct stock atomically
      const stock = await client.query(
        `UPDATE products p
         SET stock = p.stock - $1, updated_at = NOW()
         WHERE p.id = $2
           AND p.status = 'approved'
           AND p.is_active = TRUE
           AND p.stock >= $1
         RETURNING p.id, p.name, p.price, p.stock AS new_stock, p.seller_id;`,
        [quantity, productId]
      );

      if (stock.rows.length === 0) {
        await client.query("ROLLBACK");
        return res.status(409).json({
          message: "One or more products are out of stock or no longer available.",
        });
      }

      const p = stock.rows[0];
      let commRate = settings.defaultCommission;
      if (p.seller_id) {
        const sRes = await client.query("SELECT commission_rate FROM sellers WHERE id = $1;", [p.seller_id]);
        if (sRes.rows.length > 0 && sRes.rows[0].commission_rate !== null) {
          commRate = Number(sRes.rows[0].commission_rate);
        }
      }

      const unitPrice = Number(p.price);
      const lineTotal = Math.round(unitPrice * quantity * 100) / 100;
      const commissionAmount = Math.round(lineTotal * (commRate / 100) * 100) / 100;
      const sellerNet = Math.round((lineTotal - commissionAmount) * 100) / 100;

      subtotal += lineTotal;
      lines.push({
        productId: p.id,
        name: p.name,
        unitPrice,
        quantity,
        lineTotal,
        sellerId: p.seller_id,
        newStock: p.new_stock,
        commRate,
        commissionAmount,
        sellerNet,
      });
    }

    subtotal = Math.round(subtotal * 100) / 100;
    const deliveryCharge = subtotal >= settings.freeThreshold ? 0 : settings.deliveryCharge;
    const total = Math.round((subtotal + deliveryCharge) * 100) / 100;

    const initialStatus = "confirmed";
    const customer = await client.query(
      "SELECT email FROM users WHERE id = $1;",
      [req.userId]
    );

    const order = await client.query(
      `INSERT INTO orders
         (user_id, status, payment_method, payment_status, subtotal, delivery_charge, total,
          ship_label, ship_receiver_name, ship_phone, ship_address, ship_landmark,
          ship_latitude, ship_longitude, notes, payment_reference, ship_city, ship_state,
          ship_postal_code, ship_email)
       VALUES ($1,$2,$3,'pending',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
       RETURNING *;`,
      [
        req.userId,
        initialStatus,
        paymentMethod,
        subtotal,
        deliveryCharge,
        total,
        a.label,
        a.receiver_name,
        a.phone,
        a.address,
        a.landmark,
        a.latitude,
        a.longitude,
        notes,
        codReference,
        a.city,
        a.state,
        a.postal_code,
        customer.rows[0]?.email || null,
      ]
    );

    const orderId = order.rows[0].id;

    const codDeliveryCodes = [];
    for (const l of lines) {
      const insertedItem = await client.query(
        `INSERT INTO order_items
           (order_id, product_id, seller_id, product_name, unit_price, quantity, line_total,
            status, commission_rate, commission_amount, seller_net)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING id;`,
        [
          orderId,
          l.productId,
          l.sellerId,
          l.name,
          l.unitPrice,
          l.quantity,
          l.lineTotal,
          initialStatus,
          l.commRate,
          l.commissionAmount,
          l.sellerNet,
        ]
      );
      const orderItemId = insertedItem.rows[0].id;
      l.orderItemId = orderItemId;
      const code = generateCode();
      const expiresAt = new Date(Date.now() + CODE_TTL_MS);
      await client.query(
        `INSERT INTO cod_delivery_confirmations (order_item_id, code_hash, expires_at)
         VALUES ($1, $2, $3);`,
        [orderItemId, hashCode(orderItemId, code), expiresAt]
      );
      codDeliveryCodes.push({
        order_item_id: orderItemId,
        product_name: l.name,
        code,
        expires_at: expiresAt.toISOString(),
      });

      await client.query(
        `INSERT INTO inventory_movements
           (product_id, seller_id, change_amount, previous_stock, new_stock, reason, reference_id, created_by)
         VALUES ($1,$2,$3,$4,$5,'order_placed',$6,$7);`,
        [
          l.productId,
          l.sellerId,
          -l.quantity,
          l.newStock + l.quantity,
          l.newStock,
          orderId,
          req.userId,
        ]
      );
    }

    await client.query(
      `INSERT INTO order_status_history (order_id, status, note, changed_by)
       VALUES ($1, 'placed', 'Order placed with Cash on Delivery.', $2),
              ($1, 'confirmed', 'Automatically confirmed because all ordered products are approved and available.', $2);`,
      [orderId, req.userId]
    );

    if (fromCart) {
      await client.query("DELETE FROM cart_items WHERE user_id = $1;", [req.userId]);
    }

    await createNotification(client, {
      userId: req.userId,
      title: `Order #${orderId} confirmed`,
      message: `Your order of NPR ${total.toLocaleString()} was placed and automatically confirmed. Payment is due on delivery.`,
      type: "order",
      link: `/orders/${orderId}`,
    });

    const sellerUsers = await client.query(
      `SELECT DISTINCT COALESCE(s.seller_user_id, s.user_id) AS user_id
       FROM order_items oi
       JOIN sellers s ON s.id = oi.seller_id
       WHERE oi.order_id = $1;`,
      [orderId]
    );
    for (const seller of sellerUsers.rows) {
      await createNotification(client, {
        userId: seller.user_id,
        title: `New confirmed COD order #${orderId}`,
        message: "A new approved-product order is confirmed and ready for you to prepare. Payment is due on delivery.",
        type: "order",
        link: "/seller/products",
      });
    }
    const admins = await client.query("SELECT id FROM users WHERE role = 'admin';");
    for (const admin of admins.rows) {
      await createNotification(client, {
        userId: admin.id,
        title: `New confirmed COD order #${orderId}`,
        message: `Order #${orderId} was automatically confirmed. Review order items and handoff confirmations in the admin receipt ledger.`,
        type: "order",
        link: "/admin/dashboard",
      });
    }

    await logActivity(client, {
      actorId: req.userId,
      actorRole: req.userRole,
      action: "order_created",
      entityType: "order",
      entityId: orderId,
      details: { total, paymentMethod, itemCount: lines.length },
    });

    await client.query("COMMIT");
    res.status(201).json({ ...order.rows[0], items: lines, cod_delivery_codes: codDeliveryCodes });
  } catch (err) {
    await client.query("ROLLBACK");
    if (err.code === "23505" && codReference) {
      try {
        const existing = await pool.query(
          "SELECT * FROM orders WHERE user_id = $1 AND payment_reference = $2;",
          [req.userId, codReference]
        );
        if (existing.rows.length > 0) {
          const items = await pool.query(
            "SELECT * FROM order_items WHERE order_id = $1 ORDER BY id;",
            [existing.rows[0].id]
          );
          return res.status(200).json({ ...existing.rows[0], items: items.rows, duplicate: true });
        }
      } catch (lookupError) {
        console.error("Duplicate order lookup error:", lookupError);
      }
    }
    console.error("Create order error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

// GET /api/orders
exports.list = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT o.*,
              COALESCE(
                json_agg(
                  json_build_object(
                    'id', i.id,
                    'product_id', i.product_id,
                    'product_name', i.product_name,
                    'unit_price', i.unit_price,
                    'quantity', i.quantity,
                    'line_total', i.line_total,
                    'status', i.status,
                    'seller_id', i.seller_id,
                    'seller_name', COALESCE(s.store_name, 'BuyWise Direct'),
                    'cod_code_expires_at', c.expires_at,
                    'cod_code_issued_at', c.last_issued_at,
                    'cod_driver_confirmed_at', c.driver_confirmed_at,
                    'cod_failed_attempts', c.failed_attempts,
                    'image', (
                      SELECT image_url FROM product_images pi
                      WHERE pi.product_id = i.product_id
                      ORDER BY pi.display_order LIMIT 1
                    )
                  )
                ) FILTER (WHERE i.id IS NOT NULL),
                '[]'
              ) AS items
       FROM orders o
       LEFT JOIN order_items i ON i.order_id = o.id
       LEFT JOIN sellers s ON s.id = i.seller_id
       LEFT JOIN cod_delivery_confirmations c ON c.order_item_id = i.id
       WHERE o.user_id = $1
       GROUP BY o.id
       ORDER BY o.created_at DESC;`,
      [req.userId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error("List orders error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/orders/:id
exports.detail = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid order." });
  }

  try {
    const orderRes = await pool.query(
      "SELECT * FROM orders WHERE id = $1 AND user_id = $2;",
      [id, req.userId]
    );
    if (orderRes.rows.length === 0) {
      return res.status(404).json({ message: "Order not found." });
    }

    const [itemsRes, historyRes, returnsRes, reportsRes] = await Promise.all([
      pool.query(
        `SELECT i.*, COALESCE(s.store_name, 'BuyWise Direct') AS seller_name,
                c.expires_at AS cod_code_expires_at,
                c.last_issued_at AS cod_code_issued_at,
                c.driver_confirmed_at AS cod_driver_confirmed_at,
                c.failed_attempts AS cod_failed_attempts,
                (SELECT image_url FROM product_images pi WHERE pi.product_id = i.product_id ORDER BY pi.display_order LIMIT 1) AS image
         FROM order_items i
         LEFT JOIN sellers s ON s.id = i.seller_id
         LEFT JOIN cod_delivery_confirmations c ON c.order_item_id = i.id
         WHERE i.order_id = $1
         ORDER BY i.id;`,
        [id]
      ),
      pool.query(
        `SELECT id, order_item_id, status, note, created_at
         FROM order_status_history
         WHERE order_id = $1
         ORDER BY created_at ASC, id ASC;`,
        [id]
      ),
      pool.query(
        "SELECT * FROM returns_refunds WHERE order_id = $1 ORDER BY created_at DESC;",
        [id]
      ),
      pool.query(
        `SELECT id, reason, description, status, resolution_note, created_at, updated_at
         FROM reports
         WHERE reporter_id = $1 AND target_type = 'order' AND target_id = $2
         ORDER BY created_at DESC;`,
        [req.userId, id]
      ),
    ]);

    res.json({
      ...orderRes.rows[0],
      items: itemsRes.rows,
      history: historyRes.rows,
      returns: returnsRes.rows,
      issue_reports: reportsRes.rows,
    });
  } catch (err) {
    console.error("Order detail error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// POST /api/orders/:id/items/:itemId/cod-code
exports.issueCodDeliveryCode = async (req, res) => {
  const orderId = Number(req.params.id);
  const itemId = Number(req.params.itemId);
  if (!Number.isInteger(orderId) || orderId <= 0 || !Number.isInteger(itemId) || itemId <= 0) {
    return res.status(400).json({ message: "Invalid order item." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query(
      `SELECT o.id AS order_id, o.payment_method, o.payment_status,
              i.id AS item_id, i.product_name, i.status AS item_status,
              c.expires_at, c.last_issued_at, c.resend_count,
              c.driver_confirmed_at
       FROM orders o
       JOIN order_items i ON i.order_id = o.id
       LEFT JOIN cod_delivery_confirmations c ON c.order_item_id = i.id
       WHERE o.id = $1 AND o.user_id = $2 AND i.id = $3
       FOR UPDATE OF o, i;`,
      [orderId, req.userId, itemId]
    );
    if (found.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Order item not found." });
    }

    const item = found.rows[0];
    if (item.payment_method !== "cash_on_delivery" || item.payment_status !== "pending" || item.item_status === "cancelled") {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "A COD handoff code is not available for this item." });
    }
    if (item.driver_confirmed_at) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "The delivery handoff has already been confirmed." });
    }
    if (item.resend_count !== null) {
      const lastIssuedAt = new Date(item.last_issued_at).getTime();
      if (Date.now() - lastIssuedAt < RESEND_COOLDOWN_MS) {
        await client.query("ROLLBACK");
        return res.status(429).json({ message: "Please wait a minute before requesting another code." });
      }
      if (Number(item.resend_count) >= MAX_RESENDS) {
        await client.query("ROLLBACK");
        return res.status(429).json({ message: "The code resend limit has been reached. Contact BuyWise support." });
      }
    }

    const code = generateCode();
    const codeHash = hashCode(itemId, code);
    const issued = item.resend_count === null
      ? await client.query(
        `INSERT INTO cod_delivery_confirmations (order_item_id, code_hash, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '72 hours')
         RETURNING expires_at;`,
        [itemId, codeHash]
      )
      : await client.query(
        `UPDATE cod_delivery_confirmations
         SET code_hash = $1, expires_at = NOW() + INTERVAL '72 hours',
             failed_attempts = 0, resend_count = resend_count + 1,
             last_issued_at = NOW(), updated_at = NOW()
         WHERE order_item_id = $2
         RETURNING expires_at;`,
        [codeHash, itemId]
      );
    await client.query(
      `INSERT INTO order_status_history (order_id, order_item_id, status, note, changed_by)
       VALUES ($1, $2, 'cod_pin_issued', 'A new customer-only COD handoff PIN was issued. Previous PINs are invalid.', $3);`,
      [orderId, itemId, req.userId]
    );
    await logActivity(client, {
      actorId: req.userId,
      actorRole: req.userRole,
      action: "cod_handoff_pin_issued",
      entityType: "order",
      entityId: orderId,
      details: { orderItemId: itemId },
    });
    await client.query("COMMIT");
    res.json({
      order_item_id: itemId,
      product_name: item.product_name,
      code,
      expires_at: issued.rows[0].expires_at,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Issue COD handoff PIN error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

// PATCH /api/orders/:id/checkout (pending/placed -> confirmed for COD)
exports.checkout = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid order." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query(
      "SELECT * FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE;",
      [id, req.userId]
    );
    if (existing.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Order not found." });
    }
    if (existing.rows[0].status === "confirmed") {
      await client.query("COMMIT");
      return res.json(existing.rows[0]);
    }
    if (!["pending", "placed"].includes(existing.rows[0].status)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "This order can't be checked out anymore." });
    }
    const result = await client.query(
      `UPDATE orders
       SET status = 'confirmed', payment_method = 'cash_on_delivery', updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND status IN ('pending', 'placed')
       RETURNING *;`,
      [id, req.userId]
    );

    if (result.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "This order can't be checked out anymore." });
    }

    await client.query(
      "UPDATE order_items SET status = 'confirmed', updated_at = NOW() WHERE order_id = $1;",
      [id]
    );
    await client.query(
      "INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES ($1, 'confirmed', 'Cash on Delivery order automatically confirmed for fulfilment.', $2);",
      [id, req.userId]
    );

    await client.query("COMMIT");
    res.json(result.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Checkout error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

// PATCH /api/orders/:id/cancel
exports.cancel = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid order." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const found = await client.query(
      "SELECT status, total FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE;",
      [id, req.userId]
    );
    if (found.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Order not found." });
    }
    const items = await client.query(
      "SELECT product_id, seller_id, quantity, status FROM order_items WHERE order_id = $1;",
      [id]
    );
    const cancellableOrderStatuses = new Set([
      "pending",
      "placed",
      "confirmed",
      "processing",
      "packed",
    ]);
    const hasShippedItems = items.rows.some((item) =>
      ["shipped", "out_for_delivery", "delivered"].includes(item.status)
    );
    if (
      !cancellableOrderStatuses.has(found.rows[0].status) ||
      hasShippedItems ||
      items.rows.length === 0
    ) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "This order can't be cancelled anymore because fulfilment has progressed." });
    }

    for (const item of items.rows) {
      if (!item.product_id) continue;
      const upd = await client.query(
        "UPDATE products SET stock = stock + $1, updated_at = NOW() WHERE id = $2 RETURNING stock;",
        [item.quantity, item.product_id]
      );
      if (upd.rows.length > 0) {
        await client.query(
          `INSERT INTO inventory_movements
             (product_id, seller_id, change_amount, previous_stock, new_stock, reason, reference_id, created_by)
           VALUES ($1,$2,$3,$4,$5,'order_cancelled',$6,$7);`,
          [
            item.product_id,
            item.seller_id,
            item.quantity,
            upd.rows[0].stock - item.quantity,
            upd.rows[0].stock,
            id,
            req.userId,
          ]
        );
      }
    }

    await client.query(
      "UPDATE order_items SET status = 'cancelled', updated_at = NOW() WHERE order_id = $1;",
      [id]
    );

    const result = await client.query(
      "UPDATE orders SET status = 'cancelled', cancelled_at = NOW(), updated_at = NOW() WHERE id = $1 RETURNING *;",
      [id]
    );

    await client.query(
      "INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES ($1, 'cancelled', 'Cancelled by customer.', $2);",
      [id, req.userId]
    );

    await createNotification(client, {
      userId: req.userId,
      title: `Order #${id} Cancelled`,
      message: "Your order has been cancelled and stock has been restored.",
      type: "order",
      link: `/orders/${id}`,
    });

    const sellerUsers = await client.query(
      `SELECT DISTINCT s.user_id
       FROM order_items oi
       JOIN sellers s ON s.id = oi.seller_id
       WHERE oi.order_id = $1;`,
      [id]
    );
    for (const seller of sellerUsers.rows) {
      await createNotification(client, {
        userId: seller.user_id,
        title: `Order #${id} cancelled`,
        message: "The customer cancelled this order. Inventory has been restored.",
        type: "order",
        link: "/seller/products",
      });
    }
    const admins = await client.query(
      "SELECT id FROM users WHERE role = 'admin' AND status = 'active';"
    );
    for (const admin of admins.rows) {
      await createNotification(client, {
        userId: admin.id,
        title: `Order #${id} cancelled`,
        message: `A customer cancelled a COD order worth NPR ${Number(found.rows[0].total).toLocaleString()}.`,
        type: "order",
        link: "/admin/dashboard",
      });
    }
    await logActivity(client, {
      actorId: req.userId,
      actorRole: req.userRole,
      action: "order_cancelled",
      entityType: "order",
      entityId: id,
      details: { total: Number(found.rows[0].total) },
    });

    await client.query("COMMIT");
    res.json(result.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Cancel error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

// POST /api/orders/:id/cancellation-request
exports.requestCancellation = async (req, res) => {
  const id = Number(req.params.id);
  const reason = String(req.body.reason || "").trim();
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid order." });
  }
  if (reason.length > 500) {
    return res.status(400).json({ message: "Cancellation reasons must be 500 characters or fewer." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const orderResult = await client.query(
      "SELECT * FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE;",
      [id, req.userId]
    );
    if (orderResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Order not found." });
    }

    const order = orderResult.rows[0];
    const items = await client.query(
      "SELECT id, product_name, seller_id, status FROM order_items WHERE order_id = $1 FOR UPDATE;",
      [id]
    );
    if (
      items.rows.length === 0 ||
      !items.rows.some((item) => ["shipped", "out_for_delivery"].includes(item.status)) ||
      items.rows.some((item) => item.status === "delivered") ||
      ["cancelled", "delivered", "return_requested", "returned", "refunded"].includes(order.status) ||
      order.payment_status !== "pending"
    ) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        message: "A cancellation request is only available after shipping and before delivery or COD collection.",
      });
    }

    const existing = await client.query(
      `SELECT id
       FROM reports
       WHERE target_type = 'order'
         AND target_id = $1
         AND reporter_id = $2
         AND reason = 'Order cancellation request'
         AND status IN ('open', 'investigating')
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE;`,
      [id, req.userId]
    );
    if (existing.rows.length > 0) {
      await client.query("COMMIT");
      return res.json({ status: "already_requested", request_id: existing.rows[0].id });
    }

    const sellerIds = [...new Set(items.rows.map((item) => item.seller_id).filter(Boolean))];
    const primarySellerId = sellerIds[0] || null;
    const description = reason || "Customer requested cancellation after the order was handed to delivery.";
    const request = await client.query(
      `INSERT INTO reports (
         reporter_id, target_type, target_id, reason, description, seller_id, title
       )
       VALUES ($1, 'order', $2, 'Order cancellation request', $3, $4, $5)
       RETURNING id;`,
      [req.userId, id, description, primarySellerId, `Cancellation request for order #${id}`]
    );
    const requestId = request.rows[0].id;

    for (const sellerId of sellerIds) {
      await client.query(
        `INSERT INTO report_seller_recipients (report_id, seller_id)
         VALUES ($1, $2)
         ON CONFLICT (report_id, seller_id) DO NOTHING;`,
        [requestId, sellerId]
      );
    }

    await client.query(
      `INSERT INTO order_status_history (order_id, status, note, changed_by)
       VALUES ($1, 'cancellation_requested', $2, $3);`,
      [id, `Customer requested cancellation. ${description}`, req.userId]
    );
    await createNotification(client, {
      userId: req.userId,
      title: `Cancellation request received for order #${id}`,
      message: "The seller and BuyWise admin have been notified. Your order remains active until the request is reviewed.",
      type: "order",
      link: `/orders/${id}`,
    });

    const sellerUsers = await client.query(
      `SELECT DISTINCT COALESCE(s.seller_user_id, s.user_id) AS user_id
       FROM sellers s
       WHERE s.id = ANY($1::integer[]);`,
      [sellerIds]
    );
    for (const seller of sellerUsers.rows) {
      await createNotification(client, {
        userId: seller.user_id,
        title: `Cancellation requested for order #${id}`,
        message: `The customer requested cancellation after shipping. Review the order report and coordinate parcel recovery.`,
        type: "order",
        link: "/seller/products",
      });
    }
    const admins = await client.query(
      "SELECT id FROM users WHERE role = 'admin' AND status = 'active';"
    );
    for (const admin of admins.rows) {
      await createNotification(client, {
        userId: admin.id,
        title: `Cancellation requested for order #${id}`,
        message: `A customer requested cancellation after shipping. Review the cancellation request in Reports and coordinate parcel recovery.`,
        type: "order",
        link: "/admin",
      });
    }

    await logActivity(client, {
      actorId: req.userId,
      actorRole: req.userRole,
      action: "order_cancellation_requested",
      entityType: "order",
      entityId: id,
      details: { requestId },
    });
    await client.query("COMMIT");
    res.status(201).json({ status: "requested", request_id: requestId });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Order cancellation request error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

// POST /api/orders/:id/return
exports.requestReturn = async (req, res) => {
  const id = Number(req.params.id);
  const reason = String(req.body.reason || "").trim();
  const type = req.body.type === "refund" ? "refund" : "return";

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid order." });
  }
  if (reason.length < 5) {
    return res.status(400).json({ message: "Please describe the reason (at least 5 characters)." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const orderRes = await client.query(
      "SELECT id, status, total FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE;",
      [id, req.userId]
    );
    if (orderRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Order not found." });
    }
    if (orderRes.rows[0].status !== "delivered") {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "Returns can only be requested for delivered orders." });
    }

    const existing = await client.query(
      "SELECT id FROM returns_refunds WHERE order_id = $1 AND status IN ('requested', 'approved');",
      [id]
    );
    if (existing.rows.length > 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "A return/refund request is already active for this order." });
    }

    const created = await client.query(
      `INSERT INTO returns_refunds (order_id, user_id, type, reason, refund_amount)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *;`,
      [id, req.userId, type, reason, orderRes.rows[0].total]
    );

    await client.query(
      "UPDATE orders SET status = 'return_requested', updated_at = NOW() WHERE id = $1;",
      [id]
    );
    await client.query(
      "INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES ($1, 'return_requested', $2, $3);",
      [id, `${type} requested: ${reason}`, req.userId]
    );

    await client.query("COMMIT");
    res.status(201).json(created.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Request return error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

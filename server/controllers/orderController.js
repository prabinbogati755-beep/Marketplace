const pool = require("../config/db");
const { logActivity, createNotification } = require("../utils/logger");

const MAX_QUANTITY = 1000;
const ALLOWED_PAYMENTS = new Set(["cash_on_delivery"]);

async function getPlatformSettings(client) {
  const { rows } = await client.query(
    "SELECT key, value FROM platform_settings WHERE key IN ('default_commission_rate', 'delivery_charge', 'free_delivery_threshold');"
  );
  const map = Object.fromEntries(rows.map((r) => [r.key, Number(r.value)]));
  return {
    defaultCommission: Number.isFinite(map.default_commission_rate) ? map.default_commission_rate : 10,
    deliveryCharge: Number.isFinite(map.delivery_charge) ? map.delivery_charge : 100,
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

    // COD starts as 'placed' immediately; online payments await verification as 'pending'
    const initialStatus = paymentMethod === "cash_on_delivery" ? "placed" : "pending";

    const order = await client.query(
      `INSERT INTO orders
         (user_id, status, payment_method, payment_status, subtotal, delivery_charge, total,
          ship_label, ship_receiver_name, ship_phone, ship_address, ship_landmark,
          ship_latitude, ship_longitude, notes, payment_reference)
       VALUES ($1,$2,$3,'pending',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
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
      ]
    );

    const orderId = order.rows[0].id;

    for (const l of lines) {
      await client.query(
        `INSERT INTO order_items
           (order_id, product_id, seller_id, product_name, unit_price, quantity, line_total,
            status, commission_rate, commission_amount, seller_net)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11);`,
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
       VALUES ($1, $2, $3, $4);`,
      [
        orderId,
        initialStatus,
        paymentMethod === "cash_on_delivery"
          ? "Order placed with Cash on Delivery."
          : `Order created; awaiting ${paymentMethod} payment.`,
        req.userId,
      ]
    );

    if (fromCart) {
      await client.query("DELETE FROM cart_items WHERE user_id = $1;", [req.userId]);
    }

    await createNotification(client, {
      userId: req.userId,
      title: `Order #${orderId} Placed`,
      message: `Your order of NPR ${total.toLocaleString()} has been placed (${paymentMethod.replace(/_/g, " ")}).`,
      type: "order",
      link: `/orders/${orderId}`,
    });

    await logActivity(client, {
      actorId: req.userId,
      actorRole: req.userRole,
      action: "order_created",
      entityType: "order",
      entityId: orderId,
      details: { total, paymentMethod, itemCount: lines.length },
    });

    await client.query("COMMIT");
    res.status(201).json({ ...order.rows[0], items: lines });
  } catch (err) {
    await client.query("ROLLBACK");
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

    const [itemsRes, historyRes, returnsRes] = await Promise.all([
      pool.query(
        `SELECT i.*, COALESCE(s.store_name, 'BuyWise Direct') AS seller_name,
                (SELECT image_url FROM product_images pi WHERE pi.product_id = i.product_id ORDER BY pi.display_order LIMIT 1) AS image
         FROM order_items i
         LEFT JOIN sellers s ON s.id = i.seller_id
         WHERE i.order_id = $1
         ORDER BY i.id;`,
        [id]
      ),
      pool.query(
        `SELECT id, status, note, created_at
         FROM order_status_history
         WHERE order_id = $1
         ORDER BY created_at ASC, id ASC;`,
        [id]
      ),
      pool.query(
        "SELECT * FROM returns_refunds WHERE order_id = $1 ORDER BY created_at DESC;",
        [id]
      ),
    ]);

    res.json({
      ...orderRes.rows[0],
      items: itemsRes.rows,
      history: historyRes.rows,
      returns: returnsRes.rows,
    });
  } catch (err) {
    console.error("Order detail error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// PATCH /api/orders/:id/checkout (pending -> placed/confirmed for COD)
exports.checkout = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid order." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `UPDATE orders
       SET status = 'placed', payment_method = 'cash_on_delivery', updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND status IN ('pending', 'placed')
       RETURNING *;`,
      [id, req.userId]
    );

    if (result.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "This order can't be checked out anymore." });
    }

    await client.query(
      "UPDATE order_items SET status = 'placed', updated_at = NOW() WHERE order_id = $1;",
      [id]
    );
    await client.query(
      "INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES ($1, 'placed', 'Confirmed Cash on Delivery.', $2);",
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
      "SELECT status FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE;",
      [id, req.userId]
    );
    if (found.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Order not found." });
    }
    if (!["pending", "placed", "confirmed"].includes(found.rows[0].status)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "This order can't be cancelled anymore." });
    }

    const items = await client.query(
      "SELECT product_id, seller_id, quantity FROM order_items WHERE order_id = $1;",
      [id]
    );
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

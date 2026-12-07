const pool = require("../config/db");

const MAX_QUANTITY = 1000;

// POST /api/orders
// Body: { address_id, items: [{ product_id, quantity }] }
exports.create = async (req, res) => {
  const addressId = Number(req.body.address_id);
  const rawItems = Array.isArray(req.body.items) ? req.body.items : [];

  if (!Number.isInteger(addressId) || addressId <= 0) {
    return res.status(400).json({ message: "Please choose a delivery address." });
  }
  if (rawItems.length === 0 || rawItems.length > 50) {
    return res.status(400).json({ message: "Your order has no items." });
  }

  // Merge duplicate products and validate every line
  const wanted = new Map();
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
      return res.status(400).json({ message: "Invalid product or quantity." });
    }
    wanted.set(productId, (wanted.get(productId) || 0) + quantity);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // The address must belong to this customer
    const addr = await client.query(
      "SELECT * FROM addresses WHERE id = $1 AND user_id = $2;",
      [addressId, req.userId]
    );
    if (addr.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Address not found." });
    }
    const a = addr.rows[0];

    // Build the order lines from the database, not from the browser
    const lines = [];
    let total = 0;

    for (const [productId, quantity] of wanted) {
      // Take stock first; this fails if there isn't enough
      const stock = await client.query(
        `UPDATE products SET stock = stock - $1
         WHERE id = $2 AND stock >= $1
         RETURNING id, name, price;`,
        [quantity, productId]
      );

      if (stock.rows.length === 0) {
        await client.query("ROLLBACK");
        return res.status(409).json({
          message: "A product is out of stock or no longer available.",
        });
      }

      const p = stock.rows[0];
      const unitPrice = Number(p.price);
      const lineTotal = Math.round(unitPrice * quantity * 100) / 100;
      total += lineTotal;
      lines.push({ productId: p.id, name: p.name, unitPrice, quantity, lineTotal });
    }

    total = Math.round(total * 100) / 100;

    const order = await client.query(
      `INSERT INTO orders
         (user_id, total, ship_label, ship_receiver_name, ship_phone,
          ship_address, ship_landmark, ship_latitude, ship_longitude)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING *;`,
      [
        req.userId,
        total,
        a.label,
        a.receiver_name,
        a.phone,
        a.address,
        a.landmark,
        a.latitude,
        a.longitude,
      ]
    );

    for (const l of lines) {
      await client.query(
        `INSERT INTO order_items
           (order_id, product_id, product_name, unit_price, quantity, line_total)
         VALUES ($1,$2,$3,$4,$5,$6);`,
        [order.rows[0].id, l.productId, l.name, l.unitPrice, l.quantity, l.lineTotal]
      );
    }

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

// GET /api/orders  (the logged-in customer's orders)
exports.list = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT o.*,
              COALESCE(
                json_agg(
                  json_build_object(
                    'product_id', i.product_id,
                    'product_name', i.product_name,
                    'unit_price', i.unit_price,
                    'quantity', i.quantity,
                    'line_total', i.line_total
                  )
                ) FILTER (WHERE i.id IS NOT NULL),
                '[]'
              ) AS items
       FROM orders o
       LEFT JOIN order_items i ON i.order_id = o.id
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

// PATCH /api/orders/:id/checkout  (pending -> confirmed)
exports.checkout = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid order." });
  }

  try {
    const result = await pool.query(
      `UPDATE orders
       SET status = 'confirmed'
       WHERE id = $1 AND user_id = $2 AND status = 'pending'
       RETURNING *;`,
      [id, req.userId]
    );

    if (result.rows.length === 0) {
      return res
        .status(409)
        .json({ message: "This order can't be checked out anymore." });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error("Checkout error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// PATCH /api/orders/:id/cancel  (pending or confirmed -> cancelled, stock returns)
exports.cancel = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid order." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Lock the row so it can't be cancelled twice at the same time
    const found = await client.query(
      "SELECT status FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE;",
      [id, req.userId]
    );
    if (found.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Order not found." });
    }
    if (!["pending", "confirmed"].includes(found.rows[0].status)) {
      await client.query("ROLLBACK");
      return res
        .status(409)
        .json({ message: "This order can't be cancelled." });
    }

    // Put the stock back
    await client.query(
      `UPDATE products p
       SET stock = p.stock + i.quantity
       FROM order_items i
       WHERE i.order_id = $1 AND i.product_id = p.id;`,
      [id]
    );

    const result = await client.query(
      "UPDATE orders SET status = 'cancelled' WHERE id = $1 RETURNING *;",
      [id]
    );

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
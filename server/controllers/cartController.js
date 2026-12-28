const pool = require("../config/db");
const { logActivity } = require("../utils/logger");

async function getSettings() {
  const { rows } = await pool.query(
    "SELECT key, value FROM platform_settings WHERE key IN ('delivery_charge', 'free_delivery_threshold');"
  );
  const map = Object.fromEntries(rows.map((r) => [r.key, Number(r.value)]));
  return {
    deliveryCharge: Number.isFinite(map.delivery_charge) ? map.delivery_charge : 0,
    freeThreshold: Number.isFinite(map.free_delivery_threshold) ? map.free_delivery_threshold : 2000,
  };
}

async function buildCartResponse(userId) {
  const { rows } = await pool.query(
    `SELECT ci.id, ci.product_id, ci.quantity,
            p.name, p.brand, p.price, p.stock, p.status, p.is_active, p.image_folder,
            p.seller_id, s.store_name AS seller_name,
            c.name AS category,
            (
              SELECT image_url FROM product_images
              WHERE product_id = p.id
              ORDER BY display_order LIMIT 1
            ) AS image
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN sellers s ON s.id = p.seller_id
     WHERE ci.user_id = $1
     ORDER BY ci.created_at DESC;`,
    [userId]
  );

  let subtotal = 0;
  let totalItems = 0;
  let availabilityOk = true;

  const items = rows.map((r) => {
    const unitPrice = Number(r.price);
    const available = r.status === "approved" && r.is_active && r.stock >= r.quantity && r.stock > 0;
    if (!available) availabilityOk = false;
    const lineTotal = Math.round(unitPrice * r.quantity * 100) / 100;
    subtotal += lineTotal;
    totalItems += r.quantity;
    return {
      id: r.id,
      product_id: r.product_id,
      name: r.name,
      brand: r.brand,
      price: unitPrice,
      stock: r.stock,
      quantity: r.quantity,
      line_total: lineTotal,
      available,
      image: r.image,
      image_folder: r.image_folder,
      category: r.category,
      seller_id: r.seller_id,
      seller_name: r.seller_name || "BuyWise Direct",
    };
  });

  subtotal = Math.round(subtotal * 100) / 100;
  const { deliveryCharge, freeThreshold } = await getSettings();
  const appliedDelivery = items.length === 0 ? 0 : subtotal >= freeThreshold ? 0 : deliveryCharge;
  const total = Math.round((subtotal + appliedDelivery) * 100) / 100;

  return {
    items,
    total_items: totalItems,
    subtotal,
    delivery_charge: appliedDelivery,
    free_delivery_threshold: freeThreshold,
    total,
    availability_ok: availabilityOk,
  };
}

// GET /api/cart
exports.getCart = async (req, res) => {
  try {
    res.json(await buildCartResponse(req.userId));
  } catch (err) {
    console.error("Get cart error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// POST /api/cart
exports.addItem = async (req, res) => {
  const productId = Number(req.body.product_id);
  const quantity = req.body.quantity !== undefined ? Number(req.body.quantity) : 1;

  if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
    return res.status(400).json({ message: "Invalid product or quantity." });
  }

  try {
    const prod = await pool.query(
      "SELECT id, stock, status, is_active FROM products WHERE id = $1;",
      [productId]
    );
    if (prod.rows.length === 0 || prod.rows[0].status !== "approved" || !prod.rows[0].is_active) {
      return res.status(404).json({ message: "Product not found or unavailable." });
    }
    const stock = prod.rows[0].stock;

    const existing = await pool.query(
      "SELECT quantity FROM cart_items WHERE user_id = $1 AND product_id = $2;",
      [req.userId, productId]
    );
    const nextQty = (existing.rows[0]?.quantity || 0) + quantity;
    if (nextQty > stock) {
      return res.status(409).json({
        message: stock <= 0 ? "This product is out of stock." : `Only ${stock} unit(s) available in stock.`,
      });
    }

    await pool.query(
      `INSERT INTO cart_items (user_id, product_id, quantity)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, product_id)
       DO UPDATE SET quantity = cart_items.quantity + EXCLUDED.quantity, updated_at = NOW();`,
      [req.userId, productId, quantity]
    );
    await logActivity(pool, {
      actorId: req.userId,
      actorRole: req.userRole || "customer",
      action: "cart_item_added",
      entityType: "product",
      entityId: productId,
      details: { quantity },
    });

    res.status(201).json(await buildCartResponse(req.userId));
  } catch (err) {
    console.error("Add cart item error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// PATCH /api/cart/:productId
exports.updateItem = async (req, res) => {
  const productId = Number(req.params.productId);
  const quantity = Number(req.body.quantity);

  if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(quantity) || quantity < 0 || quantity > 100) {
    return res.status(400).json({ message: "Invalid quantity." });
  }

  try {
    if (quantity === 0) {
      const deleted = await pool.query(
        "DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2;",
        [req.userId, productId]
      );
      if (deleted.rowCount > 0) {
        await logActivity(pool, {
          actorId: req.userId,
          actorRole: req.userRole || "customer",
          action: "cart_item_removed",
          entityType: "product",
          entityId: productId,
        });
      }
      return res.json(await buildCartResponse(req.userId));
    }

    const prod = await pool.query(
      "SELECT stock, status, is_active FROM products WHERE id = $1;",
      [productId]
    );
    if (prod.rows.length === 0 || prod.rows[0].status !== "approved" || !prod.rows[0].is_active) {
      return res.status(404).json({ message: "Product not available." });
    }
    if (quantity > prod.rows[0].stock) {
      return res.status(409).json({
        message: `Only ${prod.rows[0].stock} unit(s) available in stock.`,
      });
    }

    const upd = await pool.query(
      `UPDATE cart_items SET quantity = $1, updated_at = NOW()
       WHERE user_id = $2 AND product_id = $3
       RETURNING id;`,
      [quantity, req.userId, productId]
    );
    if (upd.rows.length === 0) {
      return res.status(404).json({ message: "Item not in cart." });
    }

    await logActivity(pool, {
      actorId: req.userId,
      actorRole: req.userRole || "customer",
      action: "cart_quantity_updated",
      entityType: "product",
      entityId: productId,
      details: { quantity },
    });
    res.json(await buildCartResponse(req.userId));
  } catch (err) {
    console.error("Update cart item error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// DELETE /api/cart/:productId
exports.removeItem = async (req, res) => {
  const productId = Number(req.params.productId);
  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ message: "Invalid product." });
  }

  try {
    const deleted = await pool.query(
      "DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2;",
      [req.userId, productId]
    );
    if (deleted.rowCount > 0) {
      await logActivity(pool, {
        actorId: req.userId,
        actorRole: req.userRole || "customer",
        action: "cart_item_removed",
        entityType: "product",
        entityId: productId,
      });
    }
    res.json(await buildCartResponse(req.userId));
  } catch (err) {
    console.error("Remove cart item error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// DELETE /api/cart
exports.clearCart = async (req, res) => {
  try {
    const deleted = await pool.query(
      "DELETE FROM cart_items WHERE user_id = $1 RETURNING product_id;",
      [req.userId]
    );
    if (deleted.rowCount > 0) {
      await logActivity(pool, {
        actorId: req.userId,
        actorRole: req.userRole || "customer",
        action: "cart_cleared",
        entityType: "cart",
        details: { itemsRemoved: deleted.rowCount },
      });
    }
    res.json(await buildCartResponse(req.userId));
  } catch (err) {
    console.error("Clear cart error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

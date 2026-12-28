
const pool = require("../config/db");
const { logActivity } = require("../utils/logger");

function parseId(req) {
  const id = Number(req.params.productId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// GET /api/wishlist
exports.list = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         p.id,
         p.name,
         p.price,
         p.stock,
         p.category_id,
         p.image_folder,
         (
           SELECT NULLIF(BTRIM(pi.image_url), '')
           FROM product_images pi
           WHERE pi.product_id = p.id
           ORDER BY pi.display_order
           LIMIT 1
         ) AS image
       FROM wishlist w
       JOIN products p ON p.id = w.product_id
       WHERE w.user_id = $1
       ORDER BY w.created_at DESC;`,
      [req.userId]
    );

    res.json(result.rows);
  } catch (err) {
    console.error("List wishlist error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// POST /api/wishlist/:productId
exports.add = async (req, res) => {
  const productId = parseId(req);

  if (!productId) {
    return res.status(400).json({ message: "Invalid product." });
  }

  try {
    const inserted = await pool.query(
      `INSERT INTO wishlist (user_id, product_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING
       RETURNING product_id;`,
      [req.userId, productId]
    );

    if (inserted.rowCount > 0) {
      await logActivity(pool, {
        actorId: req.userId,
        actorRole: req.userRole || "customer",
        action: "wishlist_item_added",
        entityType: "product",
        entityId: productId,
      });
    }
    res.status(201).json({ message: "Added to wishlist." });
  } catch (err) {
    if (err.code === "23503") {
      return res.status(404).json({ message: "Product not found." });
    }

    console.error("Add wishlist error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// DELETE /api/wishlist/:productId
exports.remove = async (req, res) => {
  const productId = parseId(req);

  if (!productId) {
    return res.status(400).json({ message: "Invalid product." });
  }

  try {
    const removed = await pool.query(
      "DELETE FROM wishlist WHERE user_id = $1 AND product_id = $2;",
      [req.userId, productId]
    );

    if (removed.rowCount > 0) {
      await logActivity(pool, {
        actorId: req.userId,
        actorRole: req.userRole || "customer",
        action: "wishlist_item_removed",
        entityType: "product",
        entityId: productId,
      });
    }
    res.json({ message: "Removed from wishlist." });
  } catch (err) {
    console.error("Remove wishlist error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// POST /api/wishlist/:productId/move-to-cart
exports.moveToCart = async (req, res) => {
  const productId = parseId(req);
  if (!productId) return res.status(400).json({ message: "Invalid product." });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const product = await client.query(
      "SELECT id, stock, status, is_active FROM products WHERE id = $1 FOR UPDATE;",
      [productId]
    );
    if (
      product.rows.length === 0 ||
      product.rows[0].status !== "approved" ||
      !product.rows[0].is_active ||
      Number(product.rows[0].stock) < 1
    ) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Product not found or unavailable." });
    }

    const existing = await client.query(
      "SELECT quantity FROM cart_items WHERE user_id = $1 AND product_id = $2;",
      [req.userId, productId]
    );
    const nextQuantity = Number(existing.rows[0]?.quantity || 0) + 1;
    if (nextQuantity > Number(product.rows[0].stock)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "Requested quantity exceeds available stock." });
    }

    await client.query(
      `INSERT INTO cart_items (user_id, product_id, quantity)
       VALUES ($1,$2,1)
       ON CONFLICT (user_id, product_id)
       DO UPDATE SET quantity = cart_items.quantity + 1, updated_at = NOW();`,
      [req.userId, productId]
    );
    await client.query(
      "DELETE FROM wishlist WHERE user_id = $1 AND product_id = $2;",
      [req.userId, productId]
    );
    await logActivity(client, {
      actorId: req.userId,
      actorRole: req.userRole || "customer",
      action: "wishlist_item_moved_to_cart",
      entityType: "product",
      entityId: productId,
    });
    await client.query("COMMIT");
    res.json({ message: "Moved to cart." });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Move wishlist item to cart error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

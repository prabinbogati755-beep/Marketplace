const pool = require("../config/db");
const { logActivity } = require("../utils/logger");

async function recalcProductRating(client, productId) {
  await client.query(
    `UPDATE products
     SET rating = COALESCE((SELECT ROUND(AVG(rating)::numeric, 2) FROM reviews WHERE product_id = $1 AND status = 'published'), 0),
         reviews = (SELECT COUNT(*)::int FROM reviews WHERE product_id = $1 AND status = 'published'),
         updated_at = NOW()
     WHERE id = $1;`,
    [productId]
  );
}

// GET /api/reviews/product/:productId
exports.listByProduct = async (req, res) => {
  const productId = Number(req.params.productId);
  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ message: "Invalid product." });
  }
  try {
    const { rows } = await pool.query(
      `SELECT id, user_id, reviewer_name, rating, review_text, is_verified_purchase, review_date
       FROM reviews
       WHERE product_id = $1 AND status = 'published'
       ORDER BY review_date DESC;`,
      [productId]
    );
    res.json(rows);
  } catch (err) {
    console.error("List reviews error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// POST /api/reviews/product/:productId
exports.create = async (req, res) => {
  const productId = Number(req.params.productId);
  const rating = Number(req.body.rating);
  const reviewText = String(req.body.review_text || "").trim();

  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ message: "Invalid product." });
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ message: "Rating must be between 1 and 5." });
  }
  if (reviewText.length < 3) {
    return res.status(400).json({ message: "Please write a short review." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const userRes = await client.query("SELECT name, username FROM users WHERE id = $1;", [req.userId]);
    const reviewerName = userRes.rows[0]?.name || userRes.rows[0]?.username || "Customer";

    // Check verified purchase from non-cancelled orders
    const purchaseRes = await client.query(
      `SELECT o.id AS order_id
       FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       WHERE o.user_id = $1
         AND oi.product_id = $2
         AND o.status IN ('delivered', 'confirmed', 'shipped', 'out_for_delivery', 'packed', 'processing', 'placed')
       ORDER BY o.created_at DESC
       LIMIT 1;`,
      [req.userId, productId]
    );
    const isVerified = purchaseRes.rows.length > 0;
    const orderId = purchaseRes.rows[0]?.order_id || null;

    const existing = await client.query(
      "SELECT id FROM reviews WHERE product_id = $1 AND user_id = $2;",
      [productId, req.userId]
    );

    let saved;
    if (existing.rows.length > 0) {
      saved = await client.query(
        `UPDATE reviews
         SET rating = $1, review_text = $2, is_verified_purchase = $3, order_id = $4, updated_at = NOW()
         WHERE id = $5
         RETURNING *;`,
        [rating, reviewText, isVerified, orderId, existing.rows[0].id]
      );
    } else {
      saved = await client.query(
        `INSERT INTO reviews (product_id, user_id, order_id, reviewer_name, rating, review_text, is_verified_purchase)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *;`,
        [productId, req.userId, orderId, reviewerName, rating, reviewText, isVerified]
      );
    }

    await recalcProductRating(client, productId);
    await logActivity(client, {
      actorId: req.userId,
      actorRole: req.userRole || "customer",
      action: existing.rows.length > 0 ? "review_updated" : "review_created",
      entityType: "review",
      entityId: saved.rows[0].id,
      details: { productId, rating, verifiedPurchase: isVerified },
    });
    await client.query("COMMIT");
    res.status(201).json(saved.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Create review error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

// PUT /api/reviews/:id
exports.update = async (req, res) => {
  const id = Number(req.params.id);
  const rating = Number(req.body.rating);
  const reviewText = String(req.body.review_text || "").trim();

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid review." });
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || reviewText.length < 3) {
    return res.status(400).json({ message: "Valid rating (1-5) and review text required." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const upd = await client.query(
      `UPDATE reviews
       SET rating = $1, review_text = $2, updated_at = NOW()
       WHERE id = $3 AND user_id = $4
       RETURNING *;`,
      [rating, reviewText, id, req.userId]
    );
    if (upd.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Review not found." });
    }
    await recalcProductRating(client, upd.rows[0].product_id);
    await logActivity(client, {
      actorId: req.userId,
      actorRole: req.userRole || "customer",
      action: "review_updated",
      entityType: "review",
      entityId: id,
      details: { productId: upd.rows[0].product_id, rating },
    });
    await client.query("COMMIT");
    res.json(upd.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Update review error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

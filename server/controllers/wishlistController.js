
const pool = require("../config/db");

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
    await pool.query(
      `INSERT INTO wishlist (user_id, product_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING;`,
      [req.userId, productId]
    );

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
    await pool.query(
      "DELETE FROM wishlist WHERE user_id = $1 AND product_id = $2;",
      [req.userId, productId]
    );

    res.json({ message: "Removed from wishlist." });
  } catch (err) {
    console.error("Remove wishlist error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

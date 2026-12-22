const pool = require("../config/db");

// POST /api/reports
exports.create = async (req, res) => {
  try {
    const targetType = ["product", "seller", "order", "complaint"].includes(req.body.target_type)
      ? req.body.target_type
      : "complaint";
    const targetId = req.body.target_id ? Number(req.body.target_id) : null;
    const reason = String(req.body.reason || "").trim();
    const description = String(req.body.description || "").trim() || null;

    if (reason.length < 3) {
      return res.status(400).json({ message: "Please provide a reason for your report." });
    }

    let sellerId = null;
    let productId = targetType === "product" && targetId ? targetId : null;
    if (productId) {
      const product = await pool.query(
        "SELECT seller_id, name FROM products WHERE id = $1;",
        [productId]
      );
      if (product.rows.length === 0) {
        return res.status(404).json({ message: "Product not found." });
      }
      sellerId = product.rows[0].seller_id;
    }

    const title = productId
      ? `Product report: ${reason}`
      : reason;
    const result = await pool.query(
      `INSERT INTO reports (reporter_id, target_type, target_id, reason, description,
                            seller_id, product_id, title, source)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'customer')
       RETURNING *;`,
      [
        req.userId,
        targetType,
        Number.isInteger(targetId) ? targetId : null,
        reason,
        description,
        sellerId,
        productId,
        title,
      ]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error("Create report error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/reports/my
exports.listMine = async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM reports WHERE reporter_id = $1 ORDER BY created_at DESC;",
      [req.userId]
    );
    res.json(rows);
  } catch (err) {
    console.error("List my reports error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

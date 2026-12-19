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

    const result = await pool.query(
      `INSERT INTO reports (reporter_id, target_type, target_id, reason, description)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *;`,
      [req.userId, targetType, Number.isInteger(targetId) ? targetId : null, reason, description]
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

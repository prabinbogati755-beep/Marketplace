const pool = require("../config/db");
const { logAudit } = require("../utils/logger");

function toSlug(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// GET /api/categories
exports.list = async (req, res) => {
  try {
    const includeInactive = req.query.all === "true" && req.userRole === "admin";
    const where = includeInactive ? "" : "WHERE c.is_active = TRUE";
    const result = await pool.query(
      `SELECT c.id, c.name, c.slug, c.description, c.is_active, c.created_at,
              COUNT(p.id) FILTER (WHERE p.status = 'approved' AND p.is_active = TRUE)::int AS product_count
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id
       ${where}
       GROUP BY c.id
       ORDER BY c.id;`
    );
    res.json(result.rows);
  } catch (err) {
    console.error("List categories error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// POST /api/categories (admin)
exports.create = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const slug = toSlug(req.body.slug || name);
    const description = String(req.body.description || "").trim() || null;

    if (name.length < 2 || !slug) {
      return res.status(400).json({ message: "Valid category name is required." });
    }

    const result = await pool.query(
      `INSERT INTO categories (name, slug, description, is_active)
       VALUES ($1, $2, $3, TRUE)
       RETURNING *;`,
      [name, slug, description]
    );

    await logAudit(pool, {
      adminId: req.userId,
      action: "create_category",
      targetType: "category",
      targetId: result.rows[0].id,
      metadata: { name, slug },
    });

    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ message: "Category name or slug already exists." });
    }
    console.error("Create category error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// PUT /api/categories/:id (admin)
exports.update = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid category." });
  }

  try {
    const existing = await pool.query("SELECT * FROM categories WHERE id = $1;", [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ message: "Category not found." });
    }
    const cur = existing.rows[0];

    const name = req.body.name !== undefined ? String(req.body.name).trim() : cur.name;
    const slug = req.body.slug !== undefined ? toSlug(req.body.slug) : (req.body.name !== undefined ? toSlug(name) : cur.slug);
    const description = req.body.description !== undefined ? (String(req.body.description).trim() || null) : cur.description;
    const isActive = req.body.is_active !== undefined ? Boolean(req.body.is_active) : cur.is_active;

    if (name.length < 2 || !slug) {
      return res.status(400).json({ message: "Valid category name and slug are required." });
    }

    const result = await pool.query(
      `UPDATE categories
       SET name = $1, slug = $2, description = $3, is_active = $4
       WHERE id = $5
       RETURNING *;`,
      [name, slug, description, isActive, id]
    );

    await logAudit(pool, {
      adminId: req.userId,
      action: "update_category",
      targetType: "category",
      targetId: id,
      metadata: { name, slug, isActive },
    });

    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ message: "Category name or slug already exists." });
    }
    console.error("Update category error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// DELETE /api/categories/:id (admin)
exports.remove = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid category." });
  }

  try {
    const used = await pool.query(
      "SELECT COUNT(*)::int AS cnt FROM products WHERE category_id = $1;",
      [id]
    );
    if (used.rows[0].cnt > 0) {
      return res.status(409).json({
        message: "Cannot delete a category that has assigned products. Reassign products first.",
      });
    }

    const del = await pool.query("DELETE FROM categories WHERE id = $1 RETURNING id, name;", [id]);
    if (del.rows.length === 0) {
      return res.status(404).json({ message: "Category not found." });
    }

    await logAudit(pool, {
      adminId: req.userId,
      action: "delete_category",
      targetType: "category",
      targetId: id,
      metadata: { name: del.rows[0].name },
    });

    res.json({ message: "Category deleted." });
  } catch (err) {
    console.error("Delete category error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

const pool = require("../config/db");

const SORT_MAP = {
  price_asc: "p.price ASC, p.id ASC",
  price_desc: "p.price DESC, p.id DESC",
  newest: "p.created_at DESC, p.id DESC",
  rating: "p.rating DESC NULLS LAST, p.reviews DESC, p.id DESC",
  popular: "p.reviews DESC, p.rating DESC NULLS LAST, p.id DESC",
  default: "p.id ASC",
};

// GET /api/products
exports.list = async (req, res) => {
  try {
    const search = String(req.query.search || req.query.q || "").trim();
    const category = String(req.query.category || "").trim();
    const categoryId = req.query.category_id ? Number(req.query.category_id) : null;
    const minPrice = req.query.minPrice !== undefined && req.query.minPrice !== "" ? Number(req.query.minPrice) : null;
    const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== "" ? Number(req.query.maxPrice) : null;
    const minRating = req.query.minRating !== undefined && req.query.minRating !== "" ? Number(req.query.minRating) : null;
    const inStock = req.query.inStock === "true";
    const sortKey = SORT_MAP[req.query.sort] ? req.query.sort : "default";

    const values = [];
    const where = ["p.status = 'approved'", "p.is_active = TRUE", "COALESCE(p.is_deleted, FALSE) = FALSE", "c.is_active = TRUE"];

    if (search) {
      const terms = search.split(/\s+/).filter(Boolean).slice(0, 8);
      for (const term of terms) {
        values.push(`%${term}%`);
        const param = `$${values.length}`;
        where.push(`(
          p.name ILIKE ${param}
          OR COALESCE(p.brand, '') ILIKE ${param}
          OR COALESCE(c.name, '') ILIKE ${param}
          OR COALESCE(p.short_description, '') ILIKE ${param}
        )`);
      }
    }

    if (Number.isInteger(categoryId) && categoryId > 0) {
      values.push(categoryId);
      where.push(`p.category_id = $${values.length}`);
    } else if (category) {
      if (/^\d+$/.test(category)) {
        values.push(Number(category));
        where.push(`p.category_id = $${values.length}`);
      } else {
        values.push(category.toLowerCase());
        where.push(`LOWER(c.slug) = $${values.length}`);
      }
    }

    if (Number.isFinite(minPrice) && minPrice >= 0) {
      values.push(minPrice);
      where.push(`p.price >= $${values.length}`);
    }
    if (Number.isFinite(maxPrice) && maxPrice >= 0) {
      values.push(maxPrice);
      where.push(`p.price <= $${values.length}`);
    }
    if (Number.isFinite(minRating) && minRating > 0) {
      values.push(minRating);
      where.push(`p.rating >= $${values.length}`);
    }
    if (inStock) {
      where.push("p.stock > 0");
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const orderSql = SORT_MAP[sortKey];

    const page = req.query.page ? Math.max(1, Number(req.query.page) || 1) : null;
    const limit = req.query.limit ? Math.min(60, Math.max(1, Number(req.query.limit) || 20)) : null;
    let limitSql = "";
    if (page && limit) {
      values.push(limit);
      const limitParam = `$${values.length}`;
      values.push((page - 1) * limit);
      const offsetParam = `$${values.length}`;
      limitSql = `LIMIT ${limitParam} OFFSET ${offsetParam}`;
    }

    const result = await pool.query(
      `SELECT
        p.id,
        p.name,
        p.brand,
        p.image_folder,
        p.category_id,
        c.name AS category,
        c.slug AS category_slug,
        p.price,
        p.rating,
        p.reviews,
        p.stock,
        p.short_description,
        p.seller_id,
        s.store_name AS seller_name,
        p.verification_status,
        (
          SELECT image_url
          FROM product_images
          WHERE product_id = p.id
          ORDER BY display_order
          LIMIT 1
        ) AS image
      FROM products p
      JOIN categories c ON p.category_id = c.id
      LEFT JOIN sellers s ON p.seller_id = s.id
      ${whereSql}
      ORDER BY ${orderSql}
      ${limitSql};`,
      values
    );

    if (req.query.paginated === "1") {
      const countValues = values.slice(0, page && limit ? values.length - 2 : values.length);
      const countRes = await pool.query(
        `SELECT COUNT(*)::int AS total
         FROM products p
         JOIN categories c ON p.category_id = c.id
         ${whereSql};`,
        countValues
      );
      return res.json({
        items: result.rows,
        total: countRes.rows[0].total,
        page: page || 1,
        limit: limit || result.rows.length,
      });
    }

    res.json(result.rows);
  } catch (err) {
    console.error("List products error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/products/category/:category
exports.byCategory = async (req, res) => {
  try {
    const raw = String(req.params.category || "").trim();
    const isId = /^\d+$/.test(raw);
    const param = isId ? Number(raw) : raw.toLowerCase();
    const matchClause = isId
      ? "c.id = $1"
      : "(LOWER(c.slug) = $1 OR LOWER(c.name) = $1)";

    const result = await pool.query(
      `SELECT
        p.id,
        p.name,
        p.brand,
        p.image_folder,
        p.category_id,
        c.name AS category,
        c.slug AS category_slug,
        p.price,
        p.rating,
        p.reviews,
        p.stock,
        p.short_description,
        p.seller_id,
        s.store_name AS seller_name,
        p.verification_status,
        (
          SELECT image_url
          FROM product_images
          WHERE product_id = p.id
          ORDER BY display_order
          LIMIT 1
        ) AS image
      FROM products p
      JOIN categories c ON p.category_id = c.id
      LEFT JOIN sellers s ON p.seller_id = s.id
      WHERE ${matchClause}
        AND p.status = 'approved'
        AND p.is_active = TRUE
        AND COALESCE(p.is_deleted, FALSE) = FALSE
        AND c.is_active = TRUE
      ORDER BY p.id;`,
      [param]
    );

    res.json(result.rows);
  } catch (err) {
    console.error("By category error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/products/:id
exports.detail = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: "Invalid product ID." });
    }

    const product = await pool.query(
      `SELECT
        p.id,
        p.name,
        p.brand,
        p.image_folder,
        p.category_id,
        p.price,
        p.rating,
        p.reviews AS review_count,
        p.stock,
        p.short_description,
        p.description,
        p.model_3d,
        p.model_hotspots,
        p.status,
        p.is_active,
        p.seller_id,
        p.verification_status,
        p.created_at,
        c.name AS category,
        c.slug AS category_slug,
        s.store_name AS seller_name,
        s.user_id AS seller_user_id
      FROM products p
      JOIN categories c ON p.category_id = c.id
      LEFT JOIN sellers s ON p.seller_id = s.id
      WHERE p.id = $1 AND COALESCE(p.is_deleted, FALSE) = FALSE;`,
      [id]
    );

    if (product.rows.length === 0) {
      return res.status(404).json({ message: "Product not found" });
    }

    const p = product.rows[0];
    const isAdmin = req.userRole === "admin";
    const isOwner = req.userId && p.seller_user_id === req.userId;
    if ((p.status !== "approved" || !p.is_active) && !isAdmin && !isOwner) {
      return res.status(404).json({ message: "Product not found" });
    }

    const [images, specifications, reviews, similar] = await Promise.all([
      pool.query(
        "SELECT id, image_url, display_order FROM product_images WHERE product_id = $1 ORDER BY display_order;",
        [id]
      ),
      pool.query(
        "SELECT id, specification_name, specification_value FROM product_specifications WHERE product_id = $1;",
        [id]
      ),
      pool.query(
        `SELECT id, user_id, reviewer_name, rating, review_text, is_verified_purchase, review_date
         FROM reviews
         WHERE product_id = $1 AND status = 'published'
         ORDER BY review_date DESC;`,
        [id]
      ),
      pool.query(
        `SELECT p.id, p.name, p.brand, p.price, p.rating, p.reviews, p.stock, p.image_folder,
                c.name AS category,
                (SELECT image_url FROM product_images WHERE product_id = p.id ORDER BY display_order LIMIT 1) AS image
         FROM products p
         JOIN categories c ON p.category_id = c.id
         WHERE p.category_id = $1 AND p.id <> $2 AND p.status = 'approved' AND p.is_active = TRUE
         ORDER BY p.rating DESC, p.id ASC
         LIMIT 6;`,
        [p.category_id, id]
      ),
    ]);

    delete p.seller_user_id;

    res.json({
      ...p,
      images: images.rows,
      specifications: specifications.rows,
      reviews: reviews.rows,
      similar: similar.rows,
    });
  } catch (err) {
    console.error("Product detail error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

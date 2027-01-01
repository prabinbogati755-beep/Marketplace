const pool = require("../config/db");

const SORT_MAP = {
  price_asc: "p.price ASC, p.id ASC",
  price_desc: "p.price DESC, p.id DESC",
  newest: "p.created_at DESC, p.id DESC",
  rating: "p.rating DESC NULLS LAST, p.reviews DESC, p.id DESC",
  popular: "p.reviews DESC, p.rating DESC NULLS LAST, p.id DESC",
  default: "p.id ASC",
};

/**
 * Deterministic product search grounded in approved, active catalog rows.
 */
async function searchProducts({
  search = "",
  category = "",
  categoryId = null,
  minPrice = null,
  maxPrice = null,
  minRating = null,
  inStock = false,
  sort = "default",
  limit = 10,
} = {}) {
  const values = [];
  const where = [
    "p.status = 'approved'",
    "p.is_active = TRUE",
    "COALESCE(p.is_deleted, FALSE) = FALSE",
    "c.is_active = TRUE",
  ];

  const trimmedSearch = String(search || "").trim();
  if (trimmedSearch) {
    const terms = trimmedSearch.split(/\s+/).filter(Boolean).slice(0, 8);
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

  const parsedCategoryId = categoryId !== null ? Number(categoryId) : null;
  const trimmedCategory = String(category || "").trim();
  if (Number.isInteger(parsedCategoryId) && parsedCategoryId > 0) {
    values.push(parsedCategoryId);
    where.push(`p.category_id = $${values.length}`);
  } else if (trimmedCategory) {
    if (/^\d+$/.test(trimmedCategory)) {
      values.push(Number(trimmedCategory));
      where.push(`p.category_id = $${values.length}`);
    } else {
      values.push(trimmedCategory.toLowerCase());
      where.push(`LOWER(c.slug) = $${values.length}`);
    }
  }

  if (minPrice !== null && minPrice !== "" && Number.isFinite(Number(minPrice)) && Number(minPrice) >= 0) {
    values.push(Number(minPrice));
    where.push(`p.price >= $${values.length}`);
  }
  if (maxPrice !== null && maxPrice !== "" && Number.isFinite(Number(maxPrice)) && Number(maxPrice) >= 0) {
    values.push(Number(maxPrice));
    where.push(`p.price <= $${values.length}`);
  }
  if (minRating !== null && minRating !== "" && Number.isFinite(Number(minRating)) && Number(minRating) > 0) {
    values.push(Number(minRating));
    where.push(`p.rating >= $${values.length}`);
  }
  if (inStock === true || inStock === "true") {
    where.push("p.stock > 0");
  }

  const safeLimit = Math.min(25, Math.max(1, Number(limit) || 10));
  values.push(safeLimit);
  const limitParam = `$${values.length}`;

  const orderSql = SORT_MAP[sort] || SORT_MAP.default;

  const result = await pool.query(
    `SELECT
      p.id,
      p.name,
      p.brand,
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
    WHERE ${where.join(" AND ")}
    ORDER BY ${orderSql}
    LIMIT ${limitParam};`,
    values
  );

  return result.rows;
}

/**
 * Fetch a single approved product by ID plus its latest reviews for assistant grounding.
 */
async function getProductContext(productId, reviewLimit = 10) {
  const id = Number(productId);
  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }

  const productRes = await pool.query(
    `SELECT
      p.id,
      p.name,
      p.brand,
      p.category_id,
      c.name AS category,
      c.slug AS category_slug,
      p.price,
      p.rating,
      p.reviews,
      p.stock,
      p.short_description,
      p.description,
      p.seller_id,
      s.store_name AS seller_name,
      p.verification_status
    FROM products p
    JOIN categories c ON p.category_id = c.id
    LEFT JOIN sellers s ON p.seller_id = s.id
    WHERE p.id = $1
      AND p.status = 'approved'
      AND p.is_active = TRUE
      AND COALESCE(p.is_deleted, FALSE) = FALSE
      AND c.is_active = TRUE
    LIMIT 1;`,
    [id]
  );

  if (productRes.rows.length === 0) {
    return null;
  }

  const safeReviewLimit = Math.min(30, Math.max(1, Number(reviewLimit) || 10));
  const reviewsRes = await pool.query(
    `SELECT id, reviewer_name, rating, review_text, review_date, is_verified_purchase
     FROM reviews
     WHERE product_id = $1
     ORDER BY review_date DESC
     LIMIT $2;`,
    [id, safeReviewLimit]
  );

  return {
    product: productRes.rows[0],
    recentReviews: reviewsRes.rows,
  };
}

module.exports = {
  searchProducts,
  getProductContext,
};




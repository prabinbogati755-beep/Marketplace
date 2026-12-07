const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const pool = require("./config/db");

dotenv.config();

const app = express();

// ============================
// Middleware
// ============================
app.use(cors());
app.use(express.json());

// ============================
// Home Route
// ============================
app.get("/", (req, res) => {
  res.send("🚀 BuyWise Backend is Running");
});

// ============================
// Get All Products + SEARCH
// ============================
app.get("/api/products", async (req, res) => {
  try {
    // Get the search text from the URL
    const search = String(
      req.query.search || req.query.q || ""
    ).trim();

    // Split the search into individual words
    const terms = search
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 8);

    const values = [];
    let searchCondition = "";

    // Apply search only when the user enters something
    if (terms.length > 0) {
      const conditions = terms.map((term, index) => {
        const parameter = `$${index + 1}`;

        values.push(`%${term}%`);

        return `
          (
            p.name ILIKE ${parameter}
            OR COALESCE(p.brand, '') ILIKE ${parameter}
            OR COALESCE(c.name, '') ILIKE ${parameter}
            OR COALESCE(p.short_description, '') ILIKE ${parameter}
          )
        `;
      });

      searchCondition = `
        WHERE ${conditions.join(" AND ")}
      `;
    }

    const result = await pool.query(
      `
      SELECT
        p.id,
        p.name,
        p.brand,
        p.image_folder,
        c.name AS category,
        p.price,
        p.rating,
        p.reviews,
        p.stock,
        p.short_description,
        (
          SELECT image_url
          FROM product_images
          WHERE product_id = p.id
          ORDER BY display_order
          LIMIT 1
        ) AS image
      FROM products p
      JOIN categories c
        ON p.category_id = c.id

      ${searchCondition}

      ORDER BY p.id;
      `,
      values
    );

    // If nothing matches, this returns []
    res.json(result.rows);

  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Server Error",
    });
  }
});

// ============================
// Get Products By Category
// ============================
app.get("/api/products/category/:category", async (req, res) => {
  try {
    const { category } = req.params;

    const result = await pool.query(
      `
      SELECT
        p.id,
        p.name,
        p.brand,
        p.image_folder,
        c.name AS category,
        p.price,
        p.rating,
        p.reviews,
        p.stock,
        p.short_description,
        (
          SELECT image_url
          FROM product_images
          WHERE product_id = p.id
          ORDER BY display_order
          LIMIT 1
        ) AS image
      FROM products p
      JOIN categories c
        ON p.category_id = c.id
      WHERE LOWER(c.name) = LOWER($1)
      ORDER BY p.id;
      `,
      [category]
    );

    res.json(result.rows);

  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Server Error",
    });
  }
});

// ============================
// Get Single Product
// ============================
app.get("/api/products/:id", async (req, res) => {
  try {
    const { id } = req.params;

    // Product Details
    const product = await pool.query(
      `
      SELECT
        p.id,
        p.name,
        p.brand,
        p.image_folder,
        p.category_id,
        p.price,
        p.rating,
        p.stock,
        p.short_description,
        p.description,
        p.model_3d,
        p.created_at,
        c.name AS category
      FROM products p
      JOIN categories c
        ON p.category_id = c.id
      WHERE p.id = $1;
      `,
      [id]
    );

    if (product.rows.length === 0) {
      return res.status(404).json({
        message: "Product not found",
      });
    }

    // Images
    const images = await pool.query(
      `
      SELECT
        image_url,
        display_order
      FROM product_images
      WHERE product_id = $1
      ORDER BY display_order;
      `,
      [id]
    );

    // Specifications
    const specifications = await pool.query(
      `
      SELECT
        specification_name,
        specification_value
      FROM product_specifications
      WHERE product_id = $1;
      `,
      [id]
    );

    // Reviews
    const reviews = await pool.query(
      `
      SELECT
        reviewer_name,
        rating,
        review_text,
        review_date
      FROM reviews
      WHERE product_id = $1
      ORDER BY review_date DESC;
      `,
      [id]
    );

    res.json({
      ...product.rows[0],
      images: images.rows,
      specifications: specifications.rows,
      reviews: reviews.rows
    });

  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Server Error",
    });
  }
});

// ============================
// Get Product Hotspots
// ============================
app.get("/api/mesh-info/:productId/:meshName", async (req, res) => {
  try {
    const { productId, meshName } = req.params;

    const result = await pool.query(
      `
      SELECT
        title,
        description,
        subtitle,
        features,
        icon,
        image,
        learn_more_url
      FROM product_mesh_info
      WHERE product_id = $1
        AND mesh_name = $2;
      `,
      [productId, meshName]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Mesh not found",
      });
    }

    res.json(result.rows[0]);

  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Server Error",
    });
  }
});

// ============================
// Start Server
// ============================
const PORT = process.env.PORT || 5000;

// ============================
// Existing Get Mesh Information Route
// Retained as requested
// ============================
app.get("/api/mesh-info/:productId/:meshName", async (req, res) => {
  try {
    const result = await pool.query(
      `
      SELECT *
      FROM product_mesh_info
      WHERE product_id = $1
        AND mesh_name = $2;
      `,
      [productId, meshName]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Mesh not found",
      });
    }

    res.json(result.rows[0]);

  } catch (err) {
    console.error("Mesh Info Error:", err);

    res.status(500).json({
      error: err.message,
    });
  }
});
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/addresses", require("./routes/addressRoutes"));
app.use("/api/orders", require("./routes/orderRoutes"));
app.use("/api/wishlist", require("./routes/wishlistRoutes"));
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
require("dotenv").config();
const pool = require("../config/db");

async function seed() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const sellerRes = await client.query(
      `SELECT id FROM sellers ORDER BY id ASC LIMIT 1;`
    );
    const sellerId = sellerRes.rows[0]?.id || null;

    const categories = [
      { name: "Technology", slug: "technology", description: "Phones and everyday tech" },
      { name: "Gaming", slug: "gaming", description: "Controllers and mice" },
      { name: "Footwear", slug: "footwear", description: "Sneakers and shoes" },
    ];

    const categoryIds = {};
    for (const cat of categories) {
      const existing = await client.query(
        `SELECT id FROM categories WHERE LOWER(slug) = LOWER($1) LIMIT 1;`,
        [cat.slug]
      );
      if (existing.rows.length > 0) {
        categoryIds[cat.slug] = existing.rows[0].id;
      } else {
        const inserted = await client.query(
          `INSERT INTO categories (name, slug, description, is_active)
           VALUES ($1, $2, $3, TRUE)
           RETURNING id;`,
          [cat.name, cat.slug, cat.description]
        );
        categoryIds[cat.slug] = inserted.rows[0].id;
      }
    }

    const products = [
      {
        name: "Pixel 9 Pro",
        brand: "Google",
        category_slug: "technology",
        price: 129900,
        rating: 4.8,
        reviews: 2,
        stock: 12,
        short_description: "Compact flagship phone with strong camera performance",
        description: "OLED display, multi-lens camera system, and all-day battery for daily use.",
      },
      {
        name: "G502 X Lightspeed",
        brand: "Logitech",
        category_slug: "gaming",
        price: 14500,
        rating: 4.7,
        reviews: 1,
        stock: 20,
        short_description: "Wireless ergonomic gaming mouse",
        description: "Low-latency wireless mouse with optical-mechanical switches.",
      },
      {
        name: "DualSense Wireless Controller",
        brand: "Sony",
        category_slug: "gaming",
        price: 9800,
        rating: 4.9,
        reviews: 1,
        stock: 8,
        short_description: "Haptic feedback console controller",
        description: "Adaptive triggers and built-in mic for console and PC gaming.",
      },
      {
        name: "Air Force 1 07",
        brand: "Nike",
        category_slug: "footwear",
        price: 13200,
        rating: 4.6,
        reviews: 1,
        stock: 15,
        short_description: "Classic everyday leather sneaker",
        description: "Clean low-top silhouette with cushioned midsole.",
      },
    ];

    const productIds = {};
    for (const p of products) {
      const existing = await client.query(
        `SELECT id FROM products WHERE LOWER(name) = LOWER($1) LIMIT 1;`,
        [p.name]
      );
      let pid;
      if (existing.rows.length > 0) {
        pid = existing.rows[0].id;
      } else {
        const inserted = await client.query(
          `INSERT INTO products (
            name, brand, category_id, price, rating, reviews, stock,
            short_description, description, seller_id, status, is_active
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'approved',TRUE)
          RETURNING id;`,
          [
            p.name,
            p.brand,
            categoryIds[p.category_slug],
            p.price,
            p.rating,
            p.reviews,
            p.stock,
            p.short_description,
            p.description,
            sellerId,
          ]
        );
        pid = inserted.rows[0].id;
      }
      productIds[p.name] = pid;
    }

    const sampleReviews = [
      {
        product: "Pixel 9 Pro",
        reviewer_name: "Aarav",
        rating: 5,
        review_text: "Great camera in low light and comfortable size.",
        is_verified_purchase: true,
      },
      {
        product: "G502 X Lightspeed",
        reviewer_name: "Sita",
        rating: 5,
        review_text: "Battery lasts ages and clicks feel crisp.",
        is_verified_purchase: true,
      },
    ];

    for (const r of sampleReviews) {
      const pid = productIds[r.product];
      const existing = await client.query(
        `SELECT id FROM reviews WHERE product_id = $1 AND reviewer_name = $2 LIMIT 1;`,
        [pid, r.reviewer_name]
      );
      if (existing.rows.length === 0) {
        await client.query(
          `INSERT INTO reviews (product_id, reviewer_name, rating, review_text, is_verified_purchase, status)
           VALUES ($1, $2, $3, $4, $5, 'published');`,
          [pid, r.reviewer_name, r.rating, r.review_text, r.is_verified_purchase]
        );
      }
    }

    await client.query("COMMIT");
    console.log("Seeded sample catalog:", Object.keys(productIds));
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});

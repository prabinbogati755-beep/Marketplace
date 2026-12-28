const pool = require("../config/db");
const { logActivity, createNotification } = require("../utils/logger");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^9[78]\d{8}$/;

function normalizePhone(raw) {
  let phone = String(raw || "").replace(/[\s-]/g, "");
  if (phone.startsWith("+977")) phone = phone.slice(4);
  else if (phone.startsWith("977") && phone.length === 13) phone = phone.slice(3);
  return phone;
}

function toSlug(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function notifyAdminsOfSellerApplication(seller) {
  const admins = await pool.query(
    "SELECT id FROM users WHERE role = 'admin' AND status = 'active';"
  );
  for (const admin of admins.rows) {
    await createNotification(pool, {
      userId: admin.id,
      title: "Seller application needs review",
      message: `${seller.store_name} submitted a seller application.`,
      type: "seller",
      link: "/admin/dashboard",
    });
  }
}

const VALID_ITEM_TRANSITIONS = {
  placed: ["confirmed", "processing"],
  pending: ["confirmed"],
  confirmed: ["processing"],
  processing: ["shipped"],
  packed: ["shipped"],
  shipped: ["out_for_delivery"],
};

// POST /api/seller/apply
exports.apply = async (req, res) => {
  try {
    if (req.userRole !== "customer") {
      return res.status(403).json({ message: "Only customer accounts can apply to become a seller." });
    }
    const storeName = String(req.body.store_name || "").trim();
    const storeDescription = String(req.body.store_description || "").trim();
    const contactEmail = String(req.body.contact_email || "").trim().toLowerCase();
    const contactPhone = normalizePhone(req.body.contact_phone);
    const businessAddress = String(req.body.business_address || "").trim();

    if (storeName.length < 3) {
      return res.status(400).json({ message: "Store name must be at least 3 characters." });
    }
    if (!EMAIL_REGEX.test(contactEmail)) {
      return res.status(400).json({ message: "Enter a valid contact email." });
    }
    if (!PHONE_REGEX.test(contactPhone)) {
      return res.status(400).json({ message: "Enter a 10-digit Nepal mobile number starting with 97 or 98." });
    }
    if (businessAddress.length < 5) {
      return res.status(400).json({ message: "Business address must be at least 5 characters." });
    }

    const existing = await pool.query("SELECT * FROM sellers WHERE user_id = $1;", [req.userId]);
    if (existing.rows.length > 0) {
      const s = existing.rows[0];
      if (s.status === "approved") {
        return res.status(409).json({ message: "You are already an approved seller." });
      }
      if (s.status === "pending") {
        return res.status(409).json({ message: "Your seller application is already under review." });
      }
      // Allow re-application if previously rejected
      const storeSlug = `${toSlug(storeName)}-${req.userId}`;
      const upd = await pool.query(
        `UPDATE sellers
         SET store_name = $1, store_slug = $2, store_description = $3,
             contact_email = $4, contact_phone = $5, business_address = $6,
             status = 'pending', rejection_reason = NULL, updated_at = NOW()
         WHERE user_id = $7
         RETURNING *;`,
        [storeName, storeSlug, storeDescription, contactEmail, contactPhone, businessAddress, req.userId]
      );
      await logActivity(pool, {
        actorId: req.userId,
        actorRole: req.userRole,
        action: "seller_applied",
        entityType: "seller",
        entityId: upd.rows[0].id,
        details: { storeName },
      });
      await notifyAdminsOfSellerApplication(upd.rows[0]);
      return res.json(upd.rows[0]);
    }

    const storeSlug = `${toSlug(storeName)}-${req.userId}`;
    const created = await pool.query(
      `INSERT INTO sellers (user_id, store_name, store_slug, store_description, contact_email, contact_phone, business_address, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
       RETURNING *;`,
      [req.userId, storeName, storeSlug, storeDescription, contactEmail, contactPhone, businessAddress]
    );

    await logActivity(pool, {
      actorId: req.userId,
      actorRole: req.userRole,
      action: "seller_applied",
      entityType: "seller",
      entityId: created.rows[0].id,
      details: { storeName },
    });
    await notifyAdminsOfSellerApplication(created.rows[0]);

    res.status(201).json(created.rows[0]);
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ message: "Store name or slug is already taken." });
    }
    console.error("Seller apply error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/seller/me
exports.getProfile = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM sellers
       WHERE seller_user_id = $1 OR user_id = $1
       ORDER BY CASE WHEN seller_user_id = $1 THEN 0 ELSE 1 END
       LIMIT 1;`,
      [req.userId]
    );
    res.json({ seller: rows[0] || null });
  } catch (err) {
    console.error("Get seller profile error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

async function computeSellerFinancials(sellerId) {
  const salesRes = await pool.query(
    `SELECT
       COUNT(DISTINCT oi.order_id)::int AS total_orders,
       COALESCE(SUM(oi.quantity) FILTER (WHERE oi.status <> 'cancelled'), 0)::int AS items_sold,
       COALESCE(SUM(oi.line_total) FILTER (WHERE oi.status <> 'cancelled'), 0)::numeric AS gross_sales,
       COALESCE(SUM(oi.commission_amount) FILTER (WHERE oi.status <> 'cancelled'), 0)::numeric AS total_commission,
       COALESCE(SUM(oi.seller_net) FILTER (WHERE oi.status <> 'cancelled'), 0)::numeric AS net_earnings,
       COALESCE(SUM(oi.seller_net) FILTER (WHERE oi.status = 'delivered'), 0)::numeric AS eligible_earnings,
       COALESCE(SUM(oi.seller_net) FILTER (WHERE oi.status IN ('placed','confirmed','processing','packed','shipped','out_for_delivery')), 0)::numeric AS pending_settlement
     FROM order_items oi
     WHERE oi.seller_id = $1;`,
    [sellerId]
  );

  const payoutRes = await pool.query(
    `SELECT
       COALESCE(SUM(amount) FILTER (WHERE status = 'completed'), 0)::numeric AS paid_out,
       COALESCE(SUM(amount) FILTER (WHERE status IN ('requested', 'approved')), 0)::numeric AS pending_payouts
     FROM seller_payouts
     WHERE seller_id = $1;`,
    [sellerId]
  );

  const s = salesRes.rows[0];
  const p = payoutRes.rows[0];
  const eligible = Number(s.eligible_earnings);
  const paidOut = Number(p.paid_out);
  const pendingPayouts = Number(p.pending_payouts);
  const availableBalance = Math.max(0, Math.round((eligible - paidOut - pendingPayouts) * 100) / 100);

  return {
    total_orders: s.total_orders,
    items_sold: s.items_sold,
    gross_sales: Number(s.gross_sales),
    total_commission: Number(s.total_commission),
    net_earnings: Number(s.net_earnings),
    eligible_earnings: eligible,
    pending_settlement: Number(s.pending_settlement),
    paid_out: paidOut,
    pending_payouts: pendingPayouts,
    available_balance: availableBalance,
  };
}

// GET /api/seller/dashboard
exports.dashboard = async (req, res) => {
  try {
    const sellerId = req.seller.id;
    const [listingsRes, lowStockRes, financials, removedRes, dashboardProducts] = await Promise.all([
      pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'approved' AND is_active = TRUE)::int AS active_listings,
           COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_listings,
           COUNT(*) FILTER (WHERE status = 'rejected' OR status = 'correction_requested')::int AS attention_listings,
           COUNT(*)::int AS total_listings
         FROM products WHERE seller_id = $1;`,
        [sellerId]
      ),
      pool.query(
        `SELECT id, name, stock, price FROM products
         WHERE seller_id = $1 AND is_active = TRUE AND stock <= 5
         ORDER BY stock ASC LIMIT 10;`,
        [sellerId]
      ),
      computeSellerFinancials(sellerId),
      pool.query(
        "SELECT COUNT(*)::int AS removed FROM products WHERE seller_id = $1 AND COALESCE(is_deleted, FALSE) = TRUE;",
        [sellerId]
      ),
      pool.query(
        `SELECT p.id, p.name, c.name AS category, p.price, p.created_at,
                COALESCE(p.removed_at, p.deleted_at) AS deleted_at, p.is_deleted,
                COALESCE(SUM(oi.quantity) FILTER (
                  WHERE o.status <> 'cancelled' AND COALESCE(r.status, '') <> 'approved'
                ), 0)::int AS units_sold,
                COALESCE(SUM(oi.quantity * oi.unit_price) FILTER (
                  WHERE o.status <> 'cancelled' AND COALESCE(r.status, '') <> 'approved'
                ), 0)::numeric AS earned
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
         LEFT JOIN order_items oi ON oi.product_id = p.id
         LEFT JOIN orders o ON o.id = oi.order_id
         LEFT JOIN returns_refunds r ON r.order_id = o.id
         WHERE p.seller_id = $1
         GROUP BY p.id, c.name
         ORDER BY p.created_at DESC;`,
        [sellerId]
      ),
    ]);

    res.json({
      seller: req.seller,
      listings: listingsRes.rows[0],
      low_stock: lowStockRes.rows,
      financials,
      removed: removedRes.rows[0].removed,
      items: dashboardProducts.rows,
    });
  } catch (err) {
    console.error("Seller dashboard error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.listReports = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT r.*, p.name AS product_name, u.name AS reporter_name, u.email AS reporter_email,
              COALESCE(recipient.is_read, r.is_read) AS is_read,
              o.status AS order_status,
              order_items.product_names AS order_products
       FROM reports r
       LEFT JOIN products p ON p.id = r.product_id
       LEFT JOIN users u ON u.id = r.reporter_id
       LEFT JOIN report_seller_recipients recipient
         ON recipient.report_id = r.id AND recipient.seller_id = $1
       LEFT JOIN orders o ON r.target_type = 'order' AND o.id = r.target_id
       LEFT JOIN LATERAL (
         SELECT string_agg(oi.product_name, ', ' ORDER BY oi.id) AS product_names
         FROM order_items oi
         WHERE oi.order_id = r.target_id AND oi.seller_id = $1
       ) order_items ON TRUE
       WHERE r.seller_id = $1 OR recipient.seller_id = $1
       ORDER BY r.created_at DESC;`,
      [req.seller.id]
    );
    res.json(rows);
  } catch (err) {
    console.error("Seller reports error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.markReportRead = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid report." });
  }
  try {
    const recipient = await pool.query(
      `UPDATE report_seller_recipients SET is_read = TRUE
       WHERE report_id = $1 AND seller_id = $2
       RETURNING report_id AS id, is_read;`,
      [id, req.seller.id]
    );
    if (recipient.rows.length > 0) {
      await logActivity(pool, {
        actorId: req.userId,
        actorRole: "seller",
        action: "seller_report_read",
        entityType: "report",
        entityId: id,
      });
      return res.json(recipient.rows[0]);
    }

    const { rows } = await pool.query(
      `UPDATE reports SET is_read = TRUE, updated_at = NOW()
       WHERE id = $1 AND seller_id = $2
       RETURNING *;`,
      [id, req.seller.id]
    );
    if (rows.length === 0) return res.status(404).json({ message: "Report not found." });
    await logActivity(pool, {
      actorId: req.userId,
      actorRole: "seller",
      action: "seller_report_read",
      entityType: "report",
      entityId: id,
    });
    res.json(rows[0]);
  } catch (err) {
    console.error("Mark report read error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/seller/products
exports.listProducts = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT p.*, c.name AS category,
              (SELECT image_url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.display_order LIMIT 1) AS image,
              COALESCE(
                (SELECT json_agg(pi.image_url ORDER BY pi.display_order)
                 FROM product_images pi WHERE pi.product_id = p.id),
                '[]'::json
              ) AS images,
              r.id AS request_3d_id,
              r.status AS request_3d_status,
              r.admin_note AS request_3d_admin_note,
              r.requested_at AS request_3d_requested_at,
              r.updated_at AS request_3d_updated_at,
              r.published_at AS request_3d_published_at
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN LATERAL (
         SELECT id, status, admin_note, requested_at, updated_at, published_at
         FROM product_3d_requests
         WHERE product_id = p.id
         ORDER BY requested_at DESC, id DESC
         LIMIT 1
       ) r ON TRUE
       WHERE p.seller_id = $1 AND COALESCE(p.is_deleted, FALSE) = FALSE
       ORDER BY p.created_at DESC, p.id DESC;`,
      [req.seller.id]
    );
    res.json(rows);
  } catch (err) {
    console.error("Seller list products error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// POST /api/seller/products
exports.createProduct = async (req, res) => {
  const submissionId = String(req.body.submission_id || "").trim();
  if (!submissionId) {
    return res.status(400).json({ message: "A submission ID is required." });
  }
  const name = String(req.body.name || "").trim();
  const brand = String(req.body.brand || req.seller.store_name || "BuyWise Seller").trim();
  const categoryId = Number(req.body.category_id);
  const price = Number(req.body.price);
  const stock = req.body.stock !== undefined && req.body.stock !== "" ? Number(req.body.stock) : 10;
  const shortDescription = String(req.body.short_description || "").trim();
  const description = String(req.body.description || shortDescription || "").trim();
  const request3d = Boolean(req.body.request_3d);
  const sellerNote = String(req.body.seller_note || "").trim() || null;
  const model3d = String(req.body.model_3d || "").trim() || null;
  const images = Array.isArray(req.body.images) ? req.body.images.map((u) => String(u).trim()).filter(Boolean).slice(0, 6) : [];
  const specs = Array.isArray(req.body.specifications) ? req.body.specifications : [];

  if (name.length < 3) {
    return res.status(400).json({ message: "Product name must be at least 3 characters." });
  }
  if (!Number.isInteger(categoryId) || categoryId <= 0) {
    return res.status(400).json({ message: "Valid category is required." });
  }
  if (!Number.isFinite(price) || price <= 0) {
    return res.status(400).json({ message: "Price must be greater than 0." });
  }
  if (!Number.isInteger(stock) || stock < 0) {
    return res.status(400).json({ message: "Stock must be 0 or greater." });
  }
  if (images.length === 0) {
    return res.status(400).json({ message: "At least 1 product image is required (up to 6)." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const existingSubmission = await client.query(
      "SELECT * FROM products WHERE submission_id = $1;",
      [submissionId]
    );
    if (existingSubmission.rows.length > 0) {
      if (existingSubmission.rows[0].seller_id !== req.seller.id) {
        await client.query("ROLLBACK");
        return res.status(409).json({ message: "This submission ID belongs to another seller." });
      }
      await client.query("COMMIT");
      return res.status(200).json({
        ...existingSubmission.rows[0],
        images,
        idempotent: true,
      });
    }

    const cat = await client.query("SELECT id FROM categories WHERE id = $1 AND is_active = TRUE;", [categoryId]);
    if (cat.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: "Selected category does not exist." });
    }

    const inserted = await client.query(
      `INSERT INTO products
         (submission_id, name, brand, category_id, price, stock, short_description, description, model_3d, seller_id, status, is_active, is_deleted)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pending',TRUE,FALSE)
       RETURNING *;`,
      [submissionId, name, brand, categoryId, price, stock, shortDescription, description, model3d, req.seller.id]
    );
    const productId = inserted.rows[0].id;

    for (let i = 0; i < images.length; i++) {
      await client.query(
        "INSERT INTO product_images (product_id, image_url, display_order) VALUES ($1, $2, $3);",
        [productId, images[i], i + 1]
      );
    }

    for (const sp of specs) {
      const k = String(sp.specification_name || "").trim();
      const v = String(sp.specification_value || "").trim();
      if (k && v) {
        await client.query(
          "INSERT INTO product_specifications (product_id, specification_name, specification_value) VALUES ($1, $2, $3);",
          [productId, k, v]
        );
      }
    }

    let created3dRequest = null;
    if (request3d) {
      const reqRes = await client.query(
        `INSERT INTO product_3d_requests (product_id, seller_id, status, seller_note)
         VALUES ($1, $2, 'requested', $3)
         RETURNING *;`,
        [productId, req.seller.id, sellerNote]
      );
      created3dRequest = reqRes.rows[0];
    }

    await client.query(
      `INSERT INTO inventory_movements (product_id, seller_id, change_amount, previous_stock, new_stock, reason, created_by)
       VALUES ($1, $2, $3, 0, $3, 'initial_listing', $4);`,
      [productId, req.seller.id, stock, req.userId]
    );

    await logActivity(client, {
      actorId: req.userId,
      actorRole: "seller",
      action: "product_created",
      entityType: "product",
      entityId: productId,
      details: { name, price, stock, request_3d: request3d },
    });

    await client.query("COMMIT");
    res.status(201).json({
      ...inserted.rows[0],
      images,
      request_3d_id: created3dRequest?.id || null,
      request_3d_status: created3dRequest?.status || null,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    if (err.code === "23505" && submissionId) {
      try {
        const existing = await pool.query(
          "SELECT * FROM products WHERE submission_id = $1;",
          [submissionId]
        );
        if (existing.rows.length > 0 && existing.rows[0].seller_id === req.seller.id) {
          return res.status(200).json({
            ...existing.rows[0],
            images,
            idempotent: true,
          });
        }
      } catch (lookupError) {
        console.error("Submission lookup error:", lookupError);
      }
    }
    console.error("Create product error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

// PUT /api/seller/products/:id
exports.updateProduct = async (req, res) => {
  const productId = Number(req.params.id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ message: "Invalid product." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query(
      "SELECT * FROM products WHERE id = $1 AND COALESCE(is_deleted, FALSE) = FALSE FOR UPDATE;",
      [productId]
    );
    if (existing.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Product not found." });
    }
    const cur = existing.rows[0];
    if (cur.seller_id !== req.seller.id) {
      await client.query("ROLLBACK");
      return res.status(403).json({ message: "You do not own this product." });
    }

    const name = req.body.name !== undefined ? String(req.body.name).trim() : cur.name;
    const brand = req.body.brand !== undefined ? String(req.body.brand).trim() : cur.brand;
    const categoryId = req.body.category_id !== undefined ? Number(req.body.category_id) : cur.category_id;
    const price = req.body.price !== undefined ? Number(req.body.price) : Number(cur.price);
    const stock = req.body.stock !== undefined ? Number(req.body.stock) : cur.stock;
    const shortDescription = req.body.short_description !== undefined ? String(req.body.short_description).trim() : cur.short_description;
    const description = req.body.description !== undefined ? String(req.body.description).trim() : cur.description;
    // Sellers cannot attach or overwrite the final 3D model URL directly; only admins publish 3D models.
    const model3d = cur.model_3d;

    if (!Number.isFinite(price) || price <= 0 || !Number.isInteger(stock) || stock < 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: "Invalid price or stock." });
    }

    // If product was rejected/correction_requested and seller edits it, resubmit for moderation
    const nextStatus = ["rejected", "correction_requested"].includes(cur.status) ? "pending" : cur.status;

    const updated = await client.query(
      `UPDATE products
       SET name = $1, brand = $2, category_id = $3, price = $4, stock = $5,
           short_description = $6, description = $7, model_3d = $8,
           status = $9::varchar, rejection_reason = CASE WHEN $9::text = 'pending' THEN NULL ELSE rejection_reason END,
           updated_at = NOW()
       WHERE id = $10 AND seller_id = $11
       RETURNING *;`,
      [name, brand, categoryId, price, stock, shortDescription, description, model3d, nextStatus, productId, req.seller.id]
    );

    if (Array.isArray(req.body.images)) {
      const imgs = req.body.images.map((u) => String(u).trim()).filter(Boolean).slice(0, 6);
      if (imgs.length > 0) {
        await client.query("DELETE FROM product_images WHERE product_id = $1;", [productId]);
        for (let i = 0; i < imgs.length; i++) {
          await client.query(
            "INSERT INTO product_images (product_id, image_url, display_order) VALUES ($1, $2, $3);",
            [productId, imgs[i], i + 1]
          );
        }
      }
    }

    if (Array.isArray(req.body.specifications)) {
      await client.query("DELETE FROM product_specifications WHERE product_id = $1;", [productId]);
      for (const sp of req.body.specifications) {
        const k = String(sp.specification_name || "").trim();
        const v = String(sp.specification_value || "").trim();
        if (k && v) {
          await client.query(
            "INSERT INTO product_specifications (product_id, specification_name, specification_value) VALUES ($1, $2, $3);",
            [productId, k, v]
          );
        }
      }
    }

    if (stock !== cur.stock) {
      await client.query(
        `INSERT INTO inventory_movements (product_id, seller_id, change_amount, previous_stock, new_stock, reason, created_by)
         VALUES ($1, $2, $3, $4, $5, 'seller_adjustment', $6);`,
        [productId, req.seller.id, stock - cur.stock, cur.stock, stock, req.userId]
      );
    }

    await logActivity(client, {
      actorId: req.userId,
      actorRole: "seller",
      action: "product_updated",
      entityType: "product",
      entityId: productId,
    });

    await client.query("COMMIT");
    res.json(updated.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Update product error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

// PATCH /api/seller/products/:id/toggle
exports.toggleProduct = async (req, res) => {
  const productId = Number(req.params.id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ message: "Invalid product." });
  }
  try {
    const upd = await pool.query(
      "UPDATE products SET is_active = NOT is_active, updated_at = NOW() WHERE id = $1 AND seller_id = $2 RETURNING *;",
      [productId, req.seller.id]
    );
    if (upd.rows.length === 0) {
      return res.status(404).json({ message: "Product not found." });
    }
    await logActivity(pool, {
      actorId: req.userId,
      actorRole: "seller",
      action: upd.rows[0].is_active ? "product_activated" : "product_deactivated",
      entityType: "product",
      entityId: productId,
      details: { name: upd.rows[0].name },
    });
    res.json(upd.rows[0]);
  } catch (err) {
    console.error("Toggle product error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/seller/orders
exports.listOrders = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT oi.*, o.status AS order_status, o.payment_method, o.payment_status,
              o.ship_receiver_name, o.ship_phone, o.ship_address, o.created_at AS order_created_at,
              confirmation.expires_at AS cod_code_expires_at,
              confirmation.last_issued_at AS cod_code_issued_at,
              confirmation.driver_confirmed_at AS cod_driver_confirmed_at,
              driver.username AS cod_driver_confirmed_by,
              confirmation.failed_attempts AS cod_failed_attempts,
              collection.note AS cod_collection_report,
              collection.created_at AS cod_collection_reported_at
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       LEFT JOIN cod_delivery_confirmations confirmation ON confirmation.order_item_id = oi.id
       LEFT JOIN users driver ON driver.id = confirmation.driver_confirmed_by
       LEFT JOIN LATERAL (
         SELECT h.note, h.created_at
         FROM order_status_history h
         WHERE h.order_item_id = oi.id AND h.status = 'payment_reported'
         ORDER BY h.created_at DESC, h.id DESC
         LIMIT 1
       ) collection ON TRUE
       WHERE oi.seller_id = $1
       ORDER BY o.created_at DESC, oi.id DESC;`,
      [req.seller.id]
    );
    res.json(rows);
  } catch (err) {
    console.error("Seller orders error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/seller/receipts
exports.listCodReceipts = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT oi.id AS order_item_id, oi.order_id, oi.product_name, oi.quantity,
              oi.line_total, oi.status AS item_status, o.created_at AS order_created_at,
              o.status AS order_status, o.payment_method, o.payment_status,
              o.ship_receiver_name, o.ship_phone, confirmation.expires_at AS code_expires_at,
              confirmation.last_issued_at AS code_issued_at,
              confirmation.failed_attempts, confirmation.driver_confirmed_at,
              driver.username AS driver_confirmed_by,
              COALESCE(
                (
                  SELECT json_agg(json_build_object(
                    'status', h.status, 'note', h.note, 'created_at', h.created_at
                  ) ORDER BY h.created_at ASC, h.id ASC)
                  FROM order_status_history h
                  WHERE h.order_item_id = oi.id
                    AND h.status IN (
                      'cod_pin_issued',
                      'cod_driver_handoff_confirmed',
                      'delivery_overdue_alert'
                    )
                ),
                '[]'
              ) AS handoff_history
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       LEFT JOIN cod_delivery_confirmations confirmation ON confirmation.order_item_id = oi.id
       LEFT JOIN users driver ON driver.id = confirmation.driver_confirmed_by
       WHERE oi.seller_id = $1
       ORDER BY o.created_at DESC, oi.id DESC;`,
      [req.seller.id]
    );
    res.json(rows);
  } catch (err) {
    console.error("Seller COD receipts error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// PATCH /api/seller/orders/:orderItemId/status
exports.updateOrderItemStatus = async (req, res) => {
  const itemId = Number(req.params.orderItemId);
  const nextStatus = String(req.body.status || "").trim().toLowerCase();
  if (!Number.isInteger(itemId) || itemId <= 0) {
    return res.status(400).json({ message: "Invalid order item." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query(
      `SELECT oi.*, o.user_id AS customer_id
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE oi.id = $1 AND oi.seller_id = $2
       FOR UPDATE;`,
      [itemId, req.seller.id]
    );
    if (found.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Order item not found." });
    }
    const item = found.rows[0];
    const allowed = VALID_ITEM_TRANSITIONS[item.status] || [];
    if (!allowed.includes(nextStatus)) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        message: `Cannot transition item from '${item.status}' to '${nextStatus}'.`,
      });
    }

    const upd = await client.query(
      "UPDATE order_items SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *;",
      [nextStatus, itemId]
    );

    // Sync parent order status if all non-cancelled items have reached at least this stage
    const allItems = await client.query(
      "SELECT status FROM order_items WHERE order_id = $1 AND status <> 'cancelled';",
      [item.order_id]
    );
    const stageOrder = ["placed", "confirmed", "processing", "packed", "shipped", "out_for_delivery", "delivered"];
    const minStageIdx = Math.min(
      ...allItems.rows.map((r) => {
        const idx = stageOrder.indexOf(r.status);
        return idx === -1 ? 0 : idx;
      })
    );
    const syncedOrderStatus = stageOrder[minStageIdx] || nextStatus;

    await client.query(
      `UPDATE orders
       SET status = $1,
           updated_at = NOW()
       WHERE id = $2;`,
      [syncedOrderStatus, item.order_id]
    );

    await client.query(
      "INSERT INTO order_status_history (order_id, order_item_id, status, note, changed_by) VALUES ($1, $2, $3, $4, $5);",
      [item.order_id, itemId, nextStatus, `Seller updated '${item.product_name}' to ${nextStatus}.`, req.userId]
    );

    await createNotification(client, {
      userId: item.customer_id,
      title: `Order #${item.order_id} Update`,
      message: `${item.product_name} is now ${nextStatus}.`,
      type: "order",
      link: `/orders/${item.order_id}`,
    });

    await logActivity(client, {
      actorId: req.userId,
      actorRole: "seller",
      action: "seller_order_item_status_updated",
      entityType: "order",
      entityId: item.order_id,
      details: {
        orderItemId: itemId,
        productName: item.product_name,
        fromStatus: item.status,
        toStatus: nextStatus,
      },
    });
    await client.query("COMMIT");
    res.json(upd.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Seller update order status error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

// GET /api/seller/inventory
exports.inventoryHistory = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT im.*, p.name AS product_name
       FROM inventory_movements im
       JOIN products p ON p.id = im.product_id
       WHERE im.seller_id = $1
       ORDER BY im.created_at DESC
       LIMIT 100;`,
      [req.seller.id]
    );
    res.json(rows);
  } catch (err) {
    console.error("Inventory history error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/seller/payouts
exports.listPayouts = async (req, res) => {
  try {
    const [financials, payouts] = await Promise.all([
      computeSellerFinancials(req.seller.id),
      pool.query(
        "SELECT * FROM seller_payouts WHERE seller_id = $1 ORDER BY created_at DESC;",
        [req.seller.id]
      ),
    ]);
    res.json({ financials, payouts: payouts.rows });
  } catch (err) {
    console.error("Seller payouts error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// POST /api/seller/payouts
exports.requestPayout = async (req, res) => {
  const amount = Number(req.body.amount);
  const paymentMethod = String(req.body.payment_method || "Bank Transfer").trim();
  const accountDetails = String(req.body.account_details || "").trim();

  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ message: "Enter a valid payout amount." });
  }
  if (accountDetails.length < 4) {
    return res.status(400).json({ message: "Please provide payout account details." });
  }

  try {
    const financials = await computeSellerFinancials(req.seller.id);
    if (amount > financials.available_balance) {
      return res.status(409).json({
        message: `Requested amount exceeds available balance (NPR ${financials.available_balance}).`,
      });
    }

    const created = await pool.query(
      `INSERT INTO seller_payouts (seller_id, amount, payment_method, account_details, status)
       VALUES ($1, $2, $3, $4, 'requested')
       RETURNING *;`,
      [req.seller.id, amount, paymentMethod, accountDetails]
    );

    await logActivity(pool, {
      actorId: req.userId,
      actorRole: "seller",
      action: "payout_requested",
      entityType: "seller_payout",
      entityId: created.rows[0].id,
      details: { amount, paymentMethod },
    });

    res.status(201).json(created.rows[0]);
  } catch (err) {
    console.error("Request payout error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// DELETE /api/seller/products/:id
exports.deleteProduct = async (req, res) => {
  const productId = Number(req.params.id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ message: "Invalid product." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query(
      "SELECT id, seller_id, name FROM products WHERE id = $1 AND COALESCE(is_deleted, FALSE) = FALSE FOR UPDATE;",
      [productId]
    );
    if (existing.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Product not found." });
    }
    if (existing.rows[0].seller_id !== req.seller.id) {
      await client.query("ROLLBACK");
      return res.status(403).json({ message: "You do not own this product." });
    }

    const orderRef = await client.query(
      "SELECT 1 FROM order_items WHERE product_id = $1 LIMIT 1;",
      [productId]
    );

    // Always soft-delete if referenced by order_items to preserve historical order integrity
    let mode = "deleted";
    if (orderRef.rows.length > 0) {
      await client.query(
        `UPDATE products
         SET is_deleted = TRUE, is_active = FALSE,
             deleted_at = NOW(), removed_at = NOW(), updated_at = NOW()
         WHERE id = $1;`,
        [productId]
      );
      await client.query("DELETE FROM cart_items WHERE product_id = $1;", [productId]);
      mode = "archived";
    } else {
      await client.query("DELETE FROM cart_items WHERE product_id = $1;", [productId]);
      await client.query("DELETE FROM wishlist WHERE product_id = $1;", [productId]);
      await client.query("DELETE FROM products WHERE id = $1;", [productId]);
    }

    await logActivity(client, {
      actorId: req.userId,
      actorRole: "seller",
      action: mode === "archived" ? "product_archived" : "product_deleted",
      entityType: "product",
      entityId: productId,
      details: { name: existing.rows[0].name, mode },
    });

    await client.query("COMMIT");
    res.json({ message: mode === "archived" ? "Product archived (preserved in order history)." : "Product removed.", mode, id: productId });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Delete product error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

// POST /api/seller/products/:id/3d-request
exports.request3dModel = async (req, res) => {
  const productId = Number(req.params.id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ message: "Invalid product." });
  }
  const sellerNote = String(req.body?.seller_note || "").trim() || null;

  try {
    const prod = await pool.query(
      "SELECT id, seller_id, name FROM products WHERE id = $1 AND COALESCE(is_deleted, FALSE) = FALSE;",
      [productId]
    );
    if (prod.rows.length === 0) {
      return res.status(404).json({ message: "Product not found." });
    }
    if (prod.rows[0].seller_id !== req.seller.id) {
      return res.status(403).json({ message: "You do not own this product." });
    }

    const activeReq = await pool.query(
      `SELECT id, status FROM product_3d_requests
       WHERE product_id = $1 AND status IN ('requested', 'in_review', 'in_progress', 'ready')
       LIMIT 1;`,
      [productId]
    );
    if (activeReq.rows.length > 0) {
      return res.status(409).json({ message: `A 3D request is already ${activeReq.rows[0].status}.` });
    }

    const inserted = await pool.query(
      `INSERT INTO product_3d_requests (product_id, seller_id, status, seller_note)
       VALUES ($1, $2, 'requested', $3)
       RETURNING *;`,
      [productId, req.seller.id, sellerNote]
    );

    await logActivity(pool, {
      actorId: req.userId,
      actorRole: "seller",
      action: "3d_model_requested",
      entityType: "product_3d_request",
      entityId: inserted.rows[0].id,
      details: { productId },
    });

    res.status(201).json(inserted.rows[0]);
  } catch (err) {
    console.error("Request 3D model error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/seller/3d-requests
exports.list3dRequests = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT r.*, p.name AS product_name,
              (SELECT image_url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.display_order LIMIT 1) AS product_image
       FROM product_3d_requests r
       JOIN products p ON p.id = r.product_id
       WHERE r.seller_id = $1 AND COALESCE(p.is_deleted, FALSE) = FALSE
       ORDER BY r.requested_at DESC, r.id DESC;`,
      [req.seller.id]
    );
    res.json(rows);
  } catch (err) {
    console.error("List seller 3D requests error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

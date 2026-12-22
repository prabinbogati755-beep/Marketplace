const pool = require("../config/db");
const { logAudit, createNotification } = require("../utils/logger");
const { sendNotificationEmail } = require("../utils/mailer");
const { createSellerLogin } = require("../utils/sellerAccount");

// GET /api/admin/overview
exports.overview = async (req, res) => {
  try {
    const [users, sellers, products, orders, reports, returns, payouts] = await Promise.all([
      pool.query("SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'active')::int AS active FROM users;"),
      pool.query("SELECT COUNT(*) FILTER (WHERE status = 'approved')::int AS approved, COUNT(*) FILTER (WHERE status = 'pending')::int AS pending FROM sellers;"),
      pool.query("SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'pending')::int AS pending, COUNT(*) FILTER (WHERE status = 'approved' AND is_active = TRUE)::int AS active FROM products;"),
      pool.query("SELECT COUNT(*)::int AS total, COALESCE(SUM(total) FILTER (WHERE status <> 'cancelled'), 0)::numeric AS gross_revenue FROM orders;"),
      pool.query("SELECT COUNT(*) FILTER (WHERE status = 'open')::int AS open FROM reports;"),
      pool.query("SELECT COUNT(*) FILTER (WHERE status = 'requested')::int AS pending FROM returns_refunds;"),
      pool.query("SELECT COUNT(*) FILTER (WHERE status IN ('requested','approved'))::int AS pending FROM seller_payouts;"),
    ]);

    res.json({
      users: users.rows[0],
      sellers: sellers.rows[0],
      products: products.rows[0],
      orders: {
        total: orders.rows[0].total,
        gross_revenue: Number(orders.rows[0].gross_revenue),
      },
      open_reports: reports.rows[0].open,
      pending_returns: returns.rows[0].pending,
      pending_payouts: payouts.rows[0].pending,
    });
  } catch (err) {
    console.error("Admin overview error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/admin/users
exports.listUsers = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();
    const role = String(req.query.role || "").trim().toLowerCase();
    const params = [];
    const where = [];
    if (search) {
      params.push(`%${search}%`);
      where.push(`(name ILIKE $${params.length} OR username ILIKE $${params.length} OR COALESCE(email,'') ILIKE $${params.length} OR COALESCE(phone,'') ILIKE $${params.length})`);
    }
    if (role && ["customer", "seller", "admin"].includes(role)) {
      params.push(role);
      where.push(`role = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    if (req.query.paginated === "1") {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 15));
      const offset = (page - 1) * limit;
      const countRes = await pool.query(`SELECT COUNT(*)::int AS total FROM users ${whereSql};`, params);
      const listRes = await pool.query(
        `SELECT id, name, username, email, phone, avatar_url, role, status, created_at
         FROM users ${whereSql}
         ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2};`,
        [...params, limit, offset]
      );
      return res.json({
        users: listRes.rows,
        total: countRes.rows[0].total,
        page,
        limit,
      });
    }

    const { rows } = await pool.query(
      `SELECT id, name, username, email, phone, avatar_url, role, status, created_at
       FROM users ${whereSql}
       ORDER BY created_at DESC LIMIT 200;`,
      params
    );
    res.json(rows);
  } catch (err) {
    console.error("Admin list users error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/admin/users/:id
exports.getUserById = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid user ID." });
  }
  try {
    const { rows } = await pool.query(
      `SELECT u.id, u.name, u.username, u.email, u.phone, u.avatar_url, u.role, u.status, u.created_at, u.updated_at,
              s.id AS seller_id, s.store_name, s.status AS seller_status
       FROM users u
       LEFT JOIN sellers s ON s.user_id = u.id
       WHERE u.id = $1;`,
      [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: "User not found." });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error("Admin get user error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// PATCH /api/admin/users/:id/status
exports.updateUserStatus = async (req, res) => {
  const id = Number(req.params.id);
  const status = req.body.status === "suspended" ? "suspended" : "active";
  const reason = String(req.body.reason || "").trim() || null;
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid user." });
  if (id === req.userId) return res.status(400).json({ message: "You cannot suspend your own account." });

  try {
    const upd = await pool.query(
      "UPDATE users SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING id, name, username, email, role, status;",
      [status, id]
    );
    if (upd.rows.length === 0) return res.status(404).json({ message: "User not found." });

    await logAudit(pool, {
      adminId: req.userId,
      action: `user_${status}`,
      targetType: "user",
      targetId: id,
      reason,
    });

    res.json(upd.rows[0]);
  } catch (err) {
    console.error("Admin update user status error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/admin/sellers
exports.listSellers = async (req, res) => {
  try {
    const status = String(req.query.status || "").trim();
    const params = [];
    let where = "";
    if (status) {
      params.push(status);
      where = "WHERE s.status = $1";
    }
    const { rows } = await pool.query(
      `SELECT s.*, u.username, u.email AS user_email, u.status AS user_status,
              seller_user.username AS seller_login_id,
              (seller_user.id IS NOT NULL AND seller_user.password_hash IS NULL) AS password_setup_pending
       FROM sellers s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN users seller_user ON seller_user.id = s.seller_user_id
       ${where}
       ORDER BY s.created_at DESC;`,
      params
    );
    res.json(rows);
  } catch (err) {
    console.error("Admin list sellers error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// PATCH /api/admin/sellers/:id/review
exports.reviewSeller = async (req, res) => {
  const id = Number(req.params.id);
  const action = String(req.body.action || "").trim().toLowerCase();
  const reason = String(req.body.reason || "").trim() || null;

  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid seller." });
  const map = {
    approve: "approved",
    reject: "rejected",
    suspend: "suspended",
    reactivate: "approved",
  };
  const nextStatus = map[action];
  if (!nextStatus) return res.status(400).json({ message: "Invalid action." });
  if (action === "reject" && !reason) {
    return res.status(400).json({ message: "Rejection reason is required." });
  }

  const client = await pool.connect();
  let emailJob = null;
  let sellerLoginId = null;
  let sellerLoginUserId = null;
  let updatedSeller = null;
  try {
    await client.query("BEGIN");
    const existing = await client.query(
      `SELECT s.*, u.name AS customer_name, u.username AS customer_username,
              u.email AS customer_email, u.avatar_url AS customer_avatar
       FROM sellers s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = $1
       FOR UPDATE OF s, u;`,
      [id]
    );
    if (!existing.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Seller not found." });
    }

    const application = existing.rows[0];
    if (
      nextStatus === "approved" &&
      application.status === "pending" &&
      !application.seller_user_id
    ) {
      const sellerLogin = await createSellerLogin(client, {
        id: application.user_id,
        username: application.customer_username,
        name: application.customer_name,
        avatar_url: application.customer_avatar,
      });
      sellerLoginId = sellerLogin.username;
      sellerLoginUserId = sellerLogin.id;
    } else if (action === "reject") {
      emailJob = {
        type: "rejection",
        to: application.customer_email || application.contact_email,
        customerName: application.customer_name,
        storeName: application.store_name,
        reason,
      };
    }

    const upd = await client.query(
      `UPDATE sellers
       SET status = $1::varchar,
           rejection_reason = $2,
           seller_user_id = COALESCE($3, seller_user_id),
           approved_by = CASE WHEN $1::text = 'approved' THEN $4 ELSE approved_by END,
           approved_at = CASE WHEN $1::text = 'approved' THEN COALESCE(approved_at, NOW()) ELSE approved_at END,
           updated_at = NOW()
       WHERE id = $5
       RETURNING *;`,
      [
        nextStatus,
        action === "reject" || action === "suspend" ? reason : null,
        sellerLoginUserId,
        req.userId,
        id,
      ]
    );
    updatedSeller = upd.rows[0];

    await createNotification(client, {
      userId: application.user_id,
      title: `Seller Application ${nextStatus.toUpperCase()}`,
      message:
        nextStatus === "approved"
          ? `Your store '${application.store_name}' is approved. Log in to your customer account, open Become Seller, and set your seller password.`
          : `Your store '${application.store_name}' status is now ${nextStatus}.${reason ? ` Reason: ${reason}` : ""}`,
      type: "seller",
      link: "/home",
    });

    await logAudit(client, {
      adminId: req.userId,
      action: `seller_${action}`,
      targetType: "seller",
      targetId: id,
      reason,
    });

    await client.query("COMMIT");
    let emailNotification = null;
    if (emailJob?.type === "rejection" && emailJob.to) {
      emailNotification = await sendNotificationEmail({
        to: emailJob.to,
        subject: `BuyWise seller application update: ${emailJob.storeName}`,
        text: `Hello ${emailJob.customerName || "there"},\n\nYour application for "${emailJob.storeName}" was not approved.${emailJob.reason ? `\n\nReason: ${emailJob.reason}` : ""}\n\nYou may contact BuyWise support if you have questions.`,
      });
    }
    res.json({
      ...updatedSeller,
      seller_login_id: sellerLoginId || undefined,
      email_notification: emailNotification,
    });
  } catch (err) {
    await client.query("ROLLBACK").catch((rollbackError) => {
      console.error("Admin seller review rollback error:", rollbackError.message);
    });
    console.error("Admin review seller error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

// PATCH /api/admin/sellers/:id/commission
exports.updateSellerCommission = async (req, res) => {
  const id = Number(req.params.id);
  const rate = Number(req.body.commission_rate);
  if (!Number.isInteger(id) || id <= 0 || !Number.isFinite(rate) || rate < 0 || rate > 50) {
    return res.status(400).json({ message: "Commission rate must be between 0 and 50%." });
  }
  try {
    const upd = await pool.query(
      "UPDATE sellers SET commission_rate = $1, updated_at = NOW() WHERE id = $2 RETURNING *;",
      [rate, id]
    );
    if (upd.rows.length === 0) return res.status(404).json({ message: "Seller not found." });
    await logAudit(pool, {
      adminId: req.userId,
      action: "update_seller_commission",
      targetType: "seller",
      targetId: id,
      metadata: { commission_rate: rate },
    });
    res.json(upd.rows[0]);
  } catch (err) {
    console.error("Update seller commission error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/admin/products
exports.listProducts = async (req, res) => {
  try {
    const status = String(req.query.status || "").trim();
    const params = [];
    const where = ["COALESCE(p.is_deleted, FALSE) = FALSE"];
    if (status) {
      params.push(status);
      where.push(`p.status = $${params.length}`);
    }
    const whereSql = `WHERE ${where.join(" AND ")}`;
    const { rows } = await pool.query(
      `SELECT p.*, c.name AS category, s.store_name AS seller_name,
              (SELECT image_url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.display_order LIMIT 1) AS image
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN sellers s ON s.id = p.seller_id
       ${whereSql}
       ORDER BY p.created_at DESC, p.id DESC;`,
      params
    );
    res.json(rows);
  } catch (err) {
    console.error("Admin list products error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// PATCH /api/admin/products/:id/moderate
exports.moderateProduct = async (req, res) => {
  const id = Number(req.params.id);
  const action = String(req.body.action || "").trim().toLowerCase();
  const reason = String(req.body.reason || "").trim() || null;
  const categoryId = req.body.category_id !== undefined ? Number(req.body.category_id) : null;

  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid product." });

  const statusMap = {
    approve: "approved",
    reject: "rejected",
    request_correction: "correction_requested",
    suspend: "suspended",
  };

  try {
    const existing = await pool.query(
      `SELECT p.*, s.user_id AS seller_user_id
       FROM products p
       LEFT JOIN sellers s ON s.id = p.seller_id
       WHERE p.id = $1;`,
      [id]
    );
    if (existing.rows.length === 0) return res.status(404).json({ message: "Product not found." });
    const prod = existing.rows[0];

    let nextStatus = prod.status;
    let nextActive = prod.is_active;
    if (action && statusMap[action]) {
      nextStatus = statusMap[action];
      if (action === "approve") nextActive = true;
      if (action === "suspend") nextActive = false;
      if ((action === "reject" || action === "request_correction") && !reason) {
        return res.status(400).json({ message: "A reason is required for rejection or correction requests." });
      }
    }

    const nextCatId = Number.isInteger(categoryId) && categoryId > 0 ? categoryId : prod.category_id;
    const upd = await pool.query(
      `UPDATE products
       SET status = $1,
           is_active = $2,
           category_id = $3,
           rejection_reason = $4,
           updated_at = NOW()
       WHERE id = $5
       RETURNING *;`,
      [
        nextStatus,
        nextActive,
        nextCatId,
        action === "approve" ? null : reason || prod.rejection_reason,
        id,
      ]
    );

    if (prod.seller_user_id && action) {
      await createNotification(pool, {
        userId: prod.seller_user_id,
        title: `Product Moderation: ${prod.name}`,
        message: `Status changed to ${nextStatus}.${reason ? ` Note: ${reason}` : ""}`,
        type: "moderation",
        link: "/seller",
      });
      if ((action === "reject" || action === "request_correction") && reason) {
        await pool.query(
          `INSERT INTO reports (target_type, target_id, reason, description, seller_id, product_id, title, source)
           VALUES ('product', $1, $2, $3, $4, $1, $5, 'admin');`,
          [id, `${action === "reject" ? "Product rejected" : "Product correction requested"}: ${prod.name}`, reason, prod.seller_id, `${prod.name} - ${action === "reject" ? "Rejected" : "Correction requested"}`]
        );
      }
    }

    await logAudit(pool, {
      adminId: req.userId,
      action: action ? `product_${action}` : "product_reassign_category",
      targetType: "product",
      targetId: id,
      reason,
      metadata: { category_id: nextCatId, status: nextStatus },
    });

    res.json(upd.rows[0]);
  } catch (err) {
    console.error("Moderate product error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/admin/orders
exports.listOrders = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT o.*, u.username, u.email AS customer_email,
              COALESCE(
                json_agg(
                  json_build_object(
                    'id', i.id, 'product_id', i.product_id, 'product_name', i.product_name,
                    'quantity', i.quantity, 'line_total', i.line_total, 'status', i.status,
                    'seller_name', COALESCE(s.store_name, 'BuyWise Direct')
                  )
                ) FILTER (WHERE i.id IS NOT NULL), '[]'
              ) AS items
       FROM orders o
       JOIN users u ON u.id = o.user_id
       LEFT JOIN order_items i ON i.order_id = o.id
       LEFT JOIN sellers s ON s.id = i.seller_id
       GROUP BY o.id, u.username, u.email
       ORDER BY o.created_at DESC
       LIMIT 200;`
    );
    res.json(rows);
  } catch (err) {
    console.error("Admin list orders error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// PATCH /api/admin/orders/:id/status
exports.updateOrderStatus = async (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body.status || "").trim().toLowerCase();
  const note = String(req.body.note || "").trim() || `Admin updated status to ${status}.`;
  const valid = ["placed", "confirmed", "processing", "packed", "shipped", "delivered", "cancelled", "returned", "refunded"];
  if (!Number.isInteger(id) || id <= 0 || !valid.includes(status)) {
    return res.status(400).json({ message: "Invalid order or status." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const upd = await client.query(
      `UPDATE orders
       SET status = $1,
           payment_status = CASE WHEN $1 = 'refunded' THEN 'refunded'
                                 ELSE payment_status END,
           updated_at = NOW()
       WHERE id = $2
       RETURNING *;`,
      [status, id]
    );
    if (upd.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Order not found." });
    }
    await client.query("UPDATE order_items SET status = $1, updated_at = NOW() WHERE order_id = $2;", [status, id]);
    await client.query(
      "INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES ($1, $2, $3, $4);",
      [id, status, note, req.userId]
    );
    await createNotification(client, {
      userId: upd.rows[0].user_id,
      title: `Order #${id} ${status.toUpperCase()}`,
      message: note,
      type: "order",
      link: `/orders/${id}`,
    });
    await logAudit(client, {
      adminId: req.userId,
      action: "order_status_updated",
      targetType: "order",
      targetId: id,
      reason: note,
      metadata: { status },
    });
    await client.query("COMMIT");
    res.json(upd.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Admin update order status error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

// PATCH /api/admin/orders/:id/payment-status
exports.updatePaymentStatus = async (req, res) => {
  const id = Number(req.params.id);
  const paymentStatus = String(req.body.payment_status || "").trim().toLowerCase();
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid order." });
  }
  if (!["pending", "collected", "refunded"].includes(paymentStatus)) {
    return res.status(400).json({ message: "Invalid COD payment status." });
  }

  try {
    const result = await pool.query(
      `UPDATE orders
       SET payment_status = $1, updated_at = NOW()
       WHERE id = $2 AND payment_method = 'cash_on_delivery'
       RETURNING *;`,
      [paymentStatus, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "COD order not found." });
    }
    await logAudit(pool, {
      adminId: req.userId,
      action: "cod_payment_status_updated",
      targetType: "order",
      targetId: id,
      metadata: { paymentStatus },
    });
    res.json(result.rows[0]);
  } catch (err) {
    console.error("Update COD payment status error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/admin/returns
exports.listReturns = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT r.*, u.username, o.total AS order_total, o.status AS order_status
       FROM returns_refunds r
       JOIN users u ON u.id = r.user_id
       JOIN orders o ON o.id = r.order_id
       ORDER BY r.created_at DESC;`
    );
    res.json(rows);
  } catch (err) {
    console.error("Admin list returns error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// PATCH /api/admin/returns/:id
exports.processReturn = async (req, res) => {
  const id = Number(req.params.id);
  const status = ["approved", "rejected", "refunded"].includes(req.body.status) ? req.body.status : null;
  const adminNote = String(req.body.admin_note || "").trim() || null;
  if (!Number.isInteger(id) || id <= 0 || !status) {
    return res.status(400).json({ message: "Invalid return request or status." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const upd = await client.query(
      `UPDATE returns_refunds
       SET status = $1, admin_note = $2, processed_by = $3, processed_at = NOW(), updated_at = NOW()
       WHERE id = $4
       RETURNING *;`,
      [status, adminNote, req.userId, id]
    );
    if (upd.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Return request not found." });
    }
    const ret = upd.rows[0];
    if (status === "refunded" || status === "approved") {
      const orderStatus = status === "refunded" ? "refunded" : "returned";
      await client.query(
        "UPDATE orders SET status = $1, payment_status = CASE WHEN $1 = 'refunded' THEN 'refunded' ELSE payment_status END, updated_at = NOW() WHERE id = $2;",
        [orderStatus, ret.order_id]
      );
      await client.query(
        "INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES ($1, $2, $3, $4);",
        [ret.order_id, orderStatus, adminNote || `Return/refund ${status}.`, req.userId]
      );
    }
    await createNotification(client, {
      userId: ret.user_id,
      title: `Return/Refund #${ret.id} ${status.toUpperCase()}`,
      message: adminNote || `Your request for Order #${ret.order_id} has been ${status}.`,
      type: "return",
      link: `/orders/${ret.order_id}`,
    });
    await logAudit(client, {
      adminId: req.userId,
      action: `return_${status}`,
      targetType: "return",
      targetId: id,
      reason: adminNote,
    });
    await client.query("COMMIT");
    res.json(ret);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Process return error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

// GET /api/admin/reports
exports.listReports = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT r.*, u.username AS reporter_username
       FROM reports r
       LEFT JOIN users u ON u.id = r.reporter_id
       ORDER BY r.created_at DESC;`
    );
    res.json(rows);
  } catch (err) {
    console.error("Admin list reports error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// PATCH /api/admin/reports/:id
exports.resolveReport = async (req, res) => {
  const id = Number(req.params.id);
  const status = ["investigating", "resolved", "dismissed"].includes(req.body.status) ? req.body.status : null;
  const resolutionNote = String(req.body.resolution_note || "").trim() || null;
  if (!Number.isInteger(id) || id <= 0 || !status) {
    return res.status(400).json({ message: "Invalid report or status." });
  }
  try {
    const upd = await pool.query(
      `UPDATE reports
       SET status = $1, resolution_note = $2, resolved_by = $3,
           resolved_at = CASE WHEN $1 IN ('resolved','dismissed') THEN NOW() ELSE resolved_at END,
           updated_at = NOW()
       WHERE id = $4
       RETURNING *;`,
      [status, resolutionNote, req.userId, id]
    );
    if (upd.rows.length === 0) return res.status(404).json({ message: "Report not found." });
    await logAudit(pool, {
      adminId: req.userId,
      action: `report_${status}`,
      targetType: "report",
      targetId: id,
      reason: resolutionNote,
    });
    res.json(upd.rows[0]);
  } catch (err) {
    console.error("Resolve report error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/admin/reviews
exports.listReviews = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT r.*, p.name AS product_name
       FROM reviews r
       JOIN products p ON p.id = r.product_id
       ORDER BY r.review_date DESC
       LIMIT 200;`
    );
    res.json(rows);
  } catch (err) {
    console.error("Admin list reviews error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// PATCH /api/admin/reviews/:id
exports.moderateReview = async (req, res) => {
  const id = Number(req.params.id);
  const status = ["published", "hidden"].includes(req.body.status) ? req.body.status : null;
  if (!Number.isInteger(id) || id <= 0 || !status) {
    return res.status(400).json({ message: "Invalid review or status." });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const upd = await client.query(
      "UPDATE reviews SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *;",
      [status, id]
    );
    if (upd.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Review not found." });
    }
    const productId = upd.rows[0].product_id;
    await client.query(
      `UPDATE products
       SET rating = COALESCE((SELECT ROUND(AVG(rating)::numeric, 2) FROM reviews WHERE product_id = $1 AND status = 'published'), 0),
           reviews = (SELECT COUNT(*)::int FROM reviews WHERE product_id = $1 AND status = 'published')
       WHERE id = $1;`,
      [productId]
    );
    await logAudit(client, {
      adminId: req.userId,
      action: `review_${status}`,
      targetType: "review",
      targetId: id,
    });
    await client.query("COMMIT");
    res.json(upd.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Moderate review error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

// GET /api/admin/settings & PUT /api/admin/settings
exports.getSettings = async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT key, value, updated_at FROM platform_settings ORDER BY key;");
    res.json(Object.fromEntries(rows.map((r) => [r.key, r.value])));
  } catch (err) {
    console.error("Get settings error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.updateSettings = async (req, res) => {
  const allowed = ["default_commission_rate", "delivery_charge", "free_delivery_threshold"];
  try {
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        const val = Number(req.body[key]);
        if (!Number.isFinite(val) || val < 0) {
          return res.status(400).json({ message: `Invalid value for ${key}.` });
        }
        await pool.query(
          `INSERT INTO platform_settings (key, value, updated_by, updated_at)
           VALUES ($1, $2, $3, NOW())
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = NOW();`,
          [key, String(val), req.userId]
        );
      }
    }
    await logAudit(pool, {
      adminId: req.userId,
      action: "update_platform_settings",
      targetType: "settings",
      metadata: req.body,
    });
    const { rows } = await pool.query("SELECT key, value FROM platform_settings ORDER BY key;");
    res.json(Object.fromEntries(rows.map((r) => [r.key, r.value])));
  } catch (err) {
    console.error("Update settings error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/admin/payouts & PATCH /api/admin/payouts/:id
exports.listPayouts = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT sp.*, s.store_name, u.username
       FROM seller_payouts sp
       JOIN sellers s ON s.id = sp.seller_id
       JOIN users u ON u.id = s.user_id
       ORDER BY sp.created_at DESC;`
    );
    res.json(rows);
  } catch (err) {
    console.error("Admin list payouts error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.processPayout = async (req, res) => {
  const id = Number(req.params.id);
  const status = ["approved", "completed", "rejected"].includes(req.body.status) ? req.body.status : null;
  const settlementRef = String(req.body.settlement_reference || "").trim() || null;
  const settlementDate = String(req.body.settlement_date || "").trim() || null;
  const adminNote = String(req.body.admin_note || "").trim() || null;

  if (!Number.isInteger(id) || id <= 0 || !status) {
    return res.status(400).json({ message: "Invalid payout or status." });
  }
  if (status === "completed" && (!settlementRef || !settlementDate)) {
    return res.status(400).json({ message: "A settlement reference and settlement date are required to complete a payout." });
  }
  if (settlementDate && !/^\d{4}-\d{2}-\d{2}$/.test(settlementDate)) {
    return res.status(400).json({ message: "Settlement date must use YYYY-MM-DD." });
  }

  try {
    const upd = await pool.query(
      `UPDATE seller_payouts
       SET status = $1::varchar,
           settlement_reference = COALESCE($2, settlement_reference),
           settlement_date = CASE WHEN $1::text = 'completed' THEN $6::date ELSE settlement_date END,
           admin_note = COALESCE($3, admin_note),
           processed_by = $4,
           updated_at = NOW()
       WHERE id = $5
       RETURNING *;`,
      [status, settlementRef, adminNote, req.userId, id, settlementDate]
    );
    if (upd.rows.length === 0) return res.status(404).json({ message: "Payout not found." });

    const sellerRes = await pool.query("SELECT user_id, store_name FROM sellers WHERE id = $1;", [upd.rows[0].seller_id]);
    if (sellerRes.rows.length > 0) {
      await createNotification(pool, {
        userId: sellerRes.rows[0].user_id,
        title: `Payout #${id} ${status.toUpperCase()}`,
        message: `Your payout of NPR ${upd.rows[0].amount} is now ${status}.${settlementRef ? ` Ref: ${settlementRef}` : ""}`,
        type: "payout",
        link: "/seller",
      });
    }

    await logAudit(pool, {
      adminId: req.userId,
      action: `payout_${status}`,
      targetType: "seller_payout",
      targetId: id,
      reason: adminNote,
      metadata: { settlement_reference: settlementRef, settlement_date: settlementDate },
    });

    res.json(upd.rows[0]);
  } catch (err) {
    console.error("Process payout error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/admin/logs
exports.listLogs = async (req, res) => {
  try {
    const [audit, activity] = await Promise.all([
      pool.query(
        `SELECT a.*, u.username AS admin_username
         FROM audit_logs a
         LEFT JOIN users u ON u.id = a.admin_id
         ORDER BY a.created_at DESC LIMIT 100;`
      ),
      pool.query(
        `SELECT l.*, u.username AS actor_username
         FROM activity_logs l
         LEFT JOIN users u ON u.id = l.actor_id
         ORDER BY l.created_at DESC LIMIT 100;`
      ),
    ]);
    res.json({ audit_logs: audit.rows, activity_logs: activity.rows });
  } catch (err) {
    console.error("Admin list logs error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

function csvCell(value) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function sendCsv(res, filename, columns, rows) {
  const lines = [columns.map((column) => csvCell(column.label)).join(",")];
  for (const row of rows) {
    lines.push(columns.map((column) => csvCell(row[column.key])).join(","));
  }
  res.set({
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${filename}"`,
  });
  res.send(`\uFEFF${lines.join("\r\n")}\r\n`);
}

exports.exportOrdersCsv = async (req, res) => {
  try {
    const status = String(req.query.status || "").trim();
    const params = [];
    let where = "";
    if (status) {
      params.push(status);
      where = "WHERE o.status = $1";
    }
    const { rows } = await pool.query(
      `SELECT o.id, o.created_at, o.status, o.payment_status, o.total,
              u.username AS customer
       FROM orders o JOIN users u ON u.id = o.user_id
       ${where} ORDER BY o.created_at DESC;`,
      params
    );
    sendCsv(res, "orders.csv", [
      { key: "id", label: "Order ID" }, { key: "created_at", label: "Date" },
      { key: "status", label: "Status" }, { key: "payment_status", label: "Payment status" },
      { key: "total", label: "Amount" }, { key: "customer", label: "Customer" },
    ], rows);
  } catch (err) {
    console.error("Export orders CSV error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.exportUsersCsv = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();
    const role = String(req.query.role || "").trim().toLowerCase();
    const params = [];
    const where = [];
    if (search) {
      params.push(`%${search}%`);
      where.push(`(name ILIKE $${params.length} OR username ILIKE $${params.length} OR COALESCE(email,'') ILIKE $${params.length} OR COALESCE(phone,'') ILIKE $${params.length})`);
    }
    if (role && ["customer", "seller", "admin"].includes(role)) {
      params.push(role);
      where.push(`role = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const { rows } = await pool.query(
      `SELECT id, name, email, phone, role, avatar_url, created_at
       FROM users ${whereSql}
       ORDER BY created_at DESC;`,
      params
    );
    const dateTag = new Date().toISOString().slice(0, 10);
    sendCsv(res, `buywise-users-${dateTag}.csv`, [
      { key: "id", label: "user_id" },
      { key: "name", label: "name" },
      { key: "email", label: "email" },
      { key: "phone", label: "phone" },
      { key: "role", label: "role" },
      { key: "avatar_url", label: "avatar_url" },
      { key: "created_at", label: "created_at" },
    ], rows);
  } catch (err) {
    console.error("Export users CSV error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.exportProductsCsv = async (req, res) => {
  try {
    const status = String(req.query.status || "").trim();
    const params = [];
    let where = "";
    if (status) {
      params.push(status);
      where = "WHERE p.status = $1";
    }
    const { rows } = await pool.query(
      `SELECT p.id, p.name, p.brand, c.name AS category, p.price, p.stock,
              p.status, p.is_active, s.store_name AS seller
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN sellers s ON s.id = p.seller_id
       ${where} ORDER BY p.id DESC;`,
      params
    );
    sendCsv(res, "products.csv", [
      { key: "id", label: "ID" }, { key: "name", label: "Product" },
      { key: "brand", label: "Brand" }, { key: "category", label: "Category" },
      { key: "price", label: "Price" }, { key: "stock", label: "Stock" },
      { key: "status", label: "Status" }, { key: "is_active", label: "Active" },
      { key: "seller", label: "Seller" },
    ], rows);
  } catch (err) {
    console.error("Export products CSV error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.exportPayoutsCsv = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT sp.id, s.store_name AS seller, sp.amount, sp.status,
              sp.settlement_reference, sp.settlement_date, sp.created_at
       FROM seller_payouts sp JOIN sellers s ON s.id = sp.seller_id
       ORDER BY sp.created_at DESC;`
    );
    sendCsv(res, "payouts.csv", [
      { key: "id", label: "Payout ID" }, { key: "seller", label: "Seller" },
      { key: "amount", label: "Amount" }, { key: "status", label: "Status" },
      { key: "settlement_reference", label: "Settlement reference" },
      { key: "settlement_date", label: "Settlement date" }, { key: "created_at", label: "Created" },
    ], rows);
  } catch (err) {
    console.error("Export payouts CSV error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.exportActivityCsv = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, action, target_type, target_id, reason, metadata, created_at
       FROM audit_logs ORDER BY created_at DESC;`
    );
    sendCsv(res, "activity.csv", [
      { key: "id", label: "ID" }, { key: "action", label: "Action" },
      { key: "target_type", label: "Target type" }, { key: "target_id", label: "Target ID" },
      { key: "reason", label: "Reason" }, { key: "metadata", label: "Metadata" },
      { key: "created_at", label: "Date" },
    ], rows);
  } catch (err) {
    console.error("Export activity CSV error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.exportSalesCsv = async (req, res) => {
  try {
    const from = String(req.query.from || "").trim();
    const to = String(req.query.to || "").trim();
    const params = [];
    const where = [];
    if (from) {
      params.push(from);
      where.push(`o.created_at >= $${params.length}::date`);
    }
    if (to) {
      params.push(to);
      where.push(`o.created_at < ($${params.length}::date + INTERVAL '1 day')`);
    }
    where.push("o.status = 'delivered'");
    const { rows } = await pool.query(
      `SELECT o.created_at, o.id AS order_id, COALESCE(s.store_name,'BuyWise Direct') AS seller,
              i.product_name AS product, i.quantity, i.line_total AS amount,
              i.commission_amount AS commission
       FROM orders o JOIN order_items i ON i.order_id = o.id
       LEFT JOIN sellers s ON s.id = i.seller_id
       WHERE ${where.join(" AND ")}
       ORDER BY o.created_at DESC, o.id DESC;`,
      params
    );
    sendCsv(res, "sales-report.csv", [
      { key: "created_at", label: "Date" }, { key: "order_id", label: "Order ID" },
      { key: "seller", label: "Seller" }, { key: "product", label: "Product" },
      { key: "quantity", label: "Quantity" }, { key: "amount", label: "Amount" },
      { key: "commission", label: "Commission" },
    ], rows);
  } catch (err) {
    console.error("Export sales CSV error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/admin/3d-requests
exports.list3dRequests = async (req, res) => {
  try {
    const status = String(req.query.status || "").trim().toLowerCase();
    const search = String(req.query.search || "").trim();
    const params = [];
    const where = ["COALESCE(p.is_deleted, FALSE) = FALSE"];

    if (status && ["requested", "in_review", "in_progress", "ready", "declined"].includes(status)) {
      params.push(status);
      where.push(`r.status = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      where.push(`(p.name ILIKE $${params.length} OR s.store_name ILIKE $${params.length} OR u.name ILIKE $${params.length} OR COALESCE(u.email,'') ILIKE $${params.length})`);
    }

    const { rows } = await pool.query(
      `SELECT r.*,
              p.name AS product_name,
              p.status AS product_status,
              p.model_3d AS product_model_3d,
              c.name AS category_name,
              s.store_name AS seller_name,
              u.id AS seller_user_id,
              u.name AS seller_user_name,
              u.email AS seller_email,
              rev.name AS reviewed_by_name,
              COALESCE(
                (SELECT json_agg(pi.image_url ORDER BY pi.display_order)
                 FROM product_images pi WHERE pi.product_id = p.id),
                '[]'::json
              ) AS product_images
       FROM product_3d_requests r
       JOIN products p ON p.id = r.product_id
       LEFT JOIN categories c ON c.id = p.category_id
       JOIN sellers s ON s.id = r.seller_id
       JOIN users u ON u.id = s.user_id
       LEFT JOIN users rev ON rev.id = r.reviewed_by
       WHERE ${where.join(" AND ")}
       ORDER BY r.requested_at DESC, r.id DESC;`,
      params
    );
    res.json(rows);
  } catch (err) {
    console.error("Admin list 3D requests error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// PATCH /api/admin/3d-requests/:id
exports.update3dRequest = async (req, res) => {
  const id = Number(req.params.id);
  const nextStatus = String(req.body.status || "").trim().toLowerCase();
  const adminNote = req.body.admin_note !== undefined ? String(req.body.admin_note || "").trim() : undefined;
  const modelUrl = req.body.model_url !== undefined ? String(req.body.model_url || "").trim() : undefined;
  const modelObjectKey = req.body.model_object_key !== undefined ? String(req.body.model_object_key || "").trim() : undefined;

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid 3D request ID." });
  }
  const ALLOWED = new Set(["requested", "in_review", "in_progress", "ready", "declined"]);
  if (!ALLOWED.has(nextStatus)) {
    return res.status(400).json({ message: "Invalid 3D request status." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query(
      `SELECT r.*, p.name AS product_name, s.user_id AS seller_user_id, u.email AS seller_email, u.name AS seller_name
       FROM product_3d_requests r
       JOIN products p ON p.id = r.product_id
       JOIN sellers s ON s.id = r.seller_id
       JOIN users u ON u.id = s.user_id
       WHERE r.id = $1 FOR UPDATE OF r;`,
      [id]
    );
    if (existing.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "3D request not found." });
    }
    const cur = existing.rows[0];
    const effectiveModelUrl = modelUrl !== undefined ? (modelUrl || null) : cur.model_url;
    const effectiveObjectKey = modelObjectKey !== undefined ? (modelObjectKey || null) : cur.model_object_key;
    const effectiveAdminNote = adminNote !== undefined ? (adminNote || null) : cur.admin_note;

    if (nextStatus === "ready" && !effectiveModelUrl) {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: "Attach a completed .glb 3D model before marking Ready." });
    }
    if (nextStatus === "declined" && !effectiveAdminNote) {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: "Please provide a reason/note when declining a 3D request." });
    }

    const updated = await client.query(
      `UPDATE product_3d_requests
       SET status = $1::varchar,
           admin_note = $2,
           model_url = $3,
           model_object_key = $4,
           reviewed_by = $5,
           updated_at = NOW(),
           completed_at = CASE WHEN $1::text = 'ready' THEN COALESCE(completed_at, NOW()) ELSE completed_at END,
           published_at = CASE WHEN $1::text = 'ready' THEN NOW() ELSE NULL END
       WHERE id = $6
       RETURNING *;`,
      [nextStatus, effectiveAdminNote, effectiveModelUrl, effectiveObjectKey, req.userId, id]
    );

    if (nextStatus === "ready") {
      await client.query(
        "UPDATE products SET model_3d = $1, updated_at = NOW() WHERE id = $2;",
        [effectiveModelUrl, cur.product_id]
      );
    } else if (cur.status === "ready" && nextStatus !== "ready") {
      await client.query(
        "UPDATE products SET model_3d = NULL, updated_at = NOW() WHERE id = $1;",
        [cur.product_id]
      );
    }

    const statusLabel = nextStatus.replace(/_/g, " ");
    await createNotification(client, {
      userId: cur.seller_user_id,
      title: `3D Model Request: ${statusLabel}`,
      message:
        nextStatus === "ready"
          ? `Your 3D model for "${cur.product_name}" is ready and published on the storefront.`
          : `Your 3D model request for "${cur.product_name}" is now ${statusLabel}.${effectiveAdminNote ? ` Note: ${effectiveAdminNote}` : ""}`,
      type: "3d_request",
      link: "/seller/products",
    });

    await logAudit(client, {
      adminId: req.userId,
      action: `3d_request_${nextStatus}`,
      targetType: "product_3d_request",
      targetId: id,
      reason: effectiveAdminNote,
    });

    await client.query("COMMIT");

    const emailResult = await sendNotificationEmail({
      to: cur.seller_email,
      subject: `BuyWise 3D Model Request Update: ${cur.product_name} (${statusLabel})`,
      text:
        nextStatus === "ready"
          ? `Hello ${cur.seller_name},\n\nYour 3D model for "${cur.product_name}" is now Ready and published on BuyWise.`
          : `Hello ${cur.seller_name},\n\nYour 3D model request for "${cur.product_name}" has been updated to: ${statusLabel}.`,
    });

    res.json({
      ...updated.rows[0],
      email_notification: emailResult,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Admin update 3D request error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

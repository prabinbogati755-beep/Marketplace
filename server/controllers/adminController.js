const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const pool = require("../config/db");
const { logActivity, logAudit, createNotification } = require("../utils/logger");
const { sendNotificationEmail } = require("../utils/mailer");
const { createSellerLogin } = require("../utils/sellerAccount");
const {
  normalizeModelHotspots,
  hasPublishableModelHotspots,
} = require("../utils/modelHotspots");

const DELIVERY_ID_REGEX = /^[a-z0-9_]{3,30}$/;
const DELIVERY_PASSWORD_MIN_LENGTH = 12;
const ACCOUNT_ID_REGEX = /^[a-z0-9_]{3,30}$/;
const CUSTOMER_ID_REGEX = /^[a-z0-9_]{3,20}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^9[78]\d{8}$/;

function normalizeAdminPhone(value) {
  let phone = String(value || "").replace(/\D/g, "");
  if (phone.startsWith("977") && phone.length === 13) phone = phone.slice(3);
  return phone;
}

function toStoreSlug(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

exports.createAdminAccount = async (req, res) => {
  const role = String(req.body.role || "").trim().toLowerCase();
  const name = String(req.body.name || "").trim();
  let username = String(req.body.username || "").trim().toLowerCase();
  const email = String(req.body.email || "").trim().toLowerCase();
  const phone = normalizeAdminPhone(req.body.phone);
  const password = String(req.body.password || "");
  const storeName = String(req.body.store_name || "").trim();
  const businessAddress = String(req.body.business_address || "").trim();

  if (!["customer", "seller", "delivery", "admin"].includes(role)) {
    return res.status(400).json({ message: "Choose a valid account type." });
  }
  if (role === "customer" && !username) {
    username = `c_${crypto.randomBytes(9).toString("hex")}`;
  }
  if (name.length < 2 || name.length > 100) {
    return res.status(400).json({ message: "Enter a name between 2 and 100 characters." });
  }
  const idPattern = role === "customer" ? CUSTOMER_ID_REGEX : ACCOUNT_ID_REGEX;
  if (!idPattern.test(username)) {
    return res.status(400).json({
      message: role === "customer"
        ? "Customer ID must be 3-20 characters using lowercase letters, numbers, or underscores."
        : "Account ID must be 3-30 characters using lowercase letters, numbers, or underscores.",
    });
  }
  if (!EMAIL_REGEX.test(email)) return res.status(400).json({ message: "Enter a valid email address." });
  if (phone && !PHONE_REGEX.test(phone)) {
    return res.status(400).json({ message: "Enter a 10-digit Nepal mobile number starting with 97 or 98." });
  }
  const minimumPasswordLength = role === "delivery" ? DELIVERY_PASSWORD_MIN_LENGTH : 8;
  if (password.length < minimumPasswordLength || password.length > 128) {
    return res.status(400).json({
      message: `Password must be between ${minimumPasswordLength} and 128 characters.`,
    });
  }
  if (role === "seller") {
    if (storeName.length < 3 || storeName.length > 120) {
      return res.status(400).json({ message: "Store name must be between 3 and 120 characters." });
    }
    if (businessAddress.length < 5) {
      return res.status(400).json({ message: "Business address must be at least 5 characters." });
    }
    if (!PHONE_REGEX.test(phone)) {
      return res.status(400).json({ message: "Enter a valid seller contact phone number." });
    }
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const passwordHash = await bcrypt.hash(password, 12);
    const created = await client.query(
      `INSERT INTO users (name, username, email, phone, password_hash, role, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'active')
       RETURNING id, name, username, email, phone, role, status, created_at;`,
      [name, username, email, phone || null, passwordHash, role]
    );
    const account = created.rows[0];
    let sellerStatus = null;

    if (role === "seller") {
      const storeSlug = `${toStoreSlug(storeName) || "store"}-${account.id}`;
      const seller = await client.query(
        `INSERT INTO sellers (
           user_id, seller_user_id, store_name, store_slug, contact_email,
           contact_phone, business_address, status
         )
         VALUES ($1, $1, $2, $3, $4, $5, $6, 'pending')
         RETURNING id, status;`,
        [account.id, storeName, storeSlug, email, phone, businessAddress]
      );
      sellerStatus = seller.rows[0].status;
      await createNotification(client, {
        userId: account.id,
        title: "Seller account created",
        message: `Your seller account is pending admin review. Sign in with Seller ID ${username} and your password.`,
        type: "seller",
        link: "/seller",
      });
    }

    await logActivity(client, {
      actorId: req.userId,
      actorRole: "admin",
      action: `admin_${role}_account_created`,
      entityType: "user",
      entityId: account.id,
      details: { role, username },
    });
    await logAudit(client, {
      adminId: req.userId,
      action: `admin_${role}_account_created`,
      targetType: "user",
      targetId: account.id,
      metadata: { role, username },
    });
    await client.query("COMMIT");
    res.status(201).json({ ...account, seller_status: sellerStatus });
  } catch (err) {
    await client.query("ROLLBACK").catch((rollbackError) => {
      console.error("Admin account creation rollback error:", rollbackError.message);
    });
    if (err.code === "23505") {
      return res.status(409).json({ message: "That account ID, email, or phone number is already in use." });
    }
    console.error("Admin account creation error:", err);
    res.status(500).json({ message: "Could not create the account." });
  } finally {
    client.release();
  }
};

exports.lookupUserForPasswordReset = async (req, res) => {
  const email = String(req.query.email || "").trim().toLowerCase();
  const phone = normalizeAdminPhone(req.query.phone);
  if (!email && !phone) return res.status(400).json({ message: "Enter an email address or phone number." });
  if (email && !EMAIL_REGEX.test(email)) return res.status(400).json({ message: "Enter a valid email address." });
  if (phone && !PHONE_REGEX.test(phone)) {
    return res.status(400).json({ message: "Enter a valid 10-digit Nepal mobile number." });
  }

  const conditions = [];
  const params = [];
  if (email) {
    params.push(email);
    conditions.push(`LOWER(email) = $${params.length}`);
  }
  if (phone) {
    params.push(phone);
    conditions.push(`regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g') IN ($${params.length}, '977' || $${params.length})`);
  }

  try {
    const { rows } = await pool.query(
      `SELECT id, name, username, email, phone, role, status
       FROM users
       WHERE ${conditions.join(" AND ")}
       LIMIT 1;`,
      params
    );
    if (!rows[0]) return res.status(404).json({ message: "No account matches those exact details." });
    res.json(rows[0]);
  } catch (err) {
    console.error("Admin password reset lookup error:", err);
    res.status(500).json({ message: "Could not search for the account." });
  }
};

exports.resetUserPassword = async (req, res) => {
  const id = Number(req.params.id);
  const password = String(req.body.password || "");
  const reason = String(req.body.reason || "").trim();
  const lookupEmail = String(req.body.lookup_email || "").trim().toLowerCase();
  const lookupPhone = normalizeAdminPhone(req.body.lookup_phone);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid user." });
  if (!lookupEmail && !lookupPhone) return res.status(400).json({ message: "Search by email or phone before resetting the password." });
  if (lookupEmail && !EMAIL_REGEX.test(lookupEmail)) return res.status(400).json({ message: "Enter a valid email address." });
  if (lookupPhone && !PHONE_REGEX.test(lookupPhone)) {
    return res.status(400).json({ message: "Enter a valid 10-digit Nepal mobile number." });
  }
  if (reason.length < 5 || reason.length > 500) {
    return res.status(400).json({ message: "Enter a reset reason between 5 and 500 characters." });
  }

  const client = await pool.connect();
  let resetUser = null;
  try {
    await client.query("BEGIN");
    const found = await client.query(
      `SELECT id, name, username, email, phone, role
       FROM users
       WHERE id = $1
       FOR UPDATE;`,
      [id]
    );
    resetUser = found.rows[0];
    if (!resetUser) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Account not found." });
    }
    if (
      (lookupEmail && String(resetUser.email || "").toLowerCase() !== lookupEmail) ||
      (lookupPhone && normalizeAdminPhone(resetUser.phone) !== lookupPhone)
    ) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "The account details changed. Search again before resetting the password." });
    }

    const minimumPasswordLength = resetUser.role === "delivery" ? DELIVERY_PASSWORD_MIN_LENGTH : 8;
    if (password.length < minimumPasswordLength || password.length > 128) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        message: `Password must be between ${minimumPasswordLength} and 128 characters.`,
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await client.query(
      "UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2;",
      [passwordHash, id]
    );
    if (resetUser.role === "delivery") {
      await client.query("DELETE FROM delivery_login_attempts WHERE user_id = $1;", [id]);
    }
    await createNotification(client, {
      userId: id,
      title: "Password changed by an administrator",
      message: "An administrator reset your password. If you did not expect this, contact BuyWise support.",
      type: "account_security",
      link: "/",
    });
    await logActivity(client, {
      actorId: req.userId,
      actorRole: "admin",
      action: "admin_user_password_reset",
      entityType: "user",
      entityId: id,
      details: { role: resetUser.role, reason },
    });
    await logAudit(client, {
      adminId: req.userId,
      action: "admin_user_password_reset",
      targetType: "user",
      targetId: id,
      reason,
      metadata: { role: resetUser.role, username: resetUser.username },
    });
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch((rollbackError) => {
      console.error("Admin password reset rollback error:", rollbackError.message);
    });
    console.error("Admin password reset error:", err);
    return res.status(500).json({ message: "Could not reset the account password." });
  } finally {
    client.release();
  }

  const emailNotification = resetUser.email
    ? await sendNotificationEmail({
        to: resetUser.email,
        subject: "BuyWise account password changed",
        text: "An administrator changed the password for your BuyWise account. If you did not expect this, contact BuyWise support immediately.",
      })
    : { sent: false, reason: "The account has no email address." };
  res.json({ id, role: resetUser.role, email_notification: emailNotification });
};

// GET /api/admin/delivery-staff
exports.listDeliveryStaff = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, name, username AS delivery_id, status,
              password_hash IS NOT NULL AS password_set, created_at, last_login_at
       FROM users
       WHERE role = 'delivery'
       ORDER BY created_at DESC, id DESC;`
    );
    res.json(rows);
  } catch (err) {
    console.error("List delivery staff error:", err);
    res.status(500).json({ message: "Could not load delivery staff." });
  }
};

// POST /api/admin/delivery-staff
exports.createDeliveryStaff = async (req, res) => {
  const name = String(req.body.name || "").trim();
  const deliveryId = String(req.body.delivery_id || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  if (name.length < 2 || name.length > 100) {
    return res.status(400).json({ message: "Enter a name between 2 and 100 characters." });
  }
  if (!DELIVERY_ID_REGEX.test(deliveryId)) {
    return res.status(400).json({ message: "Delivery ID must be 3-30 characters using letters, numbers, or underscores." });
  }
  if (password.length < DELIVERY_PASSWORD_MIN_LENGTH || password.length > 128) {
    return res.status(400).json({
      message: `Password must be between ${DELIVERY_PASSWORD_MIN_LENGTH} and 128 characters.`,
    });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const passwordHash = await bcrypt.hash(password, 12);
    const created = await client.query(
      `INSERT INTO users (name, username, password_hash, role, status)
       VALUES ($1, $2, $3, 'delivery', 'active')
       RETURNING id, name, username AS delivery_id, role, status, created_at;`,
      [name, deliveryId, passwordHash]
    );
    await logActivity(client, {
      actorId: req.userId,
      actorRole: "admin",
      action: "delivery_staff_created",
      entityType: "user",
      entityId: created.rows[0].id,
      details: { deliveryId },
    });
    await logAudit(client, {
      adminId: req.userId,
      action: "delivery_staff_created",
      targetType: "user",
      targetId: created.rows[0].id,
      metadata: { deliveryId },
    });
    await client.query("COMMIT");
    res.status(201).json(created.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    if (err.code === "23505") {
      return res.status(409).json({ message: "That Delivery ID is already in use." });
    }
    console.error("Create delivery staff error:", err);
    res.status(500).json({ message: "Could not create delivery staff account." });
  } finally {
    client.release();
  }
};

// PATCH /api/admin/delivery-staff/:id/password
exports.setDeliveryStaffPassword = async (req, res) => {
  const id = Number(req.params.id);
  const password = String(req.body.password || "");
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid delivery staff account." });
  }
  if (password.length < DELIVERY_PASSWORD_MIN_LENGTH || password.length > 128) {
    return res.status(400).json({
      message: `Password must be between ${DELIVERY_PASSWORD_MIN_LENGTH} and 128 characters.`,
    });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const passwordHash = await bcrypt.hash(password, 12);
    const updated = await client.query(
      `UPDATE users
       SET password_hash = $1, updated_at = NOW()
       WHERE id = $2 AND role = 'delivery'
       RETURNING id, username AS delivery_id;`,
      [passwordHash, id]
    );
    if (updated.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Delivery staff account not found." });
    }

    await client.query("DELETE FROM delivery_login_attempts WHERE user_id = $1;", [id]);
    await logActivity(client, {
      actorId: req.userId,
      actorRole: "admin",
      action: "delivery_staff_password_reset",
      entityType: "user",
      entityId: id,
      details: { deliveryId: updated.rows[0].delivery_id },
    });
    await logAudit(client, {
      adminId: req.userId,
      action: "delivery_staff_password_reset",
      targetType: "user",
      targetId: id,
      metadata: { deliveryId: updated.rows[0].delivery_id },
    });
    await client.query("COMMIT");
    res.json({ id, delivery_id: updated.rows[0].delivery_id, password_set: true });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Set delivery staff password error:", err);
    res.status(500).json({ message: "Could not set the delivery staff password." });
  } finally {
    client.release();
  }
};

// GET /api/admin/overview
exports.overview = async (req, res) => {
  try {
    const [users, sellers, customers, products, orders, reports, returns, payouts] = await Promise.all([
      pool.query("SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'active')::int AS active FROM users;"),
      pool.query("SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'approved')::int AS approved, COUNT(*) FILTER (WHERE status = 'pending')::int AS pending FROM sellers;"),
      pool.query("SELECT COUNT(*)::int AS total FROM users WHERE role = 'customer';"),
      pool.query("SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'pending')::int AS pending, COUNT(*) FILTER (WHERE status = 'approved' AND is_active = TRUE)::int AS active FROM products;"),
      pool.query("SELECT COUNT(*)::int AS total, COALESCE(SUM(total) FILTER (WHERE status <> 'cancelled'), 0)::numeric AS gross_revenue FROM orders;"),
      pool.query("SELECT COUNT(*) FILTER (WHERE status = 'open')::int AS open FROM reports;"),
      pool.query("SELECT COUNT(*) FILTER (WHERE status = 'requested')::int AS pending FROM returns_refunds;"),
      pool.query("SELECT COUNT(*) FILTER (WHERE status IN ('requested','approved'))::int AS pending FROM seller_payouts;"),
    ]);

    res.json({
      users: users.rows[0],
      customers: customers.rows[0],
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
      where.push(`(u.name ILIKE $${params.length} OR u.username ILIKE $${params.length} OR COALESCE(u.email,'') ILIKE $${params.length} OR COALESCE(u.phone,'') ILIKE $${params.length} OR EXISTS (SELECT 1 FROM sellers sx WHERE (sx.seller_user_id = u.id OR sx.user_id = u.id) AND sx.store_name ILIKE $${params.length}))`);
    }
    if (role && ["customer", "seller", "admin", "delivery"].includes(role)) {
      params.push(role);
      where.push(role === "seller"
        ? `(u.role = $${params.length} OR EXISTS (SELECT 1 FROM sellers sx WHERE sx.seller_user_id = u.id OR sx.user_id = u.id))`
        : `u.role = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    if (req.query.paginated === "1") {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 15));
      const offset = (page - 1) * limit;
      const countRes = await pool.query(`SELECT COUNT(*)::int AS total FROM users u ${whereSql};`, params);
      const listRes = await pool.query(
        `SELECT u.id, u.name, u.username, u.email, u.phone, u.avatar_url, u.role, u.status,
                u.created_at, u.last_login_at, u.last_logout_at, u.status_reason,
                s.id AS seller_profile_id, s.store_name, s.status AS seller_status
         FROM users u
         LEFT JOIN LATERAL (
           SELECT id, store_name, status
           FROM sellers
           WHERE seller_user_id = u.id OR user_id = u.id
           ORDER BY CASE WHEN seller_user_id = u.id THEN 0 ELSE 1 END, id DESC
           LIMIT 1
         ) s ON TRUE
         ${whereSql}
         ORDER BY u.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2};`,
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
      `SELECT u.id, u.name, u.username, u.email, u.phone, u.avatar_url, u.role, u.status,
              u.created_at, u.last_login_at, u.last_logout_at, u.status_reason,
              s.id AS seller_profile_id, s.store_name, s.status AS seller_status
       FROM users u
       LEFT JOIN LATERAL (
         SELECT id, store_name, status
         FROM sellers
         WHERE seller_user_id = u.id OR user_id = u.id
         ORDER BY CASE WHEN seller_user_id = u.id THEN 0 ELSE 1 END, id DESC
         LIMIT 1
       ) s ON TRUE
       ${whereSql}
       ORDER BY u.created_at DESC LIMIT 200;`,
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
      `SELECT u.id, u.name, u.username, u.email, u.phone, u.avatar_url, u.role, u.status,
              u.created_at, u.updated_at, u.last_login_at, u.last_logout_at, u.status_reason,
              s.id AS seller_id, s.store_name, s.status AS seller_status
       FROM users u
       LEFT JOIN LATERAL (
         SELECT id, store_name, status
         FROM sellers
         WHERE seller_user_id = u.id OR user_id = u.id
         ORDER BY CASE WHEN seller_user_id = u.id THEN 0 ELSE 1 END, id DESC
         LIMIT 1
       ) s ON TRUE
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
  const status = String(req.body.status || "").trim().toLowerCase();
  const reason = String(req.body.reason || "").trim();
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid user." });
  if (!["active", "suspended"].includes(status)) return res.status(400).json({ message: "Invalid account status." });
  if (status === "suspended" && !reason) return res.status(400).json({ message: "A reason is required to suspend an account." });
  if (id === req.userId) return res.status(400).json({ message: "You cannot suspend your own account." });

  try {
    const upd = await pool.query(
      `UPDATE users
       SET status = $1::varchar,
           status_reason = CASE WHEN $1::varchar = 'suspended' THEN $2::text ELSE NULL END,
           updated_at = NOW()
       WHERE id = $3
       RETURNING id, name, username, email, role, status, status_reason;`,
      [status, reason || null, id]
    );
    if (upd.rows.length === 0) return res.status(404).json({ message: "User not found." });

    if (status === "suspended") {
      await createNotification(pool, {
        userId: id,
        title: "BuyWise account suspended",
        message: `Your account has been suspended. Reason: ${reason} Contact admins@gmail.com for help.`,
        type: "account_status",
        link: "/",
      });
    }

    await logAudit(pool, {
      adminId: req.userId,
      action: `user_${status}`,
      targetType: "user",
      targetId: id,
      reason,
    });
    await logActivity(pool, {
      actorId: req.userId,
      actorRole: "admin",
      action: `user_${status}`,
      entityType: "user",
      entityId: id,
      details: { reason },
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
      `SELECT s.*, u.name AS applicant_name, u.username, u.email AS user_email,
              u.phone AS applicant_phone, u.created_at AS applicant_created_at,
              u.status AS user_status,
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

    if (nextStatus === "approved") {
      await client.query(
        `UPDATE products
         SET verification_status = 'verified', updated_at = NOW()
         WHERE seller_id = $1
           AND status = 'approved'
           AND verification_status = 'verification_in_progress';`,
        [id]
      );
    }

    await createNotification(client, {
      userId: application.user_id,
      title: `Seller Application ${nextStatus.toUpperCase()}`,
      message:
        nextStatus === "approved"
          ? application.seller_user_id
            ? `Your store '${application.store_name}' is approved. Sign in to the seller portal with your Seller ID and password.`
            : `Your store '${application.store_name}' is approved. Log in to your customer account, open Become Seller, and set your seller password.`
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
    const where = req.query.include_deleted === "1" ? [] : ["COALESCE(p.is_deleted, FALSE) = FALSE"];
    if (status) {
      params.push(status);
      where.push(`p.status = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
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

// PATCH /api/admin/products/:id/verification-status
exports.updateProductVerificationStatus = async (req, res) => {
  const id = Number(req.params.id);
  const verificationStatus = String(req.body.verification_status || "").trim().toLowerCase();
  const allowedStatuses = ["fake", "verified", "verification_in_progress"];

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid product." });
  }
  if (!allowedStatuses.includes(verificationStatus)) {
    return res.status(400).json({ message: "Choose a valid product verification status." });
  }

  try {
    const updated = await pool.query(
      `UPDATE products
       SET verification_status = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING *;`,
      [verificationStatus, id]
    );
    if (updated.rows.length === 0) {
      return res.status(404).json({ message: "Product not found." });
    }

    await logAudit(pool, {
      adminId: req.userId,
      action: "product_verification_status_changed",
      targetType: "product",
      targetId: id,
      metadata: { verification_status: verificationStatus },
    });
    await logActivity(pool, {
      actorId: req.userId,
      actorRole: "admin",
      action: "product_verification_status_changed",
      entityType: "product",
      entityId: id,
      details: { verification_status: verificationStatus },
    });

    res.json(updated.rows[0]);
  } catch (err) {
    console.error("Update product verification status error:", err);
    res.status(500).json({ message: "Could not update product verification status." });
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
    remove: "removed",
  };

  try {
    const existing = await pool.query(
      `SELECT p.*, s.user_id AS seller_user_id, s.status AS seller_status
       FROM products p
       LEFT JOIN sellers s ON s.id = p.seller_id
       WHERE p.id = $1;`,
      [id]
    );
    if (existing.rows.length === 0) return res.status(404).json({ message: "Product not found." });
    const prod = existing.rows[0];

    let nextStatus = prod.status;
    let nextActive = prod.is_active;
    let nextDeleted = Boolean(prod.is_deleted);
    if (action && statusMap[action]) {
      nextStatus = statusMap[action];
      if (action === "approve") nextActive = true;
      if (action === "suspend") nextActive = false;
      if (action === "remove") {
        nextActive = false;
        nextDeleted = true;
      }
      if ((action === "reject" || action === "request_correction") && !reason) {
        return res.status(400).json({ message: "A reason is required for rejection or correction requests." });
      }
      if (action === "remove" && !reason) {
        return res.status(400).json({ message: "A reason is required to remove a product." });
      }
    }

    const nextCatId = Number.isInteger(categoryId) && categoryId > 0 ? categoryId : prod.category_id;
    const nextVerificationStatus =
      action === "approve" &&
      prod.status !== "approved" &&
      prod.seller_status === "approved" &&
      prod.verification_status === "verification_in_progress"
        ? "verified"
        : prod.verification_status;
    const upd = await pool.query(
      `UPDATE products
       SET verification_status = $1,
           status = $2,
           is_active = $3,
           category_id = $4,
           rejection_reason = $5,
           is_deleted = $6,
           removed_at = CASE WHEN $6 THEN COALESCE(removed_at, NOW()) ELSE removed_at END,
           updated_at = NOW()
       WHERE id = $7
       RETURNING *;`,
      [
        nextVerificationStatus,
        nextStatus,
        nextActive,
        nextCatId,
        action === "approve" ? null : reason || prod.rejection_reason,
        nextDeleted,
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
      metadata: { category_id: nextCatId, status: nextStatus, verification_status: nextVerificationStatus },
    });
    await logActivity(pool, {
      actorId: req.userId,
      actorRole: "admin",
      action: action ? `product_${action}` : "product_reassign_category",
      entityType: "product",
      entityId: id,
      details: { category_id: nextCatId, status: nextStatus, verification_status: nextVerificationStatus, reason },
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
                    'id', i.id, 'product_id', i.product_id, 'seller_id', i.seller_id, 'product_name', i.product_name,
                    'quantity', i.quantity, 'line_total', i.line_total, 'status', i.status,
                    'seller_name', COALESCE(s.store_name, 'BuyWise Direct'),
                    'cod_code_expires_at', confirmation.expires_at,
                    'cod_code_issued_at', confirmation.last_issued_at,
                    'cod_failed_attempts', confirmation.failed_attempts,
                    'cod_driver_confirmed_at', confirmation.driver_confirmed_at,
                    'cod_driver_confirmed_by', driver_confirmer.username
                  )
                ) FILTER (WHERE i.id IS NOT NULL), '[]'
                ) AS items,
                COALESCE(
                  (
                    SELECT json_agg(
                      json_build_object(
                        'order_item_id', h.order_item_id,
                        'product_name', oi.product_name,
                        'note', h.note,
                        'reported_by', reporter.username,
                        'created_at', h.created_at
                      ) ORDER BY h.created_at DESC, h.id DESC
                    )
                    FROM order_status_history h
                    LEFT JOIN order_items oi ON oi.id = h.order_item_id
                    LEFT JOIN users reporter ON reporter.id = h.changed_by
                    WHERE h.order_id = o.id AND h.status = 'payment_reported'
                  ),
                  '[]'
                  ) AS cod_collection_reports,
              COALESCE(
                  (
                    SELECT json_agg(
                      json_build_object(
                        'id', h.id,
                        'status', h.status,
                        'note', h.note,
                        'created_at', h.created_at,
                        'order_item_id', h.order_item_id,
                        'product_name', history_item.product_name,
                        'changed_by', actor.username
                      ) ORDER BY h.created_at ASC, h.id ASC
                    )
                    FROM order_status_history h
                    LEFT JOIN order_items history_item ON history_item.id = h.order_item_id
                    LEFT JOIN users actor ON actor.id = h.changed_by
                    WHERE h.order_id = o.id
                  ),
                  '[]'
              ) AS status_history
       FROM orders o
       JOIN users u ON u.id = o.user_id
       LEFT JOIN order_items i ON i.order_id = o.id
       LEFT JOIN sellers s ON s.id = i.seller_id
       LEFT JOIN cod_delivery_confirmations confirmation ON confirmation.order_item_id = i.id
       LEFT JOIN users driver_confirmer ON driver_confirmer.id = confirmation.driver_confirmed_by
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

// GET /api/admin/receipts
exports.listCodReceipts = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT oi.id AS order_item_id, oi.order_id, oi.product_name, oi.quantity,
              oi.line_total, oi.status AS item_status, o.created_at AS order_created_at,
              o.updated_at AS order_updated_at, o.status AS order_status,
              o.payment_status, o.total AS order_total,
              buyer.username AS customer_name, buyer.email AS customer_email,
              COALESCE(s.store_name, 'BuyWise Direct') AS seller_name,
              confirmation.expires_at AS code_expires_at,
              confirmation.last_issued_at AS code_issued_at,
              confirmation.failed_attempts,
              confirmation.driver_confirmed_at,
              driver_confirmer.username AS driver_confirmed_by,
              COALESCE(
                (
                  SELECT json_agg(json_build_object(
                    'status', h.status, 'note', h.note, 'created_at', h.created_at,
                    'actor', actor.username
                  ) ORDER BY h.created_at ASC, h.id ASC)
                  FROM order_status_history h
                  LEFT JOIN users actor ON actor.id = h.changed_by
                  WHERE h.order_id = o.id
                    AND (h.order_item_id = oi.id OR (h.order_item_id IS NULL AND h.status IN ('payment_collected', 'payment_refunded')))
                ),
                '[]'
              ) AS handoff_history
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN users buyer ON buyer.id = o.user_id
       LEFT JOIN sellers s ON s.id = oi.seller_id
       LEFT JOIN cod_delivery_confirmations confirmation ON confirmation.order_item_id = oi.id
       LEFT JOIN users driver_confirmer ON driver_confirmer.id = confirmation.driver_confirmed_by
       WHERE o.payment_method = 'cash_on_delivery'
       ORDER BY o.created_at DESC, oi.id DESC;`
    );
    res.json(rows);
  } catch (err) {
    console.error("Admin COD receipts error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// PATCH /api/admin/orders/:id/status
exports.updateOrderStatus = async (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body.status || "").trim().toLowerCase();
  const note = String(req.body.note || "").trim() || `Admin updated status to ${status}.`;
  const valid = ["pending", "placed", "confirmed", "processing", "packed", "shipped", "out_for_delivery", "delivered", "cancelled", "returned", "refunded"];
  if (!Number.isInteger(id) || id <= 0 || !valid.includes(status)) {
    return res.status(400).json({ message: "Invalid order or status." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query(
      "SELECT * FROM orders WHERE id = $1 FOR UPDATE;",
      [id]
    );
    if (found.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Order not found." });
    }
    const currentOrder = found.rows[0];
    if (currentOrder.status === status) {
      await client.query("COMMIT");
      return res.json(currentOrder);
    }
    if (currentOrder.status === "cancelled") {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "Cancelled orders cannot be reopened." });
    }
    if (status === "refunded" && currentOrder.payment_status !== "collected") {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "An order can only be refunded after COD collection is verified." });
    }
    if (status === "delivered" && found.rows[0].payment_method === "cash_on_delivery") {
      const handoffs = await client.query(
        `SELECT oi.status, confirmation.driver_confirmed_at
         FROM order_items oi
         LEFT JOIN cod_delivery_confirmations confirmation ON confirmation.order_item_id = oi.id
         WHERE oi.order_id = $1 AND oi.status <> 'cancelled';`,
        [id]
      );
      if (handoffs.rows.length === 0 || handoffs.rows.some((item) => !item.driver_confirmed_at)) {
        await client.query("ROLLBACK");
        return res.status(409).json({ message: "Delivery staff must verify each COD handoff before the order can be marked delivered." });
      }
    }

    let cancellationItems = [];
    if (status === "cancelled") {
      const currentItems = await client.query(
        "SELECT id, product_id, seller_id, quantity, status FROM order_items WHERE order_id = $1;",
        [id]
      );
      const cancellableStatuses = ["pending", "placed", "confirmed", "processing", "packed"];
      if (
        !cancellableStatuses.includes(found.rows[0].status) ||
        currentItems.rows.length === 0 ||
        currentItems.rows.some((item) => ["shipped", "out_for_delivery", "delivered"].includes(item.status))
      ) {
        await client.query("ROLLBACK");
        return res.status(409).json({ message: "This order can't be cancelled after fulfilment has progressed." });
      }

      cancellationItems = currentItems.rows;
      for (const item of cancellationItems) {
        if (!item.product_id) continue;
        const stock = await client.query(
          "UPDATE products SET stock = stock + $1, updated_at = NOW() WHERE id = $2 RETURNING stock;",
          [item.quantity, item.product_id]
        );
        if (stock.rows.length > 0) {
          await client.query(
            `INSERT INTO inventory_movements
               (product_id, seller_id, change_amount, previous_stock, new_stock, reason, reference_id, created_by)
             VALUES ($1,$2,$3,$4,$5,'order_cancelled',$6,$7);`,
            [
              item.product_id,
              item.seller_id,
              item.quantity,
              stock.rows[0].stock - item.quantity,
              stock.rows[0].stock,
              id,
              req.userId,
            ]
          );
        }
      }
    }

    const upd = await client.query(
      `UPDATE orders
       SET status = CAST($1 AS VARCHAR(30)),
           payment_status = CASE WHEN CAST($1 AS TEXT) = 'refunded' THEN 'refunded'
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
    if (status === "cancelled") {
      const sellerUsers = await client.query(
        `SELECT DISTINCT s.user_id
         FROM order_items oi
         JOIN sellers s ON s.id = oi.seller_id
         WHERE oi.order_id = $1;`,
        [id]
      );
      for (const seller of sellerUsers.rows) {
        await createNotification(client, {
          userId: seller.user_id,
          title: `Order #${id} cancelled`,
          message: "Marketplace staff cancelled this order. Inventory has been restored.",
          type: "order",
          link: "/seller/products",
        });
      }
    }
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
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query(
      `SELECT id, user_id, status, payment_status
       FROM orders
       WHERE id = $1 AND payment_method = 'cash_on_delivery'
       FOR UPDATE;`,
      [id]
    );
    if (found.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "COD order not found." });
    }

    const order = found.rows[0];
    if (order.payment_status === paymentStatus) {
      await client.query("COMMIT");
      return res.json(order);
    }
    if (paymentStatus === "collected" && order.status !== "delivered") {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "COD can only be marked collected after delivery is confirmed." });
    }
    if (paymentStatus === "collected") {
      const items = await client.query(
        `SELECT oi.id, oi.status, confirmation.driver_confirmed_at
         FROM order_items oi
         LEFT JOIN cod_delivery_confirmations confirmation ON confirmation.order_item_id = oi.id
         WHERE oi.order_id = $1 AND oi.status <> 'cancelled';`,
        [id]
      );
      if (
        items.rows.length === 0 ||
        items.rows.some((item) =>
          item.status !== "delivered" ||
          !item.driver_confirmed_at
        )
      ) {
        await client.query("ROLLBACK");
        return res.status(409).json({
          message: "Delivery staff PIN verification is required for every delivered item.",
        });
      }
    }
    if (paymentStatus === "refunded" && order.payment_status !== "collected") {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "Only a verified COD collection can be refunded." });
    }
    if (paymentStatus === "pending" && order.payment_status !== "pending") {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "A verified COD collection cannot be reset to pending." });
    }
    const result = await client.query(
      `UPDATE orders SET payment_status = $1, updated_at = NOW()
       WHERE id = $2 RETURNING *;`,
      [paymentStatus, id]
    );
    const historyStatus = paymentStatus === "collected"
      ? "payment_collected"
      : paymentStatus === "refunded"
        ? "payment_refunded"
        : "payment_pending";
    const historyNote = paymentStatus === "collected"
      ? "Cash on Delivery was recorded after delivery staff verified the customer PIN and reported cash collected."
      : paymentStatus === "refunded"
        ? "COD payment refund recorded by marketplace staff."
        : "COD payment status reset to pending by marketplace staff.";
    await client.query(
      "INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES ($1, $2, $3, $4);",
      [id, historyStatus, historyNote, req.userId]
    );
    await createNotification(client, {
      userId: order.user_id,
      title: `Order #${id} payment ${paymentStatus}`,
      message: historyNote,
      type: "order",
      link: `/orders/${id}`,
    });

    const sellerUsers = await client.query(
      `SELECT DISTINCT s.user_id
       FROM order_items oi
       JOIN sellers s ON s.id = oi.seller_id
       WHERE oi.order_id = $1;`,
      [id]
    );
    for (const seller of sellerUsers.rows) {
      await createNotification(client, {
        userId: seller.user_id,
        title: `Order #${id} payment ${paymentStatus}`,
        message: historyNote,
        type: "order",
        link: "/seller/products",
      });
    }

    await logAudit(client, {
      adminId: req.userId,
      action: "cod_payment_status_updated",
      targetType: "order",
      targetId: id,
      metadata: {
        previousStatus: order.payment_status,
        paymentStatus,
      },
    });
    await client.query("COMMIT");
    res.json(result.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Update COD payment status error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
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
      `SELECT r.*, u.username AS reporter_username, u.email AS reporter_email, u.name AS reporter_name,
              o.status AS order_status,
              order_items.product_names AS order_products
       FROM reports r
       LEFT JOIN users u ON u.id = r.reporter_id
       LEFT JOIN orders o ON r.target_type = 'order' AND o.id = r.target_id
       LEFT JOIN LATERAL (
         SELECT string_agg(oi.product_name, ', ' ORDER BY oi.id) AS product_names
         FROM order_items oi
         WHERE oi.order_id = r.target_id
       ) order_items ON TRUE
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
  if (["resolved", "dismissed"].includes(status) && !resolutionNote) {
    return res.status(400).json({ message: "Add a resolution note before closing a report." });
  }
  if (resolutionNote && resolutionNote.length > 500) {
    return res.status(400).json({ message: "Resolution notes must be 500 characters or fewer." });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const snapshot = await client.query(
      "SELECT * FROM reports WHERE id = $1;",
      [id]
    );
    if (snapshot.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Report not found." });
    }
    const reportSnapshot = snapshot.rows[0];
    const isCancellationRequest =
      reportSnapshot.target_type === "order" &&
      reportSnapshot.reason === "Order cancellation request";
    let cancellationOrder = null;
    if (isCancellationRequest && status === "resolved") {
      const orderResult = await client.query(
        "SELECT * FROM orders WHERE id = $1 FOR UPDATE;",
        [reportSnapshot.target_id]
      );
      cancellationOrder = orderResult.rows[0] || null;
    }
    const found = await client.query(
      "SELECT * FROM reports WHERE id = $1 FOR UPDATE;",
      [id]
    );
    const currentReport = found.rows[0];
    if (!currentReport) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Report not found." });
    }
    if (
      isCancellationRequest &&
      !["open", "investigating"].includes(currentReport.status)
    ) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "This cancellation request has already been decided." });
    }

    if (isCancellationRequest && status === "resolved") {
      const items = await client.query(
        "SELECT id, status FROM order_items WHERE order_id = $1 FOR UPDATE;",
        [currentReport.target_id]
      );
      if (
        !cancellationOrder ||
        items.rows.length === 0 ||
        !items.rows.some((item) => ["shipped", "out_for_delivery"].includes(item.status)) ||
        items.rows.some((item) => item.status === "delivered") ||
        cancellationOrder.payment_status !== "pending" ||
        ["cancelled", "delivered", "returned", "refunded"].includes(cancellationOrder.status)
      ) {
        await client.query("ROLLBACK");
        return res.status(409).json({
          message: "This order can no longer be cancelled through the request. Check its delivery and payment status.",
        });
      }

      await client.query(
        `UPDATE orders
         SET status = 'cancelled', cancelled_at = NOW(), updated_at = NOW()
         WHERE id = $1;`,
        [currentReport.target_id]
      );
      await client.query(
        "UPDATE order_items SET status = 'cancelled', updated_at = NOW() WHERE order_id = $1;",
        [currentReport.target_id]
      );
      await client.query(
        `INSERT INTO order_status_history (order_id, status, note, changed_by)
         VALUES ($1, 'cancelled', $2, $3);`,
        [
          currentReport.target_id,
          `Cancellation request #${id} approved. Parcel recovery must be coordinated. ${resolutionNote}`,
          req.userId,
        ]
      );
    } else if (isCancellationRequest && status === "dismissed") {
      await client.query(
        `INSERT INTO order_status_history (order_id, status, note, changed_by)
         VALUES ($1, 'cancellation_request_rejected', $2, $3);`,
        [
          currentReport.target_id,
          `Cancellation request #${id} declined. ${resolutionNote}`,
          req.userId,
        ]
      );
    }

    const upd = await client.query(
      `UPDATE reports
       SET status = $1::varchar, resolution_note = $2,
           resolved_by = CASE WHEN $1::varchar IN ('resolved','dismissed') THEN $3::integer ELSE NULL END,
           resolved_at = CASE WHEN $1::varchar IN ('resolved','dismissed') THEN NOW() ELSE NULL END,
           updated_at = NOW()
       WHERE id = $4
       RETURNING *;`,
      [status, resolutionNote, req.userId, id]
    );
    const report = upd.rows[0];
    if (report.reporter_id) {
      const cancellationOutcome = isCancellationRequest && ["resolved", "dismissed"].includes(status);
      await createNotification(client, {
        userId: report.reporter_id,
        title: cancellationOutcome
          ? `Cancellation request ${status === "resolved" ? "approved" : "declined"} for order #${report.target_id}`
          : `Update on your ${report.target_type} report`,
        message: cancellationOutcome
          ? `${status === "resolved" ? "Your order is cancelled. The seller and BuyWise team will coordinate parcel recovery." : "Your order remains active; the cancellation request was declined."}${resolutionNote ? ` ${resolutionNote}` : ""}`
          : `Your report is ${status.replace(/_/g, " ")}.${resolutionNote ? ` ${resolutionNote}` : ""}`,
        type: "report",
        link: report.target_type === "order" && report.target_id
          ? `/orders/${report.target_id}`
          : "/cart",
      });
    }

    const sellerUsers = await client.query(
      `SELECT DISTINCT COALESCE(s.seller_user_id, s.user_id) AS user_id
       FROM sellers s
       WHERE s.id = $1
       UNION
       SELECT DISTINCT COALESCE(s.seller_user_id, s.user_id) AS user_id
       FROM report_seller_recipients recipients
       JOIN sellers s ON s.id = recipients.seller_id
       WHERE recipients.report_id = $2;`,
      [report.seller_id, id]
    );
    for (const seller of sellerUsers.rows) {
      await createNotification(client, {
        userId: seller.user_id,
        title: isCancellationRequest
          ? `Cancellation request ${status === "resolved" ? "approved" : status === "dismissed" ? "declined" : "updated"} for order #${report.target_id}`
          : "BuyWise updated a customer report",
        message: isCancellationRequest
          ? `The cancellation request is ${status.replace(/_/g, " ")}.${resolutionNote ? ` ${resolutionNote}` : ""}`
          : `Report #${id} is ${status.replace(/_/g, " ")}.${resolutionNote ? ` ${resolutionNote}` : ""}`,
        type: "report",
        link: "/seller/products",
      });
    }

    await logAudit(client, {
      adminId: req.userId,
      action: isCancellationRequest ? `cancellation_request_${status}` : `report_${status}`,
      targetType: "report",
      targetId: id,
      reason: resolutionNote,
    });
    await client.query("COMMIT");
    res.json(report);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Resolve report error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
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
        `SELECT a.*, u.username AS admin_username, u.email AS admin_email
         FROM audit_logs a
         LEFT JOIN users u ON u.id = a.admin_id
         ORDER BY a.created_at DESC;`
      ),
      pool.query(
        `SELECT l.*, u.username AS actor_username, u.email AS actor_email
         FROM activity_logs l
         LEFT JOIN users u ON u.id = l.actor_id
         ORDER BY l.created_at DESC;`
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
    const search = String(req.query.search || "").trim();
    const params = [];
    const where = [];
    if (status) {
      params.push(status);
      where.push(`o.status = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      where.push(`(CAST(o.id AS TEXT) ILIKE $${params.length} OR COALESCE(u.username,'') ILIKE $${params.length} OR COALESCE(u.email,'') ILIKE $${params.length} OR EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.product_name ILIKE $${params.length}))`);
    }
    const { rows } = await pool.query(
      `SELECT o.id AS order_id, o.created_at, o.status, o.payment_status, o.total,
              u.username AS customer, u.email AS customer_email,
              o.ship_receiver_name, o.ship_phone, o.ship_address,
              i.product_name, i.quantity, i.line_total,
              COALESCE(s.store_name, 'BuyWise Direct') AS store_name
       FROM orders o JOIN users u ON u.id = o.user_id
       LEFT JOIN order_items i ON i.order_id = o.id
       LEFT JOIN sellers s ON s.id = i.seller_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY o.created_at DESC, o.id DESC;`,
      params
    );
    sendCsv(res, "orders.csv", [
      { key: "order_id", label: "Order ID" }, { key: "product_name", label: "Product" },
      { key: "store_name", label: "Store" }, { key: "quantity", label: "Quantity" },
      { key: "line_total", label: "Item total" }, { key: "ship_address", label: "Delivery address" },
      { key: "created_at", label: "Date" },
      { key: "status", label: "Status" }, { key: "payment_status", label: "Payment status" },
      { key: "total", label: "Order total" }, { key: "customer", label: "Customer" },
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
      where.push(`(u.name ILIKE $${params.length} OR u.username ILIKE $${params.length} OR COALESCE(u.email,'') ILIKE $${params.length} OR COALESCE(u.phone,'') ILIKE $${params.length} OR EXISTS (SELECT 1 FROM sellers sx WHERE (sx.seller_user_id = u.id OR sx.user_id = u.id) AND sx.store_name ILIKE $${params.length}))`);
    }
    if (role && ["customer", "seller", "admin", "delivery"].includes(role)) {
      params.push(role);
      where.push(role === "seller"
        ? `(u.role = $${params.length} OR EXISTS (SELECT 1 FROM sellers sx WHERE sx.seller_user_id = u.id OR sx.user_id = u.id))`
        : `u.role = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const { rows } = await pool.query(
      `SELECT u.id, u.name, u.email, u.phone, u.role, u.status, u.last_login_at, u.last_logout_at, u.created_at
       FROM users u ${whereSql}
       ORDER BY u.created_at DESC;`,
      params
    );
    const dateTag = new Date().toISOString().slice(0, 10);
    sendCsv(res, `buywise-users-${dateTag}.csv`, [
      { key: "id", label: "user_id" },
      { key: "name", label: "name" },
      { key: "email", label: "email" },
      { key: "phone", label: "phone" },
      { key: "role", label: "role" },
      { key: "status", label: "status" },
      { key: "last_login_at", label: "last_login_at" },
      { key: "last_logout_at", label: "last_logout_at" },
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
    const search = String(req.query.search || "").trim();
    const params = [];
    const where = [];
    if (status) {
      params.push(status);
      where.push(`p.status = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      where.push(`(p.name ILIKE $${params.length} OR COALESCE(s.store_name,'') ILIKE $${params.length} OR COALESCE(c.name,'') ILIKE $${params.length})`);
    }
    const { rows } = await pool.query(
      `SELECT p.id, p.name, p.brand, c.name AS category, p.price, p.stock,
              p.status, p.is_active, p.is_deleted, p.created_at, p.removed_at,
              s.store_name AS seller
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN sellers s ON s.id = p.seller_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY p.id DESC;`,
      params
    );
    sendCsv(res, "products.csv", [
      { key: "id", label: "ID" }, { key: "name", label: "Product" },
      { key: "brand", label: "Brand" }, { key: "category", label: "Category" },
      { key: "price", label: "Price" }, { key: "stock", label: "Stock" },
      { key: "status", label: "Status" }, { key: "is_active", label: "Active" },
      { key: "seller", label: "Seller" }, { key: "created_at", label: "Date added" },
      { key: "removed_at", label: "Date removed" }, { key: "is_deleted", label: "Removed" },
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
      `SELECT a.id, u.username AS actor, 'admin'::text AS actor_role, a.action,
              a.target_type AS entity_type, a.target_id AS entity_id,
              a.reason, a.metadata AS details, a.created_at
       FROM audit_logs a LEFT JOIN users u ON u.id = a.admin_id
       UNION ALL
       SELECT l.id, u.username AS actor, l.actor_role, l.action,
              l.entity_type, l.entity_id, NULL::text AS reason,
              l.details, l.created_at
       FROM activity_logs l LEFT JOIN users u ON u.id = l.actor_id
       ORDER BY created_at DESC;`
    );
    sendCsv(res, "activity.csv", [
      { key: "id", label: "ID" }, { key: "actor", label: "Actor" },
      { key: "actor_role", label: "Role" }, { key: "action", label: "Action" },
      { key: "entity_type", label: "Entity" }, { key: "entity_id", label: "Entity ID" },
      { key: "reason", label: "Reason" }, { key: "details", label: "Details" },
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
              p.short_description AS product_summary,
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
    let effectiveHotspots;
    try {
      effectiveHotspots = normalizeModelHotspots(
        req.body.model_hotspots !== undefined
          ? req.body.model_hotspots
          : cur.model_hotspots
      );
    } catch (err) {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: err.message });
    }

    if (nextStatus === "ready" && !effectiveModelUrl) {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: "Attach a completed .glb 3D model before marking Ready." });
    }
    if (nextStatus === "ready" && !hasPublishableModelHotspots(effectiveHotspots)) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        message: "Generate at least one clickable point and add a description to every feature before publishing.",
      });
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
           model_hotspots = $5::jsonb,
           reviewed_by = $6,
           updated_at = NOW(),
           completed_at = CASE WHEN $1::text = 'ready' THEN COALESCE(completed_at, NOW()) ELSE completed_at END,
           published_at = CASE WHEN $1::text = 'ready' THEN NOW() ELSE NULL END
       WHERE id = $7
       RETURNING *;`,
      [nextStatus, effectiveAdminNote, effectiveModelUrl, effectiveObjectKey, JSON.stringify(effectiveHotspots), req.userId, id]
    );

    if (nextStatus === "ready") {
      await client.query(
        "UPDATE products SET model_3d = $1, model_hotspots = $2::jsonb, updated_at = NOW() WHERE id = $3;",
        [effectiveModelUrl, JSON.stringify(effectiveHotspots), cur.product_id]
      );
    } else if (cur.status === "ready" && nextStatus !== "ready") {
      await client.query(
        "UPDATE products SET model_3d = NULL, model_hotspots = '[]'::jsonb, updated_at = NOW() WHERE id = $1;",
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

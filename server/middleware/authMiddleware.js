const jwt = require("jsonwebtoken");
const pool = require("../config/db");

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: "Please log in." });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const { rows } = await pool.query(
      "SELECT id, role, status FROM users WHERE id = $1;",
      [payload.id]
    );
    if (rows.length === 0) {
      return res.status(401).json({ message: "Account not found. Please log in again." });
    }
    const requestPath = req.originalUrl || req.url || "";
    const isSuspendedSellerReadOnlyRequest =
      rows[0].role === "seller" &&
      (rows[0].status === "suspended") &&
      (/^\/api\/seller\/reports(?:\/|$)/.test(requestPath) ||
       /^\/api\/auth\/me(?:\/|$)/.test(requestPath));
    const isSuspendedAccountStatusRequest =
      rows[0].status === "suspended" &&
      (/^\/api\/auth\/me(?:\/|$)/.test(requestPath) ||
       /^\/api\/auth\/logout(?:\/|$)/.test(requestPath) ||
       /^\/api\/notifications(?:\/|$)/.test(requestPath));
    if (rows[0].status !== "active" && !isSuspendedSellerReadOnlyRequest && !isSuspendedAccountStatusRequest) {
      return res.status(403).json({ message: "Your account is suspended. Contact support." });
    }
    req.userId = rows[0].id;
    req.userRole = rows[0].role;
    req.userStatus = rows[0].status;
    next();
  } catch (err) {
    res.status(401).json({ message: "Session expired. Please log in again." });
  }
}

async function optionalAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return next();
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const { rows } = await pool.query(
      "SELECT id, role, status FROM users WHERE id = $1;",
      [payload.id]
    );
    if (rows.length > 0 && rows[0].status === "active") {
      req.userId = rows[0].id;
      req.userRole = rows[0].role;
    }
  } catch {
    // ignore invalid optional token
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.userRole || !roles.includes(req.userRole)) {
      return res.status(403).json({ message: "Access denied." });
    }
    next();
  };
}

async function requireApprovedSeller(req, res, next) {
  if (req.userRole !== "seller") {
    return res.status(403).json({ message: "Seller account required." });
  }

  try {
    const { rows } = await pool.query(
      `SELECT * FROM sellers
       WHERE seller_user_id = $1
          OR (seller_user_id IS NULL AND user_id = $1)
       ORDER BY CASE WHEN seller_user_id = $1 THEN 0 ELSE 1 END
       LIMIT 1;`,
      [req.userId]
    );
    if (rows.length === 0) {
      return res.status(403).json({ message: "Seller account required." });
    }
    if (rows[0].status !== "approved") {
      return res.status(403).json({
        message: `Seller account is ${rows[0].status}. Only approved sellers can perform this action.`,
      });
    }
    req.seller = rows[0];
    next();
  } catch (err) {
    console.error("Seller check error:", err);
    res.status(500).json({ message: "Server Error" });
  }
}

async function requireSellerAccount(req, res, next) {
  if (req.userRole !== "seller") {
    return res.status(403).json({ message: "Seller account required." });
  }
  try {
    const { rows } = await pool.query(
      `SELECT * FROM sellers
       WHERE seller_user_id = $1
          OR (seller_user_id IS NULL AND user_id = $1)
       ORDER BY CASE WHEN seller_user_id = $1 THEN 0 ELSE 1 END
       LIMIT 1;`,
      [req.userId]
    );
    if (rows.length === 0) {
      return res.status(403).json({ message: "Seller account required." });
    }
    req.seller = rows[0];
    next();
  } catch (err) {
    console.error("Seller account error:", err);
    res.status(500).json({ message: "Server Error" });
  }
}

module.exports = requireAuth;
module.exports.requireAuth = requireAuth;
module.exports.optionalAuth = optionalAuth;
module.exports.requireRole = requireRole;
module.exports.requireApprovedSeller = requireApprovedSeller;
module.exports.requireSellerAccount = requireSellerAccount;

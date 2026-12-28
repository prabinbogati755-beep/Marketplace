const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
const pool = require("../config/db");
const { logActivity } = require("../utils/logger");
const googleClient = new OAuth2Client();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-z0-9_]{3,20}$/;
const PHONE_REGEX = /^9[78]\d{8}$/; // Nepal mobile: 98XXXXXXXX or 97XXXXXXXX

const USERNAME_RULE =
  "Username must be 3-20 characters: letters, numbers or underscore.";

function normalizePhone(raw) {
  let p = String(raw || "").replace(/[\s-]/g, "");
  if (p.startsWith("+977")) p = p.slice(4);
  else if (p.startsWith("977") && p.length === 13) p = p.slice(3);
  return p;
}

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" });

const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  username: u.username,
  email: u.email,
  phone: u.phone,
  avatar_url: u.avatar_url || null,
  role: u.role || "customer",
  status: u.status || "active",
  status_reason: u.status_reason || null,
  gender: u.gender || null,
  country: u.country || "Nepal",
  linked_user_id: u.linked_user_id || null,
  created_at: u.created_at || null,
  last_login_at: u.last_login_at || null,
});

// ram -> ram1, ram_42, ram57 ... only ones nobody has taken
async function suggestUsernames(base) {
  const root = base.slice(0, 16);
  const rnd = () => Math.floor(10 + Math.random() * 90);
  const candidates = [
    ...new Set([
      `${root}1`,
      `${root}_${rnd()}`,
      `${root}${rnd()}`,
      `${root}2`,
      `${root}_${rnd()}`,
      `${root}${rnd()}${rnd()}`,
    ]),
  ];
  const { rows } = await pool.query(
    "SELECT LOWER(username) AS u FROM users WHERE LOWER(username) = ANY($1);",
    [candidates]
  );
  const taken = new Set(rows.map((r) => r.u));
  return candidates.filter((c) => !taken.has(c)).slice(0, 3);
}

// which field caused a unique-violation (23505)
function duplicateMessage(err) {
  const c = String(err.constraint || "");
  if (c.includes("username")) return "That username is already taken.";
  if (c.includes("phone")) return "An account with this phone number already exists.";
  return "An account with this email already exists.";
}

/* ---------------- email + password ---------------- */

exports.signup = async (req, res) => {
  try {
    const username = String(req.body.username || "").trim().toLowerCase();
    // only a username is asked for now; it doubles as the display name
    const name = String(req.body.name || "").trim() || username;
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (!USERNAME_REGEX.test(username)) {
      return res.status(400).json({ message: USERNAME_RULE });
    }
    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ message: "Please enter a valid email." });
    }
    if (password.length < 8) {
      return res
        .status(400)
        .json({ message: "Password must be at least 8 characters." });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await pool.query(
      `
      INSERT INTO users (name, username, email, password_hash)
      VALUES ($1, $2, $3, $4)
      RETURNING id, name, username, email, phone, role, status, created_at;
      `,
      [name, username, email, passwordHash]
    );

    await logActivity(pool, {
      actorId: result.rows[0].id,
      actorRole: "customer",
      action: "user_registered",
      entityType: "user",
      entityId: result.rows[0].id,
    });

    res.status(201).json({
      message: "Account created successfully.",
      user: result.rows[0],
    });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ message: duplicateMessage(err) });
    }
    console.error("Signup error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.login = async (req, res) => {
  try {
    const identifier = String(req.body.identifier || req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (!identifier || !password) {
      return res
        .status(400)
        .json({ message: "Please enter your email or seller ID and password." });
    }

    const result = await pool.query(
      `SELECT u.id, COALESCE(linked.name, u.name) AS name, u.username,
              COALESCE(linked.email, u.email) AS email,
              COALESCE(s.contact_phone, linked.phone, u.phone) AS phone,
              COALESCE(u.avatar_url, linked.avatar_url) AS avatar_url,
              u.role, u.status, u.status_reason, u.gender, u.country, u.linked_user_id,
              u.created_at, u.last_login_at, u.password_hash
       FROM users u
       LEFT JOIN users linked ON linked.id = u.linked_user_id
       LEFT JOIN LATERAL (
         SELECT candidate.contact_phone
         FROM sellers candidate
         WHERE candidate.seller_user_id = u.id
         ORDER BY candidate.id DESC
         LIMIT 1
       ) s ON TRUE
       WHERE LOWER(u.email) = $1
          OR (u.linked_user_id IS NOT NULL AND LOWER(u.username) = $1)
          OR (u.role = 'seller' AND LOWER(u.username) = $1)
       LIMIT 1;`,
      [identifier]
    );

    const user = result.rows[0];

    // Same message for wrong email or wrong password, so nobody can
    // find out which emails have accounts. Phone-only accounts have no
    // password_hash, so they can't log in this way.
    const passwordOk =
      user && user.password_hash
        ? await bcrypt.compare(password, user.password_hash)
        : false;

    if (!passwordOk) {
      return res.status(401).json({ message: "Invalid email or password." });
    }
    if (user.status && user.status !== "active" && user.role !== "seller") {
      return res.status(403).json({ message: "Your account is suspended. Contact admins@gmail.com for help." });
    }

    const loginUpdate = await pool.query(
      "UPDATE users SET last_login_at = NOW() WHERE id = $1 RETURNING last_login_at;",
      [user.id]
    );
    user.last_login_at = loginUpdate.rows[0].last_login_at;
    await logActivity(pool, {
      actorId: user.id,
      actorRole: user.role,
      action: "user_login",
      entityType: "user",
      entityId: user.id,
    });

    res.json({
      message: "Logged in successfully.",
      token: signToken(user.id),
      user: publicUser(user),
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.googleLogin = async (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const credential = String(req.body.credential || "");
  const requestedRole = req.body.role === "seller" ? "seller" : "customer";
  if (!clientId) {
    return res.status(503).json({ message: "Google sign-in is not configured." });
  }
  if (!credential) {
    return res.status(400).json({ message: "Google sign-in credential is required." });
  }

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: clientId,
    });
    payload = ticket.getPayload();
  } catch {
    return res.status(401).json({ message: "Google sign-in could not be verified." });
  }

  const email = String(payload?.email || "").trim().toLowerCase();
  const subject = String(payload?.sub || "");
  if (!email || !subject || payload.email_verified !== true) {
    return res.status(401).json({ message: "Use a Google account with a verified email." });
  }

  let db;
  try {
    db = await pool.connect();
    await db.query("BEGIN");
    const existing = await db.query(
      `SELECT id, name, username, email, phone, avatar_url, role, status,
              gender, country, linked_user_id, created_at, google_sub
       FROM users
       WHERE google_sub = $1 OR LOWER(email) = $2
       ORDER BY CASE WHEN google_sub = $1 THEN 0 ELSE 1 END
       FOR UPDATE;`,
      [subject, email]
    );

    if (existing.rows.length > 1) {
      await db.query("ROLLBACK");
      return res.status(409).json({
        message: "Multiple accounts use this email. Contact support to link Google sign-in.",
      });
    }

    let user = existing.rows[0];
    if (user?.status && user.status !== "active" && !(requestedRole === "seller" && user.status === "suspended")) {
      await db.query("ROLLBACK");
      return res.status(403).json({ message: "Your account is suspended. Contact admins@gmail.com for help." });
    }
    if (user?.google_sub && user.google_sub !== subject) {
      await db.query("ROLLBACK");
      return res.status(409).json({
        message: "This email is already linked to a different Google account.",
      });
    }

    if (user && requestedRole === "seller") {
      const sellerLogin = await db.query(
        `SELECT seller_user.id, COALESCE(linked.name, seller_user.name) AS name,
                seller_user.username,
                COALESCE(linked.email, seller_user.email) AS email,
                COALESCE(s.contact_phone, linked.phone, seller_user.phone) AS phone,
                COALESCE(seller_user.avatar_url, linked.avatar_url) AS avatar_url,
                seller_user.role, seller_user.status, seller_user.gender,
                seller_user.country, seller_user.linked_user_id, seller_user.created_at
         FROM users seller_user
         JOIN sellers s
           ON s.seller_user_id = seller_user.id
         LEFT JOIN users linked ON linked.id = seller_user.linked_user_id
         WHERE seller_user.role = 'seller'
             AND s.status IN ('approved', 'suspended')
           AND (seller_user.id = $1 OR seller_user.linked_user_id = $1)
         ORDER BY CASE WHEN seller_user.id = $1 THEN 0 ELSE 1 END, s.id DESC
         LIMIT 1
         FOR UPDATE OF seller_user;`,
        [user.id]
      );

      if (!sellerLogin.rows.length) {
        await db.query("ROLLBACK");
        return res.status(403).json({
          message: "This Google account is not linked to an approved seller account.",
        });
      }

      if (!user.google_sub) {
        await db.query(
          "UPDATE users SET google_sub = $1, updated_at = NOW() WHERE id = $2;",
          [subject, user.id]
        );
      }
      user = sellerLogin.rows[0];
    } else if (user) {
      if (!user.google_sub) {
        const linked = await db.query(
          "UPDATE users SET google_sub = $1, updated_at = NOW() WHERE id = $2 RETURNING *;",
          [subject, user.id]
        );
        user = { ...user, ...linked.rows[0] };
      }
    } else {
      if (requestedRole === "seller") {
        await db.query("ROLLBACK");
        return res.status(403).json({
          message: "No approved seller account is linked to this Google email.",
        });
      }

      const localPart = email.split("@")[0]
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, "")
        .slice(0, 16);
      const base =
        /^[a-z]/.test(localPart) && localPart.length >= 3
          ? localPart
          : `user${localPart}`;
      let username = "";
      for (let suffix = 0; suffix < 100; suffix += 1) {
        const tail = suffix === 0 ? "" : String(suffix + 1);
        const candidate = `${base.slice(0, 20 - tail.length)}${tail}` || "user";
        const taken = await db.query(
          "SELECT 1 FROM users WHERE LOWER(username) = $1;",
          [candidate]
        );
        if (!taken.rows.length) {
          username = candidate;
          break;
        }
      }
      if (!username) {
        await db.query("ROLLBACK");
        return res.status(503).json({
          message: "Could not create a username for this Google account. Please try again.",
        });
      }

      const name = String(payload.name || localPart || username).trim().slice(0, 100);
      const created = await db.query(
        `INSERT INTO users (name, username, email, avatar_url, google_sub)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, name, username, email, phone, avatar_url, role, status,
                   gender, country, linked_user_id, created_at;`,
        [name, username, email, payload.picture || null, subject]
      );
      user = created.rows[0];
    }

    const loginUpdate = await db.query(
      "UPDATE users SET last_login_at = NOW() WHERE id = $1 RETURNING last_login_at;",
      [user.id]
    );
    user.last_login_at = loginUpdate.rows[0].last_login_at;
    await db.query("COMMIT");
    await logActivity(pool, {
      actorId: user.id,
      actorRole: user.role,
      action: "user_login",
      entityType: "user",
      entityId: user.id,
    });
    res.json({
      message: "Logged in successfully.",
      token: signToken(user.id),
      user: publicUser(user),
    });
  } catch (err) {
    if (db) {
      await db.query("ROLLBACK").catch((rollbackError) => {
        console.error("Google login rollback error:", rollbackError.message);
      });
    }
    if (err.code === "23505") {
      return res.status(409).json({
        message: "This Google account is already linked to another user.",
      });
    }
    console.error("Google login error:", err);
    res.status(500).json({ message: "Google sign-in failed." });
  } finally {
    if (db) db.release();
  }
};

exports.me = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT u.id, COALESCE(linked.name, u.name) AS name, u.username,
              COALESCE(linked.email, u.email) AS email,
              COALESCE(s.contact_phone, linked.phone, u.phone) AS phone,
              COALESCE(u.avatar_url, linked.avatar_url) AS avatar_url,
              u.role, u.status, u.status_reason, u.gender, u.country, u.linked_user_id,
              u.created_at, u.last_login_at
       FROM users u
       LEFT JOIN users linked ON linked.id = u.linked_user_id
       LEFT JOIN LATERAL (
         SELECT candidate.contact_phone
         FROM sellers candidate
         WHERE candidate.seller_user_id = u.id
         ORDER BY candidate.id DESC
         LIMIT 1
       ) s ON TRUE
       WHERE u.id = $1;`,
      [req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "User not found." });
    }

    const sellerRes = await pool.query(
      `SELECT seller.id, seller.store_name, seller.store_slug, seller.status,
              seller.rejection_reason, seller.seller_user_id,
              seller_login.username AS seller_login_id,
              (seller_login.id IS NOT NULL AND seller_login.password_hash IS NULL) AS password_setup_pending
       FROM sellers seller
       LEFT JOIN users seller_login ON seller_login.id = seller.seller_user_id
       WHERE seller.seller_user_id = $1 OR seller.user_id = $1
       ORDER BY CASE WHEN seller.seller_user_id = $1 THEN 0 ELSE 1 END
       LIMIT 1;`,
      [req.userId]
    );

    res.json({
      user: publicUser(result.rows[0]),
      seller: sellerRes.rows[0] || null,
    });
  } catch (err) {
    console.error("Me error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.changePassword = async (req, res) => {
  try {
    const currentPassword = String(req.body.currentPassword || "");
    const newPassword = String(req.body.newPassword || "");

    if (newPassword.length < 8) {
      return res.status(400).json({ message: "New password must be at least 8 characters." });
    }

    const { rows } = await pool.query(
      "SELECT password_hash FROM users WHERE id = $1;",
      [req.userId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: "User not found." });
    }

    if (rows[0].password_hash) {
      const ok = await bcrypt.compare(currentPassword, rows[0].password_hash);
      if (!ok) {
        return res.status(401).json({ message: "Current password is incorrect." });
      }
    }

    const hash = await bcrypt.hash(newPassword, 12);
    await pool.query(
      "UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2;",
      [hash, req.userId]
    );

    await logActivity(pool, {
      actorId: req.userId,
      actorRole: req.userRole,
      action: "password_changed",
      entityType: "user",
      entityId: req.userId,
    });
    res.json({ message: "Password updated successfully." });
  } catch (err) {
    console.error("Change password error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

/* ---------------- username check ---------------- */

exports.checkUsername = async (req, res) => {
  try {
    const username = String(req.query.username || "").trim().toLowerCase();

    if (!USERNAME_REGEX.test(username)) {
      return res.json({ available: false, message: USERNAME_RULE, suggestions: [] });
    }

    const { rows } = await pool.query(
      "SELECT 1 FROM users WHERE LOWER(username) = $1;",
      [username]
    );

    if (rows.length === 0) {
      return res.json({ available: true, suggestions: [] });
    }

    res.json({
      available: false,
      message: "That username is taken.",
      suggestions: await suggestUsernames(username),
    });
  } catch (err) {
    console.error("Username check error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

/* ---------------- phone + OTP ---------------- */

exports.sendOtp = async (req, res) => {
  try {
    if (process.env.NODE_ENV === "production") {
      return res.status(503).json({
        message: "Phone verification is unavailable until SMS delivery is configured.",
      });
    }

    const phone = normalizePhone(req.body.phone);
    const username = String(req.body.username || "").trim().toLowerCase();

    if (!PHONE_REGEX.test(phone)) {
      return res
        .status(400)
        .json({ message: "Please enter a valid 10-digit mobile number." });
    }

    // when signing up, make sure the username is free before sending a code
    if (username) {
      if (!USERNAME_REGEX.test(username)) {
        return res.status(400).json({ message: USERNAME_RULE });
      }
      const taken = await pool.query(
        "SELECT 1 FROM users WHERE LOWER(username) = $1;",
        [username]
      );
      if (taken.rows.length > 0) {
        return res.status(409).json({ message: "That username is already taken." });
      }
    }

    // one code per minute per number
    const recent = await pool.query(
      `SELECT 1 FROM otp_codes
       WHERE phone = $1 AND created_at > NOW() - INTERVAL '60 seconds';`,
      [phone]
    );
    if (recent.rows.length > 0) {
      return res
        .status(429)
        .json({ message: "Please wait a minute before asking for another code." });
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = await bcrypt.hash(code, 10);

    await pool.query("DELETE FROM otp_codes WHERE phone = $1;", [phone]);
    await pool.query(
      `INSERT INTO otp_codes (phone, code_hash, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '5 minutes');`,
      [phone, codeHash]
    );

    // Development-only delivery until a real SMS provider is configured.
    console.log(`[OTP for testing] ${phone}: ${code}`);

    res.json({ message: "Code sent." });
  } catch (err) {
    console.error("Send OTP error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.logout = async (req, res) => {
  try {
    await pool.query("UPDATE users SET last_logout_at = NOW() WHERE id = $1;", [req.userId]);
    await logActivity(pool, {
      actorId: req.userId,
      actorRole: req.userRole,
      action: "user_logout",
      entityType: "user",
      entityId: req.userId,
    });
    res.json({ message: "Logged out." });
  } catch (err) {
    console.error("Logout error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.verifyOtp = async (req, res) => {
  try {
    const phone = normalizePhone(req.body.phone);
    const code = String(req.body.code || "").trim();
    const username = String(req.body.username || "").trim().toLowerCase();
    // only a username is asked for now; it doubles as the display name
    const name = String(req.body.name || "").trim() || username;

    if (!PHONE_REGEX.test(phone) || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ message: "Please enter the 6-digit code." });
    }

    const { rows } = await pool.query(
      "SELECT * FROM otp_codes WHERE phone = $1 ORDER BY id DESC LIMIT 1;",
      [phone]
    );
    const otp = rows[0];

    if (!otp || new Date(otp.expires_at) < new Date()) {
      return res
        .status(400)
        .json({ message: "This code has expired. Please ask for a new one." });
    }
    if (otp.attempts >= 5) {
      return res
        .status(429)
        .json({ message: "Too many wrong tries. Please ask for a new code." });
    }

    const ok = await bcrypt.compare(code, otp.code_hash);
    if (!ok) {
      await pool.query(
        "UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1;",
        [otp.id]
      );
      return res.status(400).json({ message: "Wrong code. Please try again." });
    }

    // the code is right: find the account, or create it when signing up
    const found = await pool.query(
      "SELECT id, name, username, email, phone, role, status FROM users WHERE phone = $1;",
      [phone]
    );
    let user = found.rows[0];

    if (user && user.status && user.status !== "active") {
      return res.status(403).json({ message: "Your account is suspended. Contact support." });
    }

    if (!user) {
      if (!username) {
        return res
          .status(404)
          .json({ message: "No account with this number. Please sign up first." });
      }
      if (!USERNAME_REGEX.test(username)) {
        return res.status(400).json({ message: USERNAME_RULE });
      }

      const created = await pool.query(
        `INSERT INTO users (name, username, phone)
         VALUES ($1, $2, $3)
         RETURNING id, name, username, email, phone, role, status;`,
        [name, username, phone]
      );
      user = created.rows[0];
    }

    const loginUpdate = await pool.query(
      "UPDATE users SET last_login_at = NOW() WHERE id = $1 RETURNING last_login_at;",
      [user.id]
    );
    user.last_login_at = loginUpdate.rows[0].last_login_at;
    await pool.query("DELETE FROM otp_codes WHERE phone = $1;", [phone]);
    await logActivity(pool, {
      actorId: user.id,
      actorRole: user.role,
      action: "user_login",
      entityType: "user",
      entityId: user.id,
    });

    res.json({
      message: "Logged in successfully.",
      token: signToken(user.id),
      user: publicUser(user),
    });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ message: duplicateMessage(err) });
    }
    console.error("Verify OTP error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};
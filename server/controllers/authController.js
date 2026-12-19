const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../config/db");
const {
  buildObjectKey,
  saveLocalObject,
  deleteStoredObject,
  validateAndDecodeImage,
} = require("../utils/storage");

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
  created_at: u.created_at || null,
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
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (!email || !password) {
      return res
        .status(400)
        .json({ message: "Please enter your email and password." });
    }

    const result = await pool.query(
      `SELECT id, name, username, email, phone, avatar_url, role, status, created_at, password_hash
       FROM users WHERE email = $1;`,
      [email]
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
    if (user.status && user.status !== "active") {
      return res.status(403).json({ message: "Your account is suspended. Contact support." });
    }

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

exports.me = async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, name, username, email, phone, avatar_url, role, status, created_at FROM users WHERE id = $1;",
      [req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "User not found." });
    }

    const sellerRes = await pool.query(
      "SELECT id, store_name, store_slug, status, rejection_reason FROM sellers WHERE user_id = $1;",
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

exports.updateProfile = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const phoneRaw = req.body.phone !== undefined ? normalizePhone(req.body.phone) : undefined;

    if (name && name.length < 2) {
      return res.status(400).json({ message: "Name must be at least 2 characters." });
    }
    if (phoneRaw !== undefined && phoneRaw !== "" && !PHONE_REGEX.test(phoneRaw)) {
      return res.status(400).json({ message: "Please enter a valid 10-digit mobile number." });
    }

    const current = await pool.query(
      "SELECT id, name, email, phone, avatar_url FROM users WHERE id = $1;",
      [req.userId]
    );
    if (current.rows.length === 0) {
      return res.status(404).json({ message: "User not found." });
    }
    const u = current.rows[0];

    const updated = await pool.query(
      `UPDATE users
       SET name = $1,
           phone = $2,
           updated_at = NOW()
       WHERE id = $3
       RETURNING id, name, username, email, phone, avatar_url, role, status, created_at;`,
      [
        name || u.name,
        phoneRaw !== undefined ? (phoneRaw || null) : u.phone,
        req.userId,
      ]
    );

    res.json({ message: "Profile updated.", user: publicUser(updated.rows[0]) });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ message: duplicateMessage(err) });
    }
    console.error("Update profile error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.uploadAvatar = async (req, res) => {
  try {
    const { data, fileName, mimeType } = req.body || {};
    const validated = validateAndDecodeImage({ data, fileName, mimeType });
    const objectKey = buildObjectKey("profile-photos", `user-${req.userId}`, validated.ext);
    const saved = await saveLocalObject(objectKey, validated.buffer);

    const prev = await pool.query(
      "SELECT avatar_object_key FROM users WHERE id = $1;",
      [req.userId]
    );
    const oldKey = prev.rows[0]?.avatar_object_key;

    const updated = await pool.query(
      `UPDATE users
       SET avatar_url = $1,
           avatar_object_key = $2,
           updated_at = NOW()
       WHERE id = $3
       RETURNING id, name, username, email, phone, avatar_url, role, status, created_at;`,
      [saved.url, saved.objectKey, req.userId]
    );

    if (oldKey && oldKey !== saved.objectKey) {
      deleteStoredObject(oldKey).catch(() => {});
    }

    res.json({
      message: "Profile photo updated.",
      avatar_url: saved.url,
      user: publicUser(updated.rows[0]),
    });
  } catch (err) {
    if (err.message && /allowed|valid|image|between/i.test(err.message)) {
      return res.status(400).json({ message: err.message });
    }
    console.error("Upload avatar error:", err);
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

    // TODO: replace with a real SMS service (Sparrow SMS, Aakash SMS...)
    console.log(`[OTP for testing] ${phone}: ${code}`);

    res.json({ message: "Code sent." });
  } catch (err) {
    console.error("Send OTP error:", err);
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

    await pool.query("DELETE FROM otp_codes WHERE phone = $1;", [phone]);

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
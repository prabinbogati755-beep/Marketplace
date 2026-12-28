const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const pool = require("../config/db");
const { logActivity } = require("../utils/logger");

exports.completePasswordSetup = async (req, res) => {
  const token = String(req.body.token || "").trim();
  const password = String(req.body.password || "");
  if (!/^[a-f0-9]{64}$/i.test(token)) {
    return res.status(400).json({ message: "This password link is invalid or expired." });
  }
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ message: "Password must be between 8 and 128 characters." });
  }

  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `SELECT token.user_id, seller_user.username
       FROM password_setup_tokens token
       JOIN users seller_user ON seller_user.id = token.user_id
       JOIN sellers seller
         ON seller.seller_user_id = seller_user.id
        AND seller.status = 'approved'
       WHERE token.token_hash = $1
         AND token.expires_at > NOW()
         AND token.used_at IS NULL
         AND seller_user.role = 'seller'
         AND seller_user.status = 'active'
       FOR UPDATE OF token;`,
      [tokenHash]
    );
    if (!rows[0]) {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: "This password link is invalid or expired." });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await client.query(
      "UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2;",
      [passwordHash, rows[0].user_id]
    );
    await client.query(
      "UPDATE password_setup_tokens SET used_at = NOW() WHERE user_id = $1;",
      [rows[0].user_id]
    );
    await logActivity(client, {
      actorId: rows[0].user_id,
      actorRole: "seller",
      action: "seller_password_set",
      entityType: "user",
      entityId: rows[0].user_id,
    });
    await client.query("COMMIT");
    res.json({
      message: "Password saved. You can now sign in with your seller ID.",
      seller_id: rows[0].username,
    });
  } catch (err) {
    await client.query("ROLLBACK").catch((rollbackError) => {
      console.error("Complete seller password rollback error:", rollbackError.message);
    });
    console.error("Complete seller password setup error:", err);
    res.status(500).json({ message: "Could not save your password." });
  } finally {
    client.release();
  }
};

exports.setupPasswordInApp = async (req, res) => {
  if (req.userRole !== "customer") {
    return res.status(403).json({ message: "Only the applicant can set up this seller account." });
  }

  const password = String(req.body.password || "");
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ message: "Password must be between 8 and 128 characters." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `SELECT seller.status AS application_status, seller.contact_phone,
              applicant.phone AS account_phone, seller_user.id AS seller_user_id,
              seller_user.username AS seller_login_id, seller_user.password_hash,
              seller_user.role AS seller_role, seller_user.status AS seller_account_status,
              seller_user.linked_user_id
       FROM sellers seller
       JOIN users applicant ON applicant.id = seller.user_id
       JOIN users seller_user ON seller_user.id = seller.seller_user_id
       WHERE seller.user_id = $1
       FOR UPDATE OF seller, seller_user;`,
      [req.userId]
    );
    const account = rows[0];
    if (!account) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "No seller account is available for this customer." });
    }
    if (account.application_status !== "approved") {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "Your seller application must be approved first." });
    }
    if (
      Number(account.linked_user_id) !== Number(req.userId) ||
      account.seller_role !== "seller" ||
      account.seller_account_status !== "active"
    ) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "The linked seller account is unavailable." });
    }
    if (account.password_hash) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "The seller password has already been set." });
    }

    const passwordContainsOnlyPhoneCharacters = /^[+\d()\s-]+$/.test(password);
    const normalizePhone = (value) => {
      const digits = String(value || "").replace(/\D/g, "");
      return digits.startsWith("977") && digits.length === 13 ? digits.slice(3) : digits;
    };
    const contactPhones = [account.account_phone, account.contact_phone]
      .map(normalizePhone)
      .filter(Boolean);
    if (
      passwordContainsOnlyPhoneCharacters &&
      contactPhones.includes(normalizePhone(password))
    ) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        message: "Do not use your contact phone number as a password. Choose a unique password.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await client.query(
      "UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2;",
      [passwordHash, account.seller_user_id]
    );
    await logActivity(client, {
      actorId: req.userId,
      actorRole: "customer",
      action: "seller_password_set",
      entityType: "user",
      entityId: account.seller_user_id,
      details: { sellerId: account.seller_login_id },
    });
    await client.query("COMMIT");
    res.json({
      message: "Seller password saved.",
      seller_id: account.seller_login_id,
    });
  } catch (err) {
    await client.query("ROLLBACK").catch((rollbackError) => {
      console.error("In-app seller password rollback error:", rollbackError.message);
    });
    console.error("In-app seller password setup error:", err);
    res.status(500).json({ message: "Could not save your seller password." });
  } finally {
    client.release();
  }
};

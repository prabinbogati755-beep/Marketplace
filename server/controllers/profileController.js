const pool = require("../config/db");
const { logActivity } = require("../utils/logger");
const {
  buildObjectKey,
  deleteStoredObject,
  saveStoredObject,
  validateAndDecodeImage,
} = require("../utils/storage");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-z0-9_]{3,20}$/;
const PHONE_REGEX = /^9[78]\d{8}$/;
const GENDERS = new Set(["Male", "Female", "Other", "Prefer not to say"]);

function normalizePhone(raw) {
  let phone = String(raw || "").replace(/[\s-]/g, "");
  if (phone.startsWith("+977")) phone = phone.slice(4);
  else if (phone.startsWith("977") && phone.length === 13) phone = phone.slice(3);
  return phone;
}

function legacyUser(profile) {
  return {
    id: profile.id,
    name: profile.full_name,
    username: profile.username,
    email: profile.email,
    phone: profile.phone,
    avatar_url: profile.avatar_url,
    role: profile.role,
    status: profile.status,
    gender: profile.gender,
    country: profile.country,
  };
}

async function loadProfile(db, userId) {
  const { rows } = await db.query(
    `SELECT u.id, u.name, u.username, u.email, u.phone, u.avatar_url,
            u.avatar_object_key, u.role, u.status, u.gender, u.country,
            u.linked_user_id, linked.name AS linked_name,
            linked.email AS linked_email, linked.phone AS linked_phone,
            linked.avatar_url AS linked_avatar_url,
            s.id AS seller_id, s.store_name, s.contact_email AS seller_email,
            s.contact_phone AS seller_phone, s.business_address,
            seller_login.username AS seller_login_id
     FROM users u
     LEFT JOIN users linked ON linked.id = u.linked_user_id
     LEFT JOIN LATERAL (
       SELECT candidate.*
       FROM sellers candidate
       WHERE candidate.seller_user_id = u.id
          OR (u.linked_user_id IS NULL AND candidate.user_id = u.id)
       ORDER BY CASE WHEN candidate.seller_user_id = u.id THEN 0 ELSE 1 END
       LIMIT 1
     ) s ON TRUE
     LEFT JOIN users seller_login ON seller_login.id = s.seller_user_id
     WHERE u.id = $1;`,
    [userId]
  );
  const row = rows[0];
  if (!row) return null;

  const isSeller = row.role === "seller";
  const contacts = await db.query(
    `SELECT id, type, value, is_primary, created_at
     FROM contacts WHERE user_id = $1 ORDER BY created_at, id;`,
    [userId]
  );
  return {
    profile: {
      id: row.id,
      full_name: isSeller && row.linked_user_id ? row.linked_name : row.name,
      username: row.username,
      email: isSeller
        ? row.linked_email || row.seller_email || row.email
        : row.email,
      phone: isSeller ? row.seller_phone || row.linked_phone || row.phone : row.phone,
      avatar_url: row.avatar_url || (isSeller ? row.linked_avatar_url : null),
      role: row.role,
      status: row.status,
      gender: row.gender,
      country: row.country || "Nepal",
      seller: isSeller && row.seller_id
        ? {
            id: row.seller_id,
            store_name: row.store_name,
            seller_id: row.seller_login_id || null,
            business_address: row.business_address,
          }
        : null,
    },
    contacts: contacts.rows,
    avatar_object_key: row.avatar_object_key,
  };
}

exports.getProfile = async (req, res) => {
  try {
    const data = await loadProfile(pool, req.userId);
    if (!data) return res.status(404).json({ message: "User not found." });
    res.json({
      profile: data.profile,
      contacts: data.contacts,
      user: legacyUser(data.profile),
    });
  } catch (err) {
    console.error("Get profile error:", err);
    res.status(500).json({ message: "Could not load profile." });
  }
};

exports.updateProfile = async (req, res) => {
  const hasName = req.body.full_name !== undefined || req.body.name !== undefined;
  const name = String(req.body.full_name ?? req.body.name ?? "").trim();
  const hasPhone = req.body.phone !== undefined || req.body.primary_phone !== undefined;
  const phone = normalizePhone(req.body.phone ?? req.body.primary_phone);
  const hasUsername = req.body.username !== undefined;
  const username = String(req.body.username || "").trim().toLowerCase();
  const hasGender = req.body.gender !== undefined;
  const gender = String(req.body.gender || "").trim();
  const hasCountry = req.body.country !== undefined;
  const country = String(req.body.country || "").trim();
  const hasStoreName = req.body.store_name !== undefined;
  const storeName = String(req.body.store_name || "").trim();
  const hasBusinessAddress = req.body.business_address !== undefined;
  const businessAddress = String(req.body.business_address || "").trim();

  const fieldErrors = {};
  if (hasName && (name.length < 2 || name.length > 100)) {
    fieldErrors.full_name = "Enter a name between 2 and 100 characters.";
  }
  if (hasPhone && phone && !PHONE_REGEX.test(phone)) {
    fieldErrors.phone = "Enter a 10-digit Nepal mobile number starting with 97 or 98.";
  }
  if (hasGender && gender && !GENDERS.has(gender)) {
    fieldErrors.gender = "Choose one of the listed gender options.";
  }
  if (hasCountry && (!country || country.length > 100)) {
    fieldErrors.country = "Enter a valid country.";
  }

  if (req.userRole !== "seller") {
    if (hasUsername && !USERNAME_REGEX.test(username)) {
      fieldErrors.username = "Username must be 3-20 characters: letters, numbers or underscore.";
    }
  } else {
    if (hasStoreName && (storeName.length < 3 || storeName.length > 120)) {
      fieldErrors.store_name = "Store name must be between 3 and 120 characters.";
    }
    if (hasBusinessAddress && businessAddress.length < 5) {
      fieldErrors.business_address = "Business address must be at least 5 characters.";
    }
  }
  if (Object.keys(fieldErrors).length) {
    return res.status(400).json({ message: "Please correct the highlighted fields.", fieldErrors });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query(
      "SELECT id, role, name, username, phone, gender, country, linked_user_id FROM users WHERE id = $1 FOR UPDATE;",
      [req.userId]
    );
    if (!current.rows[0]) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "User not found." });
    }

    if (current.rows[0].role === "seller") {
      const sellerResult = await client.query(
        `SELECT id, user_id, seller_user_id, store_name, contact_phone, business_address
         FROM sellers
         WHERE seller_user_id = $1
            OR ($2::integer IS NULL AND user_id = $1)
         ORDER BY CASE WHEN seller_user_id = $1 THEN 0 ELSE 1 END
         LIMIT 1 FOR UPDATE;`,
        [req.userId, current.rows[0].linked_user_id]
      );
      const seller = sellerResult.rows[0];
      if (!seller) {
        await client.query("ROLLBACK");
        return res.status(409).json({ message: "Seller profile is not available." });
      }

      await client.query(
        "UPDATE users SET name = $1, updated_at = NOW() WHERE id = $2;",
        [hasName ? name : current.rows[0].name, req.userId]
      );
      if (current.rows[0].linked_user_id) {
        await client.query(
          "UPDATE users SET name = $1, updated_at = NOW() WHERE id = $2;",
          [hasName ? name : current.rows[0].name, current.rows[0].linked_user_id]
        );
      }
      await client.query(
        `UPDATE sellers
         SET store_name = $1, contact_phone = $2, business_address = $3, updated_at = NOW()
         WHERE id = $4;`,
        [
          hasStoreName ? storeName : seller.store_name,
          hasPhone ? (phone || null) : seller.contact_phone,
          hasBusinessAddress ? businessAddress : seller.business_address,
          seller.id,
        ]
      );
    } else {
      const nextUsername = hasUsername ? username : current.rows[0].username;
      const duplicate = await client.query(
        "SELECT 1 FROM users WHERE LOWER(username) = $1 AND id <> $2;",
        [nextUsername, req.userId]
      );
      if (hasUsername && duplicate.rows.length) {
        await client.query("ROLLBACK");
        return res.status(409).json({
          message: "That username is already taken.",
          fieldErrors: { username: "That username is already taken." },
        });
      }
      await client.query(
        `UPDATE users
         SET name = $1, username = $2, phone = $3, gender = $4, country = $5, updated_at = NOW()
         WHERE id = $6;`,
        [
          hasName ? name : current.rows[0].name,
          nextUsername,
          hasPhone ? (phone || null) : current.rows[0].phone,
          hasGender ? (gender || null) : current.rows[0].gender,
          hasCountry ? country : current.rows[0].country || "Nepal",
          req.userId,
        ]
      );
    }
    const changedFields = [
      hasName && "name",
      hasPhone && "phone",
      hasUsername && "username",
      hasGender && "gender",
      hasCountry && "country",
      hasStoreName && "store_name",
      hasBusinessAddress && "business_address",
    ].filter(Boolean);
    if (changedFields.length) {
      await logActivity(client, {
        actorId: req.userId,
        actorRole: current.rows[0].role,
        action: "profile_updated",
        entityType: "user",
        entityId: req.userId,
        details: { fields: changedFields },
      });
    }
    await client.query("COMMIT");
    const data = await loadProfile(pool, req.userId);
    res.json({
      message: "Profile updated.",
      profile: data.profile,
      contacts: data.contacts,
      user: legacyUser(data.profile),
    });
  } catch (err) {
    await client.query("ROLLBACK").catch((rollbackError) => {
      console.error("Profile rollback error:", rollbackError.message);
    });
    if (err.code === "23505") {
      return res.status(409).json({
        message: "That username or phone number is already in use.",
        fieldErrors: hasUsername
          ? { username: "That username is already in use." }
          : { phone: "That phone number is already in use." },
      });
    }
    console.error("Update profile error:", err);
    res.status(500).json({ message: "Could not update profile." });
  } finally {
    client.release();
  }
};

exports.uploadAvatar = async (req, res) => {
  try {
    const { data, fileName, mimeType } = req.body || {};
    const validated = validateAndDecodeImage({
      data,
      fileName,
      mimeType,
      maxBytes: 2 * 1024 * 1024,
    });
    const objectKey = buildObjectKey(
      "profile-photos",
      `user-${req.userId}`,
      validated.ext
    );
    const saved = await saveStoredObject(
      objectKey,
      validated.buffer,
      validated.mimeType
    );
    const previous = await pool.query(
      "SELECT avatar_object_key FROM users WHERE id = $1;",
      [req.userId]
    );
    if (!previous.rows[0]) {
      await deleteStoredObject(saved.objectKey);
      return res.status(404).json({ message: "User not found." });
    }
    const { rows } = await pool.query(
      `UPDATE users
       SET avatar_url = $1, avatar_object_key = $2, updated_at = NOW()
       WHERE id = $3
       RETURNING id;`,
      [saved.url, saved.objectKey, req.userId]
    );
    await logActivity(pool, {
      actorId: req.userId,
      actorRole: req.userRole,
      action: "profile_avatar_updated",
      entityType: "user",
      entityId: rows[0].id,
    });
    if (previous.rows[0].avatar_object_key) {
      deleteStoredObject(previous.rows[0].avatar_object_key).catch((err) => {
        console.error("Delete previous avatar error:", err.message);
      });
    }
    const profileData = await loadProfile(pool, rows[0].id);
    res.json({
      message: "Profile photo updated.",
      profile: profileData.profile,
      avatar_url: profileData.profile.avatar_url,
      user: legacyUser(profileData.profile),
    });
  } catch (err) {
    if (err.message && /allowed|valid|image|between/i.test(err.message)) {
      return res.status(400).json({ message: err.message });
    }
    console.error("Upload avatar error:", err.cause || err);
    if (err.code === "UPLOAD_STORAGE_NOT_CONFIGURED") {
      return res.status(503).json({
        message: "Upload storage is not configured. Please contact support.",
      });
    }
    if (err.code === "MEDIA_STORAGE_LIMIT_REACHED") {
      return res.status(507).json({
        message: "The marketplace upload storage limit has been reached.",
      });
    }
    if (err.code === "UPLOAD_STORAGE_FAILED") {
      return res.status(502).json({
        message: "The photo could not be saved. Please try again.",
      });
    }
    res.status(500).json({ message: "Could not update profile photo." });
  }
};

exports.setAvatarUrl = async (req, res) => {
  try {
    const url = String(req.body?.url || "").trim();
    const objectKey = String(req.body?.objectKey || "").trim();
    let hostname = "";
    try {
      hostname = new URL(url).hostname.toLowerCase();
    } catch {
      return res.status(400).json({ message: "Invalid profile photo URL." });
    }
    if (!hostname.endsWith(".blob.vercel-storage.com") || !objectKey) {
      return res.status(400).json({ message: "Invalid Vercel Blob profile photo." });
    }
    const previous = await pool.query(
      "SELECT avatar_object_key FROM users WHERE id = $1;",
      [req.userId]
    );
    if (!previous.rows[0]) {
      return res.status(404).json({ message: "User not found." });
    }
    const storedObjectKey = `vercel_blob:${objectKey}`;
    await pool.query(
      `UPDATE users
       SET avatar_url = $1, avatar_object_key = $2, updated_at = NOW()
       WHERE id = $3;`,
      [url, storedObjectKey, req.userId]
    );
    await logActivity(pool, {
      actorId: req.userId,
      actorRole: req.userRole,
      action: "profile_avatar_updated",
      entityType: "user",
      entityId: req.userId,
    });
    if (previous.rows[0].avatar_object_key) {
      deleteStoredObject(previous.rows[0].avatar_object_key).catch((err) => {
        console.error("Delete previous avatar error:", err.message);
      });
    }
    const profileData = await loadProfile(pool, req.userId);
    res.json({
      message: "Profile photo updated.",
      profile: profileData.profile,
      avatar_url: profileData.profile.avatar_url,
      user: legacyUser(profileData.profile),
    });
  } catch (error) {
    console.error("Set avatar URL error:", error);
    res.status(500).json({ message: "Could not update profile photo." });
  }
};

exports.addContact = async (req, res) => {
  const type = String(req.body.type || "").trim().toLowerCase();
  const value = String(req.body.value || "").trim();
  if (!["email", "phone"].includes(type)) {
    return res.status(400).json({ message: "Choose an email or phone contact." });
  }

  const normalized = type === "email" ? value.toLowerCase() : normalizePhone(value);
  if (type === "email" && !EMAIL_REGEX.test(normalized)) {
    return res.status(400).json({ message: "Enter a valid email address." });
  }
  if (type === "phone" && !PHONE_REGEX.test(normalized)) {
    return res.status(400).json({ message: "Enter a 10-digit Nepal mobile number starting with 97 or 98." });
  }

  try {
    const data = await loadProfile(pool, req.userId);
    if (!data) return res.status(404).json({ message: "User not found." });
    const primary = type === "email" ? data.profile.email : data.profile.phone;
    if (primary && (type === "email" ? primary.toLowerCase() : normalizePhone(primary)) === normalized) {
      return res.status(409).json({ message: "This is already your primary contact." });
    }
    const { rows } = await pool.query(
      `INSERT INTO contacts (user_id, type, value, is_primary)
       VALUES ($1, $2, $3, FALSE)
       RETURNING id, type, value, is_primary, created_at;`,
      [req.userId, type, normalized]
    );
    await logActivity(pool, {
      actorId: req.userId,
      actorRole: req.userRole,
      action: "profile_contact_added",
      entityType: "contact",
      entityId: rows[0].id,
      details: { type },
    });
    res.status(201).json({ contact: rows[0] });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ message: "That contact is already listed." });
    }
    console.error("Add contact error:", err);
    res.status(500).json({ message: "Could not add contact." });
  }
};

exports.removeContact = async (req, res) => {
  const id = Number(req.params.contactId);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid contact." });
  }
  try {
    const { rowCount } = await pool.query(
      "DELETE FROM contacts WHERE id = $1 AND user_id = $2 AND is_primary = FALSE;",
      [id, req.userId]
    );
    if (!rowCount) return res.status(404).json({ message: "Contact not found." });
    await logActivity(pool, {
      actorId: req.userId,
      actorRole: req.userRole,
      action: "profile_contact_removed",
      entityType: "contact",
      entityId: id,
    });
    res.json({ message: "Contact removed." });
  } catch (err) {
    console.error("Remove contact error:", err);
    res.status(500).json({ message: "Could not remove contact." });
  }
};

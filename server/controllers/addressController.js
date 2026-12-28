const pool = require("../config/db");
const { logActivity } = require("../utils/logger");

const PHONE_REGEX = /^\+?[0-9]{7,15}$/;

// Validate and clean the data sent by the frontend
function clean(body) {
  const label = String(body.label || "Home").trim().slice(0, 30) || "Home";
  const receiverName = String(body.receiver_name || "").trim();
  const phone = String(body.phone || "").trim().replace(/[\s-]/g, "");
  const address = String(body.address || "").trim();
  const landmark = String(body.landmark || "").trim() || null;
  const city = String(body.city || "").trim().slice(0, 120) || null;
  const state = String(body.state || "").trim().slice(0, 120) || null;
  const postalCode = String(body.postal_code || "").trim().slice(0, 20) || null;

  const hasCoords =
    body.latitude !== undefined &&
    body.latitude !== null &&
    body.latitude !== "";
  const latitude = hasCoords ? Number(body.latitude) : null;
  const longitude = hasCoords ? Number(body.longitude) : null;

  if (receiverName.length < 2) return { error: "Please enter the receiver's name." };
  if (!PHONE_REGEX.test(phone)) return { error: "Please enter a valid phone number." };
  if (address.length < 3) return { error: "Please enter the delivery address." };
  if (
    hasCoords &&
    (!Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180)
  ) {
    return { error: "Invalid map location." };
  }

  return {
    data: {
      label,
      receiverName,
      phone,
      address,
      landmark,
      city,
      state,
      postalCode,
      latitude,
      longitude,
      isDefault: body.is_default === true,
    },
  };
}

function parseId(req) {
  const id = Number(req.params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// GET /api/addresses
exports.list = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM addresses
       WHERE user_id = $1
       ORDER BY is_default DESC, created_at DESC;`,
      [req.userId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error("List addresses error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// POST /api/addresses
exports.create = async (req, res) => {
  const { error, data } = clean(req.body);
  if (error) return res.status(400).json({ message: error });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    await client.query("SELECT id FROM users WHERE id = $1 FOR UPDATE;", [req.userId]);
    // The first address a customer saves becomes their default
    const count = await client.query(
      "SELECT COUNT(*)::int AS n FROM addresses WHERE user_id = $1;",
      [req.userId]
    );
    const makeDefault = data.isDefault || count.rows[0].n === 0;

    if (makeDefault) {
      await client.query(
        "UPDATE addresses SET is_default = FALSE WHERE user_id = $1;",
        [req.userId]
      );
    }

    const result = await client.query(
      `INSERT INTO addresses
         (user_id, label, receiver_name, phone, address, landmark, latitude, longitude, is_default,
          city, state, postal_code)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       RETURNING *;`,
      [
        req.userId,
        data.label,
        data.receiverName,
        data.phone,
        data.address,
        data.landmark,
        data.latitude,
        data.longitude,
        makeDefault,
        data.city,
        data.state,
        data.postalCode,
      ]
    );

    await logActivity(client, {
      actorId: req.userId,
      actorRole: req.userRole || "customer",
      action: "address_created",
      entityType: "address",
      entityId: result.rows[0].id,
      details: { label: data.label, isDefault: makeDefault },
    });
    await client.query("COMMIT");
    res.status(201).json(result.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Create address error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

// PUT /api/addresses/:id
exports.update = async (req, res) => {
  const id = parseId(req);
  if (!id) return res.status(400).json({ message: "Invalid address." });

  const { error, data } = clean(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    // user_id in WHERE: a customer can only edit their own addresses
    const result = await pool.query(
      `UPDATE addresses
       SET label=$1, receiver_name=$2, phone=$3, address=$4,
           landmark=$5, latitude=$6, longitude=$7, city=$8, state=$9, postal_code=$10
       WHERE id=$11 AND user_id=$12
       RETURNING *;`,
      [
        data.label,
        data.receiverName,
        data.phone,
        data.address,
        data.landmark,
        data.latitude,
        data.longitude,
        data.city,
        data.state,
        data.postalCode,
        id,
        req.userId,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Address not found." });
    }
    await logActivity(pool, {
      actorId: req.userId,
      actorRole: req.userRole || "customer",
      action: "address_updated",
      entityType: "address",
      entityId: id,
      details: { label: data.label },
    });
    res.json(result.rows[0]);
  } catch (err) {
    console.error("Update address error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// PATCH /api/addresses/:id/default
exports.setDefault = async (req, res) => {
  const id = parseId(req);
  if (!id) return res.status(400).json({ message: "Invalid address." });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const owned = await client.query(
      "SELECT id FROM addresses WHERE id=$1 AND user_id=$2;",
      [id, req.userId]
    );
    if (owned.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Address not found." });
    }

    await client.query(
      "UPDATE addresses SET is_default = FALSE WHERE user_id = $1;",
      [req.userId]
    );
    const result = await client.query(
      "UPDATE addresses SET is_default = TRUE WHERE id=$1 AND user_id=$2 RETURNING *;",
      [id, req.userId]
    );

    await logActivity(client, {
      actorId: req.userId,
      actorRole: req.userRole || "customer",
      action: "address_default_changed",
      entityType: "address",
      entityId: id,
      details: { label: result.rows[0].label },
    });
    await client.query("COMMIT");
    res.json(result.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Set default error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};

// DELETE /api/addresses/:id
exports.remove = async (req, res) => {
  const id = parseId(req);
  if (!id) return res.status(400).json({ message: "Invalid address." });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const deleted = await client.query(
      "DELETE FROM addresses WHERE id=$1 AND user_id=$2 RETURNING is_default;",
      [id, req.userId]
    );
    if (deleted.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Address not found." });
    }

    // If the default was deleted, make the newest remaining address the default
    if (deleted.rows[0].is_default) {
      await client.query(
        `UPDATE addresses SET is_default = TRUE
         WHERE id = (
           SELECT id FROM addresses
           WHERE user_id = $1
           ORDER BY created_at DESC
           LIMIT 1
         );`,
        [req.userId]
      );
    }

    await logActivity(client, {
      actorId: req.userId,
      actorRole: req.userRole || "customer",
      action: "address_deleted",
      entityType: "address",
      entityId: id,
    });
    await client.query("COMMIT");
    res.json({ message: "Address deleted." });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Delete address error:", err);
    res.status(500).json({ message: "Server Error" });
  } finally {
    client.release();
  }
};
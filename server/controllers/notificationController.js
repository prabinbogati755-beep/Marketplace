const pool = require("../config/db");
const { logActivity } = require("../utils/logger");

exports.list = async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50;",
      [req.userId]
    );
    res.json(rows);
  } catch (err) {
    console.error("List notifications error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.markRead = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid notification." });
  }
  try {
    const updated = await pool.query(
      "UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2 AND is_read = FALSE RETURNING id;",
      [id, req.userId]
    );
    if (updated.rowCount > 0) {
      await logActivity(pool, {
        actorId: req.userId,
        actorRole: req.userRole,
        action: "notification_read",
        entityType: "notification",
        entityId: id,
      });
    }
    res.json({ message: "Marked as read." });
  } catch (err) {
    console.error("Mark notification read error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

exports.markAllRead = async (req, res) => {
  try {
    const updated = await pool.query(
      "UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE RETURNING id;",
      [req.userId]
    );
    if (updated.rowCount > 0) {
      await logActivity(pool, {
        actorId: req.userId,
        actorRole: req.userRole,
        action: "notifications_marked_read",
        entityType: "notification",
        details: { count: updated.rowCount },
      });
    }
    res.json({ message: "All notifications marked as read." });
  } catch (err) {
    console.error("Mark all read error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

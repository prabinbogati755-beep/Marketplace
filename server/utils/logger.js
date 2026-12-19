const pool = require("../config/db");

async function logActivity(clientOrPool, { actorId = null, actorRole = null, action, entityType = null, entityId = null, details = null }) {
  try {
    await (clientOrPool || pool).query(
      `INSERT INTO activity_logs (actor_id, actor_role, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, $4, $5, $6);`,
      [actorId, actorRole, action, entityType, entityId, details ? JSON.stringify(details) : null]
    );
  } catch (err) {
    console.error("Activity log error:", err.message);
  }
}

async function logAudit(clientOrPool, { adminId, action, targetType = null, targetId = null, reason = null, metadata = null }) {
  try {
    await (clientOrPool || pool).query(
      `INSERT INTO audit_logs (admin_id, action, target_type, target_id, reason, metadata)
       VALUES ($1, $2, $3, $4, $5, $6);`,
      [adminId, action, targetType, targetId, reason, metadata ? JSON.stringify(metadata) : null]
    );
  } catch (err) {
    console.error("Audit log error:", err.message);
  }
}

async function createNotification(clientOrPool, { userId, title, message, type = "info", link = null }) {
  if (!userId) return;
  try {
    await (clientOrPool || pool).query(
      `INSERT INTO notifications (user_id, title, message, type, link)
       VALUES ($1, $2, $3, $4, $5);`,
      [userId, title, message, type, link]
    );
  } catch (err) {
    console.error("Notification error:", err.message);
  }
}

module.exports = { logActivity, logAudit, createNotification };

/**
 * Controlled server-side administrator setup script.
 * Usage: node server/scripts/createAdmin.js <email> <username> <password>
 */
const path = require("path");
const bcrypt = require("bcryptjs");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const pool = require("../config/db");

async function main() {
  const [, , rawEmail, rawUsername, password] = process.argv;
  if (!rawEmail || !rawUsername || !password || password.length < 8) {
    console.error("Usage: node server/scripts/createAdmin.js <email> <username> <password(min 8 chars)>");
    process.exit(1);
  }
  const email = rawEmail.trim().toLowerCase();
  const username = rawUsername.trim().toLowerCase();
  const hash = await bcrypt.hash(password, 12);

  const existing = await pool.query("SELECT id FROM users WHERE email = $1 OR username = $2;", [email, username]);
  if (existing.rows.length > 0) {
    await pool.query(
      "UPDATE users SET role = 'admin', status = 'active', password_hash = $1, updated_at = NOW() WHERE id = $2;",
      [hash, existing.rows[0].id]
    );
    console.log("Existing user promoted to admin (id=" + existing.rows[0].id + ").");
  } else {
    const res = await pool.query(
      "INSERT INTO users (name, username, email, password_hash, role, status) VALUES ($1, $2, $3, $4, 'admin', 'active') RETURNING id;",
      ["BuyWise Admin", username, email, hash]
    );
    console.log("Admin user created (id=" + res.rows[0].id + ").");
  }
  await pool.end();
}

main().catch((err) => {
  console.error("Admin setup failed:", err.message);
  process.exit(1);
});

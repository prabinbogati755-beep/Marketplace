const crypto = require("crypto");
const { sendNotificationEmail } = require("./mailer");

function createSetPasswordUrl(token) {
  const origin = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
    .split(",")[0]
    .trim()
    .replace(/\/+$/, "");
  return `${origin}/set-password?token=${encodeURIComponent(token)}`;
}

async function createSellerLogin(client, customer) {
  for (let suffix = 1; suffix <= 9999; suffix += 1) {
    const sellerId = `${customer.username}seller${String(suffix).padStart(2, "0")}`;
    const { rows } = await client.query(
      `INSERT INTO users (name, username, role, status, linked_user_id, avatar_url)
       VALUES ($1, $2, 'seller', 'active', $3, $4)
       ON CONFLICT (LOWER(username)) DO NOTHING
       RETURNING id, username;`,
      [customer.name, sellerId, customer.id, customer.avatar_url || null]
    );
    if (rows[0]) return rows[0];
  }
  throw new Error("Could not allocate a unique seller login ID.");
}

async function issuePasswordSetupLink(client, userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  await client.query(
    `INSERT INTO password_setup_tokens (user_id, token_hash, expires_at, used_at, created_at)
     VALUES ($1, $2, NOW() + INTERVAL '24 hours', NULL, NOW())
     ON CONFLICT (user_id) DO UPDATE
       SET token_hash = EXCLUDED.token_hash,
           expires_at = EXCLUDED.expires_at,
           used_at = NULL,
           created_at = NOW();`,
    [userId, tokenHash]
  );
  return createSetPasswordUrl(token);
}

async function sendSellerSetupEmail({ to, sellerId, customerName, url, isReset = false }) {
  const action = isReset ? "reset" : "set";
  return sendNotificationEmail({
    to,
    subject: `BuyWise seller account: ${action} your password`,
    text: `Hello ${customerName || "there"},\n\nYour seller login ID is ${sellerId}.\nUse this one-time link within 24 hours to ${action} your password:\n${url}\n\nIf you did not request this, you can ignore this email.`,
    developmentLink: url,
  });
}

module.exports = {
  createSellerLogin,
  issuePasswordSetupLink,
  sendSellerSetupEmail,
};

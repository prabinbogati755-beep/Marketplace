/**
 * Seed only the local BuyWise test accounts. This script intentionally refuses
 * production environments and non-local database hosts.
 */
const path = require("path");
const bcrypt = require("bcryptjs");

require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const pool = require("../config/db");

const TEST_ACCOUNTS = [
  { email: "customer@test.local", username: "testcustomer", name: "BuyWise Test Customer", role: "customer" },
  { email: "seller@test.local", username: "testseller", name: "BuyWise Test Seller", role: "seller" },
  { email: "admin@test.local", username: "testadmin", name: "BuyWise Test Admin", role: "admin" },
];

function isLocalHost(host) {
  return ["localhost", "127.0.0.1", "::1"].includes(String(host || "").trim().toLowerCase());
}

function configuredHost() {
  if (process.env.DATABASE_URL) {
    try {
      return new URL(process.env.DATABASE_URL).hostname;
    } catch {
      return "";
    }
  }
  return process.env.DB_HOST || "";
}

async function upsertUser(account) {
  const password =
    process.env[`TEST_${account.role.toUpperCase()}_PASSWORD`] ||
    ({
      customer: "CustomerTest!123",
      seller: "SellerTest!123",
      admin: "AdminTest!123",
    }[account.role]);
  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await pool.query(
    "SELECT id FROM users WHERE email = $1 OR username = $2;",
    [account.email, account.username]
  );

  let user;
  if (existing.rows.length > 0) {
    const result = await pool.query(
      `UPDATE users
       SET name = $1, username = $2, email = $3, password_hash = $4,
           role = $5, status = 'active', updated_at = NOW()
       WHERE id = $6
       RETURNING id, email, role, status;`,
      [account.name, account.username, account.email, passwordHash, account.role, existing.rows[0].id]
    );
    user = result.rows[0];
  } else {
    const result = await pool.query(
      `INSERT INTO users (name, username, email, password_hash, role, status)
       VALUES ($1,$2,$3,$4,$5,'active')
       RETURNING id, email, role, status;`,
      [account.name, account.username, account.email, passwordHash, account.role]
    );
    user = result.rows[0];
  }
  return user;
}

async function main() {
  if (String(process.env.NODE_ENV || "").toLowerCase() === "production") {
    throw new Error("Refusing to seed test users in production.");
  }
  if (!isLocalHost(configuredHost())) {
    throw new Error("Refusing to seed test users: database host is not local.");
  }

  for (const account of TEST_ACCOUNTS) {
    const user = await upsertUser(account);
    if (account.role === "seller") {
      await pool.query(
        `INSERT INTO sellers
           (user_id, store_name, store_slug, store_description, contact_email, contact_phone, business_address, status, approved_at)
         VALUES ($1, 'BuyWise Test Store', 'buywise-test-store', 'Local test seller store', $2, '+9779800000000', 'Kathmandu', 'approved', NOW())
         ON CONFLICT (user_id) DO UPDATE SET
           store_name = EXCLUDED.store_name,
           store_slug = EXCLUDED.store_slug,
           store_description = EXCLUDED.store_description,
           contact_email = EXCLUDED.contact_email,
           contact_phone = EXCLUDED.contact_phone,
           business_address = EXCLUDED.business_address,
           status = 'approved',
           rejection_reason = NULL,
           approved_at = NOW(),
           updated_at = NOW();`,
        [user.id, account.email]
      );
    }
    console.log(`Seeded test account: ${user.email} (${user.role})`);
  }
}

main()
  .catch((err) => {
    console.error(`Test seed failed: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });

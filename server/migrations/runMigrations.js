const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const pool = require("../config/db");

const migrations = [
  "000_base_schema.sql",
  "001_marketplace_foundation.sql",
  "002_cod_idempotency.sql",
  "003_redesign_profiles_3d_requests.sql",
  "004_profile_contacts_seller_accounts.sql",
  "005_r2_storage_quota.sql",
  "006_media_storage_quota.sql",
  "007_contacts_google_auth.sql",
  "008_product_submission_id.sql",
  "009_seller_reports_and_removed_at.sql",
  "010_admin_account_activity.sql",
  "011_checkout_address_fields.sql",
  "012_order_issue_report_recipients.sql",
  "013_cod_handoff_confirmation.sql",
  "014_delivery_staff_handoff.sql",
  "015_delivery_overdue_alerts.sql",
  "016_demo_delivery_accounts_password_login.sql",
  "017_order_cancellation_requests.sql",
  "018_product_model_hotspots.sql",
  "019_product_verification_status.sql",
  "020_zero_delivery_charge.sql",
];

async function run() {
  const client = await pool.connect();
  try {
    await client.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         id SERIAL PRIMARY KEY,
         name TEXT UNIQUE NOT NULL,
         applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
       );`
    );
    for (const file of migrations) {
      const applied = await client.query(
        "SELECT 1 FROM schema_migrations WHERE name = $1;",
        [file]
      );
      if (applied.rows.length > 0) {
        console.log(`Migration already applied: ${file}`);
        continue;
      }

      await client.query("BEGIN");
      await client.query(fs.readFileSync(path.join(__dirname, file), "utf8"));
      await client.query(
        "INSERT INTO schema_migrations (name) VALUES ($1) ON CONFLICT (name) DO NOTHING;",
        [file]
      );
      await client.query("COMMIT");
      console.log(`Migration applied: ${file}`);
    }
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error(`Migration failed: ${err.message}`);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

run();

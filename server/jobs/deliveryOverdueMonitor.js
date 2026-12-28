const pool = require("../config/db");
const { createNotification, logActivity } = require("../utils/logger");

const CHECK_INTERVAL_MS = 5 * 60 * 1000;
const ALERT_BATCH_SIZE = 50;

async function processOverdueDeliveryAlerts() {
  const client = await pool.connect();
  let alerted = 0;

  try {
    for (let index = 0; index < ALERT_BATCH_SIZE; index += 1) {
      await client.query("BEGIN");
      const result = await client.query(
        `SELECT oi.id AS order_item_id, oi.order_id, oi.product_id, oi.seller_id,
                oi.product_name, oi.updated_at AS out_for_delivery_at,
                COALESCE(s.seller_user_id, s.user_id) AS seller_user_id
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         JOIN cod_delivery_confirmations confirmation ON confirmation.order_item_id = oi.id
         LEFT JOIN sellers s ON s.id = oi.seller_id
         WHERE oi.status = 'out_for_delivery'
           AND oi.updated_at <= NOW() - INTERVAL '24 hours'
           AND o.payment_method = 'cash_on_delivery'
           AND o.payment_status = 'pending'
           AND o.status <> 'cancelled'
           AND confirmation.driver_confirmed_at IS NULL
           AND NOT EXISTS (
             SELECT 1
             FROM order_status_history history
             WHERE history.order_item_id = oi.id
               AND history.status = 'delivery_overdue_alert'
           )
         ORDER BY oi.updated_at, oi.id
         LIMIT 1
         FOR UPDATE OF oi SKIP LOCKED;`
      );

      if (result.rows.length === 0) {
        await client.query("ROLLBACK");
        break;
      }

      const item = result.rows[0];
      const title = `Delivery overdue: Order #${item.order_id}`;
      const description =
        `Item "${item.product_name}" has been out for delivery for more than 24 hours without delivery staff confirming the customer PIN and COD handoff. ` +
        `Out-for-delivery time: ${new Date(item.out_for_delivery_at).toISOString()}. Please investigate.`;
      const report = await client.query(
        `INSERT INTO reports (
           target_type, target_id, reason, description, seller_id, product_id, title, source
         )
         VALUES ('order', $1, 'Delivery delay', $2, $3, $4, $5, 'system')
         RETURNING id;`,
        [item.order_id, description, item.seller_id, item.product_id, title]
      );

      if (item.seller_id) {
        await client.query(
          `INSERT INTO report_seller_recipients (report_id, seller_id)
           VALUES ($1, $2)
           ON CONFLICT (report_id, seller_id) DO NOTHING;`,
          [report.rows[0].id, item.seller_id]
        );
      }

      await client.query(
        `INSERT INTO order_status_history (order_id, order_item_id, status, note)
         VALUES ($1, $2, 'delivery_overdue_alert', $3);`,
        [item.order_id, item.order_item_id, description]
      );

      if (item.seller_user_id) {
        await createNotification(client, {
          userId: item.seller_user_id,
          title,
          message: `${item.product_name} has been awaiting delivery confirmation for over 24 hours. A report is available in your seller reports.`,
          type: "report",
          link: "/seller/products",
        });
      }

      const admins = await client.query(
        "SELECT id FROM users WHERE role = 'admin' AND status = 'active';"
      );
      for (const admin of admins.rows) {
        await createNotification(client, {
          userId: admin.id,
          title,
          message: `${item.product_name} has been awaiting delivery confirmation for over 24 hours. Review the delivery report and order activity.`,
          type: "report",
          link: "/admin",
        });
      }

      await logActivity(client, {
        actorRole: "system",
        action: "delivery_handoff_overdue",
        entityType: "order",
        entityId: item.order_id,
        details: {
          orderItemId: item.order_item_id,
          reportId: report.rows[0].id,
          outForDeliveryAt: item.out_for_delivery_at,
        },
      });
      await client.query("COMMIT");
      alerted += 1;
    }
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  return alerted;
}

function startDeliveryOverdueMonitor() {
  const check = () => {
    processOverdueDeliveryAlerts().catch((err) => {
      console.error("Delivery overdue monitor failed:", err);
    });
  };
  check();
  return setInterval(check, CHECK_INTERVAL_MS);
}

module.exports = { processOverdueDeliveryAlerts, startDeliveryOverdueMonitor };

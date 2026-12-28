const pool = require("../config/db");
const { createNotification, logActivity } = require("../utils/logger");

const ORDER_ISSUE_REASONS = [
  "Delivery delay",
  "Damaged or wrong item",
  "Payment issue",
  "Seller communication",
  "Other",
];

// POST /api/reports
exports.create = async (req, res) => {
  try {
    const targetType = ["product", "seller", "order", "complaint"].includes(req.body.target_type)
      ? req.body.target_type
      : "complaint";
    const targetId = req.body.target_id ? Number(req.body.target_id) : null;
    const reason = String(req.body.reason || "").trim();
    const description = String(req.body.description || "").trim() || null;

    if (reason.length < 3) {
      return res.status(400).json({ message: "Please provide a reason for your report." });
    }
    if (description && description.length > 2000) {
      return res.status(400).json({ message: "The report details must be 2,000 characters or fewer." });
    }

    if (targetType === "order") {
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ message: "Choose a valid order to report." });
      }
      if (!ORDER_ISSUE_REASONS.includes(reason)) {
        return res.status(400).json({ message: "Choose a valid order issue type." });
      }
      if (!description || description.trim().length < 10) {
        return res.status(400).json({ message: "Provide at least 10 characters describing the order problem." });
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const order = await client.query(
          "SELECT id FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE;",
          [targetId, req.userId]
        );
        if (order.rows.length === 0) {
          await client.query("ROLLBACK");
          return res.status(404).json({ message: "Order not found." });
        }

        const sellers = await client.query(
          `SELECT DISTINCT s.id AS seller_id,
                  COALESCE(s.seller_user_id, s.user_id) AS seller_user_id
           FROM order_items oi
           JOIN sellers s ON s.id = oi.seller_id
           WHERE oi.order_id = $1
           ORDER BY s.id;`,
          [targetId]
        );
        const title = `Order issue #${targetId}: ${reason}`;
        const inserted = await client.query(
          `INSERT INTO reports (reporter_id, target_type, target_id, reason, description,
                                title, source)
           VALUES ($1, 'order', $2, $3, $4, $5, 'customer')
           RETURNING *;`,
          [req.userId, targetId, reason, description, title]
        );
        const report = inserted.rows[0];

        for (const seller of sellers.rows) {
          await client.query(
            `INSERT INTO report_seller_recipients (report_id, seller_id)
             VALUES ($1, $2)
             ON CONFLICT (report_id, seller_id) DO NOTHING;`,
            [report.id, seller.seller_id]
          );
          await createNotification(client, {
            userId: seller.seller_user_id,
            title: `Customer issue reported for Order #${targetId}`,
            message: `${reason}: ${description || "No additional details provided."}`,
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
            title: `Customer issue reported for Order #${targetId}`,
            message: `${reason}: ${description || "No additional details provided."}`,
            type: "report",
            link: "/admin",
          });
        }

        await logActivity(client, {
          actorId: req.userId,
          actorRole: req.userRole,
          action: "order_issue_reported",
          entityType: "order",
          entityId: targetId,
          details: { reportId: report.id, reason },
        });

        await client.query("COMMIT");
        return res.status(201).json(report);
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }

    let sellerId = null;
    let sellerUserId = null;
    let productId = targetType === "product" && targetId ? targetId : null;
    if (productId) {
      const product = await pool.query(
        `SELECT p.seller_id, p.name, COALESCE(s.seller_user_id, s.user_id) AS seller_user_id
         FROM products p
         LEFT JOIN sellers s ON s.id = p.seller_id
         WHERE p.id = $1;`,
        [productId]
      );
      if (product.rows.length === 0) {
        return res.status(404).json({ message: "Product not found." });
      }
      sellerId = product.rows[0].seller_id;
      sellerUserId = product.rows[0].seller_user_id;
    }

    const title = productId
      ? `Product report: ${reason}`
      : reason;
    const result = await pool.query(
      `INSERT INTO reports (reporter_id, target_type, target_id, reason, description,
                            seller_id, product_id, title, source)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'customer')
       RETURNING *;`,
      [
        req.userId,
        targetType,
        Number.isInteger(targetId) ? targetId : null,
        reason,
        description,
        sellerId,
        productId,
        title,
      ]
    );

    if (sellerUserId) {
      await createNotification(pool, {
        userId: sellerUserId,
        title: "New product report",
        message: `A customer reported "${title}": ${reason}`,
        type: "report",
        link: "/seller",
      });
    }

    await logActivity(pool, {
      actorId: req.userId,
      actorRole: req.userRole,
      action: "report_submitted",
      entityType: targetType,
      entityId: Number.isInteger(targetId) ? targetId : null,
      details: { reason },
    });

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error("Create report error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

// GET /api/reports/my
exports.listMine = async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM reports WHERE reporter_id = $1 ORDER BY created_at DESC;",
      [req.userId]
    );
    res.json(rows);
  } catch (err) {
    console.error("List my reports error:", err);
    res.status(500).json({ message: "Server Error" });
  }
};

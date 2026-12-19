const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/adminController");
const { requireAuth, requireRole } = require("../middleware/authMiddleware");

router.use(requireAuth, requireRole("admin"));

router.get("/overview", ctrl.overview);
router.get("/users", ctrl.listUsers);
router.get("/users/export.csv", ctrl.exportUsersCsv);
router.get("/users/:id", ctrl.getUserById);
router.patch("/users/:id/status", ctrl.updateUserStatus);
router.get("/3d-requests", ctrl.list3dRequests);
router.patch("/3d-requests/:id", ctrl.update3dRequest);
router.get("/sellers", ctrl.listSellers);
router.patch("/sellers/:id/review", ctrl.reviewSeller);
router.patch("/sellers/:id/commission", ctrl.updateSellerCommission);
router.get("/products", ctrl.listProducts);
router.patch("/products/:id/moderate", ctrl.moderateProduct);
router.get("/orders", ctrl.listOrders);
router.patch("/orders/:id/status", ctrl.updateOrderStatus);
router.patch("/orders/:id/payment-status", ctrl.updatePaymentStatus);
router.get("/returns", ctrl.listReturns);
router.patch("/returns/:id", ctrl.processReturn);
router.get("/reports", ctrl.listReports);
router.patch("/reports/:id", ctrl.resolveReport);
router.get("/reviews", ctrl.listReviews);
router.patch("/reviews/:id", ctrl.moderateReview);
router.get("/settings", ctrl.getSettings);
router.put("/settings", ctrl.updateSettings);
router.get("/payouts", ctrl.listPayouts);
router.patch("/payouts/:id", ctrl.processPayout);
router.get("/logs", ctrl.listLogs);

router.get("/exports/orders.csv", ctrl.exportOrdersCsv);
router.get("/exports/users.csv", ctrl.exportUsersCsv);
router.get("/exports/products.csv", ctrl.exportProductsCsv);
router.get("/exports/payouts.csv", ctrl.exportPayoutsCsv);
router.get("/exports/activity.csv", ctrl.exportActivityCsv);
router.get("/exports/sales.csv", ctrl.exportSalesCsv);

module.exports = router;

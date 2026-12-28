const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/sellerController");
const sellerAccount = require("../controllers/sellerAccountController");
const { requireAuth, requireApprovedSeller, requireSellerAccount } = require("../middleware/authMiddleware");

router.use(requireAuth);

router.post("/apply", ctrl.apply);
router.get("/me", ctrl.getProfile);
router.post("/setup-password", sellerAccount.setupPasswordInApp);

router.get("/dashboard", requireApprovedSeller, ctrl.dashboard);
router.get("/reports", requireSellerAccount, ctrl.listReports);
router.patch("/reports/:id/read", requireSellerAccount, ctrl.markReportRead);
router.get("/products", requireApprovedSeller, ctrl.listProducts);
router.post("/products", requireApprovedSeller, ctrl.createProduct);
router.put("/products/:id", requireApprovedSeller, ctrl.updateProduct);
router.delete("/products/:id", requireApprovedSeller, ctrl.deleteProduct);
router.patch("/products/:id/toggle", requireApprovedSeller, ctrl.toggleProduct);
router.post("/products/:id/3d-request", requireApprovedSeller, ctrl.request3dModel);
router.get("/3d-requests", requireApprovedSeller, ctrl.list3dRequests);
router.get("/orders", requireApprovedSeller, ctrl.listOrders);
router.get("/receipts", requireApprovedSeller, ctrl.listCodReceipts);
router.patch("/orders/:orderItemId/status", requireApprovedSeller, ctrl.updateOrderItemStatus);
router.get("/inventory", requireApprovedSeller, ctrl.inventoryHistory);
router.get("/payouts", requireApprovedSeller, ctrl.listPayouts);
router.post("/payouts", requireApprovedSeller, ctrl.requestPayout);

module.exports = router;

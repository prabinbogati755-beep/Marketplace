const express = require("express");
const router = express.Router();
const requireAuth = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/authMiddleware");
const ctrl = require("../controllers/orderController");

router.use(requireAuth, requireRole("customer"));

router.get("/", ctrl.list);
router.get("/:id", ctrl.detail);
router.post("/:id/items/:itemId/cod-code", ctrl.issueCodDeliveryCode);
router.post("/", ctrl.create);
router.patch("/:id/checkout", ctrl.checkout);
router.patch("/:id/cancel", ctrl.cancel);
router.post("/:id/cancellation-request", ctrl.requestCancellation);
router.post("/:id/return", ctrl.requestReturn);

module.exports = router;

const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/paymentController");
const requireAuth = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/authMiddleware");

router.get("/config", ctrl.getConfig);
router.post("/esewa/initiate", requireAuth, requireRole("customer"), ctrl.initiateEsewa);
router.post("/esewa/verify", requireAuth, requireRole("customer"), ctrl.verifyEsewa);
router.post("/khalti/initiate", requireAuth, requireRole("customer"), ctrl.initiateKhalti);
router.post("/khalti/verify", requireAuth, requireRole("customer"), ctrl.verifyKhalti);

module.exports = router;

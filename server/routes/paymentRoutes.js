const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/paymentController");
const requireAuth = require("../middleware/authMiddleware");

router.get("/config", ctrl.getConfig);
router.post("/esewa/initiate", requireAuth, ctrl.initiateEsewa);
router.post("/esewa/verify", requireAuth, ctrl.verifyEsewa);
router.post("/khalti/initiate", requireAuth, ctrl.initiateKhalti);
router.post("/khalti/verify", requireAuth, ctrl.verifyKhalti);

module.exports = router;

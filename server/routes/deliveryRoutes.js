const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/deliveryController");
const { requireAuth, requireRole } = require("../middleware/authMiddleware");

router.post("/auth/login", ctrl.login);

router.use(requireAuth, requireRole("delivery"));
router.get("/orders", ctrl.listDeliveries);
router.post("/orders/:orderItemId/confirm", ctrl.confirmHandoff);

module.exports = router;

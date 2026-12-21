const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/cartController");
const requireAuth = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/authMiddleware");

router.use(requireAuth, requireRole("customer"));

router.get("/", ctrl.getCart);
router.post("/", ctrl.addItem);
router.patch("/:productId", ctrl.updateItem);
router.delete("/:productId", ctrl.removeItem);
router.delete("/", ctrl.clearCart);

module.exports = router;

const express = require("express");
const router = express.Router();
const requireAuth = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/authMiddleware");
const { list, add, remove, moveToCart } = require("../controllers/wishlistController");

router.use(requireAuth, requireRole("customer"));

router.get("/", list);
router.post("/:productId", add);
router.post("/:productId/move-to-cart", moveToCart);
router.delete("/:productId", remove);

module.exports = router;
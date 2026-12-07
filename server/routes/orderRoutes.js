const express = require("express");
const router = express.Router();
const requireAuth = require("../middleware/authMiddleware");
const {
  create,
  list,
  checkout,
  cancel,
} = require("../controllers/orderController");

router.use(requireAuth);

router.post("/", create);
router.get("/", list);
router.patch("/:id/checkout", checkout);
router.patch("/:id/cancel", cancel);

module.exports = router;
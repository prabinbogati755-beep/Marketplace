const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/productController");
const { optionalAuth } = require("../middleware/authMiddleware");

router.get("/", optionalAuth, ctrl.list);
router.get("/category/:category", ctrl.byCategory);
router.get("/:id", optionalAuth, ctrl.detail);

module.exports = router;

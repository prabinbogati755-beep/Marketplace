const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/reviewController");
const requireAuth = require("../middleware/authMiddleware");

router.get("/product/:productId", ctrl.listByProduct);
router.post("/product/:productId", requireAuth, ctrl.create);
router.put("/:id", requireAuth, ctrl.update);

module.exports = router;

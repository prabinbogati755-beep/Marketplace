const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/categoryController");
const { requireAuth, optionalAuth, requireRole } = require("../middleware/authMiddleware");

router.get("/", optionalAuth, ctrl.list);
router.post("/", requireAuth, requireRole("admin"), ctrl.create);
router.put("/:id", requireAuth, requireRole("admin"), ctrl.update);
router.delete("/:id", requireAuth, requireRole("admin"), ctrl.remove);

module.exports = router;

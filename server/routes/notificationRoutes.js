const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/notificationController");
const requireAuth = require("../middleware/authMiddleware");

router.use(requireAuth);
router.get("/", ctrl.list);
router.patch("/read-all", ctrl.markAllRead);
router.patch("/:id/read", ctrl.markRead);

module.exports = router;

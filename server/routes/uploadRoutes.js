const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/uploadController");
const { requireAuth, requireRole } = require("../middleware/authMiddleware");

router.get("/config", ctrl.getConfig);
router.post("/sign", requireAuth, requireRole("seller", "admin"), ctrl.signUpload);
router.post("/file", requireAuth, ctrl.uploadFile);

module.exports = router;

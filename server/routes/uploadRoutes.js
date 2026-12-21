const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/uploadController");
const { requireAuth } = require("../middleware/authMiddleware");

router.get("/config", ctrl.getConfig);
router.post("/file", requireAuth, ctrl.uploadFile);

module.exports = router;

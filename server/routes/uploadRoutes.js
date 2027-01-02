const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/uploadController");
const { requireAuth } = require("../middleware/authMiddleware");

router.get("/config", ctrl.getConfig);
router.post("/blob-token", requireAuth, ctrl.handleBlobUpload);
router.post("/file", requireAuth, ctrl.uploadFile);

module.exports = router;

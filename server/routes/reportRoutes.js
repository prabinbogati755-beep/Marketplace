const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/reportController");
const requireAuth = require("../middleware/authMiddleware");

router.use(requireAuth);
router.post("/", ctrl.create);
router.get("/my", ctrl.listMine);

module.exports = router;

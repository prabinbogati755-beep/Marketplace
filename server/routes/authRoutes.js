const express = require("express");
const router = express.Router();
const {
  signup,
  login,
  me,
  checkUsername,
  sendOtp,
  verifyOtp,
} = require("../controllers/authController");
const requireAuth = require("../middleware/authMiddleware");

router.post("/signup", signup);
router.post("/login", login);
router.get("/me", requireAuth, me);

router.get("/username-check", checkUsername);
router.post("/otp/send", sendOtp);
router.post("/otp/verify", verifyOtp);

module.exports = router;
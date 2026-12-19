const express = require("express");
const router = express.Router();
const {
  signup,
  login,
  me,
  updateProfile,
  uploadAvatar,
  changePassword,
  checkUsername,
  sendOtp,
  verifyOtp,
} = require("../controllers/authController");
const requireAuth = require("../middleware/authMiddleware");

router.post("/signup", signup);
router.post("/login", login);
router.get("/me", requireAuth, me);
router.put("/profile", requireAuth, updateProfile);
router.patch("/profile", requireAuth, updateProfile);
router.post("/profile/avatar", requireAuth, uploadAvatar);
router.put("/password", requireAuth, changePassword);

router.get("/username-check", checkUsername);
router.post("/otp/send", sendOtp);
router.post("/otp/verify", verifyOtp);

module.exports = router;

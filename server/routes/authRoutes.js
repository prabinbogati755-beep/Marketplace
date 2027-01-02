const express = require("express");
const router = express.Router();
const {
  signup,
  login,
  logout,
  googleLogin,
  me,
  changePassword,
  checkUsername,
  sendOtp,
  verifyOtp,
} = require("../controllers/authController");
const profile = require("../controllers/profileController");
const sellerAccount = require("../controllers/sellerAccountController");
const requireAuth = require("../middleware/authMiddleware");

router.post("/signup", signup);
router.post("/login", login);
router.post("/logout", requireAuth, logout);
router.post("/google", googleLogin);
router.get("/me", requireAuth, me);
router.get("/profile", requireAuth, profile.getProfile);
router.put("/profile", requireAuth, profile.updateProfile);
router.patch("/profile", requireAuth, profile.updateProfile);
router.post("/profile/avatar", requireAuth, profile.uploadAvatar);
router.post("/profile/avatar-url", requireAuth, profile.setAvatarUrl);
router.post("/profile/contacts", requireAuth, profile.addContact);
router.delete("/profile/contacts/:contactId", requireAuth, profile.removeContact);
router.put("/password", requireAuth, changePassword);
router.post("/seller-password/complete", sellerAccount.completePasswordSetup);

router.get("/username-check", checkUsername);
router.post("/otp/send", sendOtp);
router.post("/otp/verify", verifyOtp);

module.exports = router;

const express = require("express");
const router = express.Router();
const requireAuth = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/authMiddleware");
const {
  list,
  create,
  update,
  setDefault,
  remove,
} = require("../controllers/addressController");

router.use(requireAuth, requireRole("customer"));

router.get("/", list);
router.post("/", create);
router.put("/:id", update);
router.patch("/:id/default", setDefault);
router.delete("/:id", remove);

module.exports = router;
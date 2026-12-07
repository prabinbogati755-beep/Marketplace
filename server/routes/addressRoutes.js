const express = require("express");
const router = express.Router();
const requireAuth = require("../middleware/authMiddleware");
const {
  list,
  create,
  update,
  setDefault,
  remove,
} = require("../controllers/addressController");

// Every address route needs a logged-in customer
router.use(requireAuth);

router.get("/", list);
router.post("/", create);
router.put("/:id", update);
router.patch("/:id/default", setDefault);
router.delete("/:id", remove);

module.exports = router;
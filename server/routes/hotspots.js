const express = require("express");
const router = express.Router();

const pool = require("../db"); // use your existing db file

router.get("/:productId", async (req, res) => {
  try {
    const { productId } = req.params;

    const result = await pool.query(
      "SELECT * FROM product_hotspots WHERE product_id=$1 ORDER BY id",
      [productId]
    );

    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Server Error",
    });
  }
});

module.exports = router;
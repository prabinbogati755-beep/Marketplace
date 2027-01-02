const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const path = require("path");
const pool = require("./config/db");
const { startDeliveryOverdueMonitor } = require("./jobs/deliveryOverdueMonitor");

dotenv.config();

const app = express();

// ============================
// Middleware
// ============================
const allowedOrigins = (process.env.CLIENT_ORIGIN || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: "35mb" }));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ============================
// Home & Health Route
// ============================
app.get("/", (req, res) => {
  res.send("🚀 BuyWise Backend is Running");
});

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1;");
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false });
  }
});

// ============================
// Core Marketplace Routes
// ============================
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/categories", require("./routes/categoryRoutes"));
app.use("/api/products", require("./routes/productRoutes"));
app.use("/api/cart", require("./routes/cartRoutes"));
app.use("/api/addresses", require("./routes/addressRoutes"));
app.use("/api/orders", require("./routes/orderRoutes"));
app.use("/api/wishlist", require("./routes/wishlistRoutes"));
app.use("/api/reviews", require("./routes/reviewRoutes"));
app.use("/api/reports", require("./routes/reportRoutes"));
app.use("/api/notifications", require("./routes/notificationRoutes"));
app.use("/api/payments", require("./routes/paymentRoutes"));
app.use("/api/uploads", require("./routes/uploadRoutes"));
app.use("/api/seller", require("./routes/sellerRoutes"));
app.use("/api/admin", require("./routes/adminRoutes"));
app.use("/api/delivery", require("./routes/deliveryRoutes"));
app.use("/api/assistant", require("./routes/assistantRoutes"));

// ============================
// 3D Product Mesh Hotspots
// ============================
app.get("/api/mesh-info/:productId/:meshName", async (req, res) => {
  try {
    const { productId, meshName } = req.params;
    const result = await pool.query(
      `SELECT title, description, subtitle, features, image, learn_more_url
       FROM product_mesh_info
       WHERE product_id = $1 AND mesh_name = $2;`,
      [productId, meshName]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Mesh not found" });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error("Mesh Info Error:", err);
    res.status(500).json({ message: "Server Error" });
  }
});

// ============================
// Start Server
// ============================
const PORT = process.env.PORT || 5000;
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    startDeliveryOverdueMonitor();
  });
}

module.exports = app;

const crypto = require("crypto");
const {
  isCloudinaryConfigured,
  getStorageProvider,
  buildObjectKey,
  saveLocalObject,
  validateAndDecodeImage,
  validateAndDecodeGlb,
} = require("../utils/storage");

// GET /api/uploads/config
exports.getConfig = (req, res) => {
  res.json({
    cloudinary_configured: isCloudinaryConfigured(),
    storage_provider: getStorageProvider(),
    local_fallback_enabled: !isCloudinaryConfigured(),
    max_image_mb: 5,
    max_glb_mb: 25,
    allowed_image_types: ["image/jpeg", "image/png", "image/webp"],
    allowed_model_extensions: [".glb"],
  });
};

// POST /api/uploads/sign (signed Cloudinary upload parameters for images & .glb models)
exports.signUpload = (req, res) => {
  if (!isCloudinaryConfigured()) {
    return res.status(503).json({
      message:
        "Cloudinary is not configured. Use /api/uploads/file for local development storage.",
    });
  }

  const kind = req.body.kind === "model_3d" ? "model_3d" : "image";
  if (kind === "model_3d" && req.userRole !== "admin") {
    return res.status(403).json({ message: "Only admins can upload final 3D models." });
  }

  const folder = kind === "model_3d" ? "buywise/models" : "buywise/products";
  const resourceType = kind === "model_3d" ? "raw" : "image";
  const timestamp = Math.floor(Date.now() / 1000);

  const toSign = `folder=${folder}&timestamp=${timestamp}${process.env.CLOUDINARY_API_SECRET}`;
  const signature = crypto.createHash("sha1").update(toSign).digest("hex");

  res.json({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    timestamp,
    folder,
    resource_type: resourceType,
    signature,
    upload_url: `https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/${resourceType}/upload`,
  });
};

// POST /api/uploads/file (validates role, MIME, magic bytes, size; stores in local dev storage)
exports.uploadFile = async (req, res) => {
  try {
    const kind = String(req.body?.kind || "product_image");
    const fileName = req.body?.fileName || "";
    const mimeType = req.body?.mimeType || "";
    const data = req.body?.data || "";
    const role = req.userRole;
    const userId = req.userId;

    if (kind === "model_3d") {
      if (role !== "admin") {
        return res.status(403).json({ message: "Only admins can upload 3D model files." });
      }
      const validated = validateAndDecodeGlb({ data, fileName });
      const productSegment = req.body?.productId ? `product-${req.body.productId}` : "admin";
      const objectKey = buildObjectKey("product-3d", productSegment, validated.ext);
      const saved = await saveLocalObject(objectKey, validated.buffer);
      return res.status(201).json(saved);
    }

    if (kind === "avatar") {
      const validated = validateAndDecodeImage({ data, fileName, mimeType });
      const objectKey = buildObjectKey("profile-photos", `user-${userId}`, validated.ext);
      const saved = await saveLocalObject(objectKey, validated.buffer);
      return res.status(201).json(saved);
    }

    if (kind === "product_image") {
      if (!["seller", "admin"].includes(role)) {
        return res.status(403).json({ message: "Only sellers or admins can upload product images." });
      }
      const validated = validateAndDecodeImage({ data, fileName, mimeType });
      const objectKey = buildObjectKey("product-images", `user-${userId}`, validated.ext);
      const saved = await saveLocalObject(objectKey, validated.buffer);
      return res.status(201).json(saved);
    }

    return res.status(400).json({ message: "Unsupported upload kind." });
  } catch (err) {
    return res.status(400).json({ message: err.message || "File upload failed." });
  }
};

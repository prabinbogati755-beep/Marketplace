const {
  getStorageProvider,
  buildObjectKey,
  saveStoredObject,
  validateAndDecodeImage,
  validateAndDecodeGlb,
} = require("../utils/storage");
const { handleUpload } = require("@vercel/blob/client");

exports.getConfig = (req, res) => {
  const hasVercelBlobConfig =
    Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim()) ||
    Boolean(process.env.BLOB_STORE_ID?.trim());
  const storageProvider = hasVercelBlobConfig ? "vercel_blob" : getStorageProvider();
  res.json({
    storage_provider: storageProvider,
    storage_ready:
      storageProvider === "vercel_blob" ||
      storageProvider === "cloudinary" ||
      storageProvider === "local",
    local_fallback_enabled: storageProvider === "local",
    max_image_mb: 5,
    max_glb_mb: 25,
    allowed_image_types: ["image/jpeg", "image/png", "image/webp"],
    allowed_model_extensions: [".glb"],
  });
};

exports.handleBlobUpload = async (req, res) => {
  try {
    const jsonResponse = await handleUpload({
      body: req.body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        let kind = "";
        try {
          kind = String(JSON.parse(clientPayload || "{}").kind || "");
        } catch {
          kind = "";
        }
        if (!["product_image", "model_3d", "avatar"].includes(kind)) {
          throw new Error("Unsupported upload kind.");
        }
        if (kind === "model_3d" && !["seller", "admin"].includes(req.userRole)) {
          throw new Error("Only sellers or admins can upload 3D model files.");
        }
        if (kind === "product_image" && !["seller", "admin"].includes(req.userRole)) {
          throw new Error("Only sellers or admins can upload product images.");
        }
        const allowedContentTypes =
          kind === "model_3d"
            ? ["model/gltf-binary", "application/octet-stream"]
            : ["image/jpeg", "image/png", "image/webp"];
        const maximumSizeInBytes =
          kind === "model_3d"
            ? 25 * 1024 * 1024
            : kind === "avatar"
              ? 2 * 1024 * 1024
              : 5 * 1024 * 1024;
        const prefix =
          kind === "model_3d"
            ? "product-3d/"
            : kind === "avatar"
              ? "profile-photos/"
              : "product-images/";
        if (!pathname.startsWith(prefix)) {
          throw new Error("Invalid upload pathname.");
        }
        return {
          allowedContentTypes,
          maximumSizeInBytes,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({
            userId: req.userId,
            role: req.userRole,
            kind,
          }),
        };
      },
      onUploadCompleted: async () => {},
    });
    return res.json(jsonResponse);
  } catch (error) {
    console.error("Vercel Blob upload token error:", error);
    return res.status(400).json({
      message: error.message || "Vercel Blob upload could not be authorized.",
    });
  }
};

exports.uploadFile = async (req, res) => {
  const kind = String(req.body?.kind || "product_image");
  const fileName = req.body?.fileName || "";
  const mimeType = req.body?.mimeType || "";
  const data = req.body?.data || "";
  const role = req.userRole;
  const userId = req.userId;

  if (kind === "model_3d" && role !== "admin" && role !== "seller") {
    return res.status(403).json({ message: "Only sellers or admins can upload 3D model files." });
  }
  if (kind === "product_image" && !["seller", "admin"].includes(role)) {
    return res.status(403).json({ message: "Only sellers or admins can upload product images." });
  }
  if (!["model_3d", "avatar", "product_image"].includes(kind)) {
    return res.status(400).json({ message: "Unsupported upload kind." });
  }

  let validated;
  try {
    validated =
      kind === "model_3d"
        ? validateAndDecodeGlb({ data, fileName })
        : validateAndDecodeImage({
            data,
            fileName,
            mimeType,
            maxBytes: kind === "avatar" ? 2 * 1024 * 1024 : undefined,
          });
  } catch (err) {
    return res.status(400).json({ message: err.message || "Invalid file." });
  }

  const ownerSegment =
    kind === "model_3d"
      ? req.body?.productId
        ? `product-${req.body.productId}`
        : role === "seller"
          ? `seller-${userId}`
          : "admin"
      : `user-${userId}`;
  const folder =
    kind === "model_3d"
      ? "product-3d"
      : kind === "avatar"
        ? "profile-photos"
        : "product-images";
  const objectKey = buildObjectKey(folder, ownerSegment, validated.ext);

  try {
    const saved = await saveStoredObject(
      objectKey,
      validated.buffer,
      validated.mimeType
    );
    return res.status(201).json(saved);
  } catch (err) {
    console.error("Upload storage error:", err.cause?.message || err.message);
    const status =
      err.code === "UPLOAD_STORAGE_NOT_CONFIGURED"
        ? 503
        : err.code === "MEDIA_STORAGE_LIMIT_REACHED"
          ? 507
          : 502;
    return res.status(status).json({
      message:
        status === 503
          ? "Upload storage is not configured. Please contact support."
          : status === 507
            ? "The marketplace upload storage limit has been reached."
            : "The file could not be saved. Please try again.",
    });
  }
};

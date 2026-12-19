const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const UPLOADS_ROOT = path.resolve(__dirname, "..", "uploads");

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_GLB_BYTES = 25 * 1024 * 1024; // 25 MB

const IMAGE_MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const ALLOWED_IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

function getStorageProvider() {
  return isCloudinaryConfigured() ? "cloudinary" : "local";
}

function validateImageMagicBytes(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return false;
  if (mimeType === "image/jpeg" || mimeType === "image/jpg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === "image/webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

function validateGlbMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return false;
  // GLB binary header starts with ASCII "glTF"
  return buffer.subarray(0, 4).toString("ascii") === "glTF";
}

function buildObjectKey(folder, ownerSegment, ext) {
  const safeFolder = String(folder || "misc").replace(/[^a-z0-9_-]/gi, "");
  const safeOwner = String(ownerSegment || "shared").replace(/[^a-z0-9_-]/gi, "");
  const unique = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}`;
  return `${safeFolder}/${safeOwner}/${unique}${ext}`;
}

function parseDataUrlOrBase64(dataString, fallbackMime = "") {
  const raw = String(dataString || "").trim();
  if (!raw) {
    throw new Error("File data is required.");
  }
  const match = raw.match(/^data:([^;]+);base64,(.+)$/i);
  if (match) {
    return {
      mimeType: match[1].toLowerCase(),
      buffer: Buffer.from(match[2], "base64"),
    };
  }
  return {
    mimeType: String(fallbackMime || "").toLowerCase(),
    buffer: Buffer.from(raw, "base64"),
  };
}

async function saveLocalObject(objectKey, buffer) {
  const targetPath = path.resolve(UPLOADS_ROOT, objectKey);
  if (!targetPath.startsWith(UPLOADS_ROOT + path.sep)) {
    throw new Error("Invalid storage path.");
  }
  await fs.promises.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.promises.writeFile(targetPath, buffer);
  return {
    provider: "local",
    objectKey,
    url: `/uploads/${objectKey.replace(/\\/g, "/")}`,
  };
}

async function deleteStoredObject(objectKey) {
  if (!objectKey || typeof objectKey !== "string") return false;
  if (objectKey.startsWith("http://") || objectKey.startsWith("https://")) return false;
  const normalized = objectKey.replace(/^\/+uploads\//, "").replace(/^\/+/, "");
  const targetPath = path.resolve(UPLOADS_ROOT, normalized);
  if (!targetPath.startsWith(UPLOADS_ROOT + path.sep)) {
    return false;
  }
  try {
    await fs.promises.unlink(targetPath);
    return true;
  } catch (err) {
    if (err.code === "ENOENT") return false;
    throw err;
  }
}

function validateAndDecodeImage({ data, fileName, mimeType }) {
  const decoded = parseDataUrlOrBase64(data, mimeType);
  const resolvedMime = decoded.mimeType || String(mimeType || "").toLowerCase();
  const extFromName = path.extname(String(fileName || "")).toLowerCase();

  if (!IMAGE_MIME_TO_EXT[resolvedMime]) {
    throw new Error("Only JPG, PNG, and WEBP images are allowed.");
  }
  if (extFromName && !ALLOWED_IMAGE_EXTS.has(extFromName)) {
    throw new Error("Invalid image file extension.");
  }
  if (decoded.buffer.length === 0 || decoded.buffer.length > MAX_IMAGE_BYTES) {
    throw new Error("Image must be between 1 byte and 5 MB.");
  }
  if (!validateImageMagicBytes(decoded.buffer, resolvedMime)) {
    throw new Error("File content does not match the declared image type.");
  }
  return {
    buffer: decoded.buffer,
    mimeType: resolvedMime,
    ext: IMAGE_MIME_TO_EXT[resolvedMime],
  };
}

function validateAndDecodeGlb({ data, fileName }) {
  const decoded = parseDataUrlOrBase64(data, "model/gltf-binary");
  const extFromName = path.extname(String(fileName || "")).toLowerCase();
  if (extFromName && extFromName !== ".glb") {
    throw new Error("Only .glb 3D model files are allowed.");
  }
  if (decoded.buffer.length === 0 || decoded.buffer.length > MAX_GLB_BYTES) {
    throw new Error("3D model (.glb) must be between 1 byte and 25 MB.");
  }
  if (!validateGlbMagicBytes(decoded.buffer)) {
    throw new Error("Invalid .glb file content.");
  }
  return {
    buffer: decoded.buffer,
    mimeType: "model/gltf-binary",
    ext: ".glb",
  };
}

module.exports = {
  UPLOADS_ROOT,
  MAX_IMAGE_BYTES,
  MAX_GLB_BYTES,
  isCloudinaryConfigured,
  getStorageProvider,
  buildObjectKey,
  saveLocalObject,
  deleteStoredObject,
  validateAndDecodeImage,
  validateAndDecodeGlb,
};

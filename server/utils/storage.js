const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { reserveMediaObject, releaseMediaObject } = require("./storageQuota");

const UPLOADS_ROOT = path.resolve(__dirname, "..", "uploads");

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_GLB_BYTES = 25 * 1024 * 1024;

const IMAGE_MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const ALLOWED_IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const CLOUDINARY_ENV_KEYS = [
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
];

let cloudinaryClient;

function getCloudinaryConfig() {
  return {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME?.trim(),
    apiKey: process.env.CLOUDINARY_API_KEY?.trim(),
    apiSecret: process.env.CLOUDINARY_API_SECRET?.trim(),
  };
}

function hasAnyCloudinaryConfig() {
  return CLOUDINARY_ENV_KEYS.some((key) => Boolean(process.env[key]?.trim()));
}

function isCloudinaryConfigured() {
  return CLOUDINARY_ENV_KEYS.every((key) => Boolean(process.env[key]?.trim()));
}

function isVercelBlobConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

function getStorageProvider() {
  if (isVercelBlobConfigured()) return "vercel_blob";
  if (isCloudinaryConfigured()) return "cloudinary";
  if (hasAnyCloudinaryConfig()) return "misconfigured";
  return process.env.NODE_ENV === "production" ? "unconfigured" : "local";
}

function getCloudinaryClient() {
  const config = getCloudinaryConfig();
  if (!isCloudinaryConfigured()) {
    const error = new Error("Cloudinary upload storage is not fully configured.");
    error.code = "UPLOAD_STORAGE_NOT_CONFIGURED";
    throw error;
  }
  if (!cloudinaryClient) {
    cloudinaryClient = require("cloudinary").v2;
    cloudinaryClient.config({
      cloud_name: config.cloudName,
      api_key: config.apiKey,
      api_secret: config.apiSecret,
      secure: true,
    });
  }
  return cloudinaryClient;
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

function getCloudinaryPublicId(objectKey, resourceType) {
  const normalizedKey = objectKey.replace(/^\/+/, "").replace(/\\/g, "/");
  return resourceType === "raw"
    ? normalizedKey
    : normalizedKey.slice(0, -path.posix.extname(normalizedKey).length);
}

function getCloudinaryResourceType(objectKey) {
  return path.posix.extname(objectKey).toLowerCase() === ".glb" ? "raw" : "image";
}

async function saveCloudinaryObject(objectKey, buffer, contentType, dependencies = {}) {
  const client = dependencies.client || getCloudinaryClient();
  const reserve = dependencies.reserve || reserveMediaObject;
  const release = dependencies.release || releaseMediaObject;
  const resourceType = contentType === "model/gltf-binary" ? "raw" : "image";
  const publicId = getCloudinaryPublicId(objectKey, resourceType);
  await reserve(objectKey, buffer.length);

  let uploaded;
  try {
    uploaded = await new Promise((resolve, reject) => {
      const uploadStream = client.uploader.upload_stream(
        {
          resource_type: resourceType,
          public_id: publicId,
          overwrite: false,
          unique_filename: false,
          use_filename: false,
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      );
      uploadStream.end(buffer);
    });
    if (!uploaded?.secure_url) {
      throw new Error("Cloudinary returned no secure URL for the uploaded file.");
    }
  } catch (err) {
    try {
      await release(objectKey);
    } catch (releaseError) {
      console.error("Media storage reservation release failed:", releaseError.message);
    }
    const storageError = new Error("Cloudinary upload failed.");
    storageError.code = "UPLOAD_STORAGE_FAILED";
    storageError.cause = err;
    throw storageError;
  }

  return {
    provider: "cloudinary",
    objectKey,
    url: uploaded.secure_url,
  };
}

async function saveVercelBlobObject(objectKey, buffer, contentType) {
  const { put } = require("@vercel/blob");
  const normalizedKey = String(objectKey || "").replace(/^\/+/, "").replace(/\\/g, "/");
  const uploaded = await put(normalizedKey, buffer, {
    access: "public",
    contentType: contentType || undefined,
    addRandomSuffix: true,
  });
  return {
    provider: "vercel_blob",
    objectKey: `vercel_blob:${uploaded.pathname}`,
    url: uploaded.url,
  };
}

async function saveStoredObject(objectKey, buffer, contentType) {
  const provider = getStorageProvider();
  if (provider === "vercel_blob") {
    return saveVercelBlobObject(objectKey, buffer, contentType);
  }
  if (provider === "local") return saveLocalObject(objectKey, buffer);
  if (provider === "cloudinary") {
    return saveCloudinaryObject(objectKey, buffer, contentType);
  }

  const error = new Error(
    "Upload storage is not configured. Configure Vercel Blob or Cloudinary before accepting production uploads."
  );
  error.code = "UPLOAD_STORAGE_NOT_CONFIGURED";
  throw error;
}

async function deleteStoredObject(objectKey) {
  if (!objectKey || typeof objectKey !== "string") return false;
  if (objectKey.startsWith("vercel_blob:")) {
    const pathname = objectKey.slice("vercel_blob:".length);
    const { del } = require("@vercel/blob");
    await del(pathname);
    return true;
  }
  if (objectKey.startsWith("http://") || objectKey.startsWith("https://")) return false;

  const provider = getStorageProvider();
  if (provider === "cloudinary") {
    const normalizedKey = objectKey.replace(/^\/+/, "").replace(/\\/g, "/");
    const resourceType = getCloudinaryResourceType(normalizedKey);
    const result = await getCloudinaryClient().uploader.destroy(
      getCloudinaryPublicId(normalizedKey, resourceType),
      { resource_type: resourceType, type: "upload", invalidate: true }
    );
    if (!["ok", "not found"].includes(result?.result)) {
      const error = new Error("Cloudinary could not delete the stored file.");
      error.code = "UPLOAD_STORAGE_FAILED";
      throw error;
    }
    await releaseMediaObject(normalizedKey);
    return result.result === "ok";
  }
  if (provider !== "local") return false;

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

function validateAndDecodeImage({ data, fileName, mimeType, maxBytes = MAX_IMAGE_BYTES }) {
  const decoded = parseDataUrlOrBase64(data, mimeType);
  const resolvedMime = decoded.mimeType || String(mimeType || "").toLowerCase();
  const extFromName = path.extname(String(fileName || "")).toLowerCase();

  if (!IMAGE_MIME_TO_EXT[resolvedMime]) {
    throw new Error("Only JPG, PNG, and WEBP images are allowed.");
  }
  if (extFromName && !ALLOWED_IMAGE_EXTS.has(extFromName)) {
    throw new Error("Invalid image file extension.");
  }
  if (decoded.buffer.length === 0 || decoded.buffer.length > maxBytes) {
    const maxMb = maxBytes / (1024 * 1024);
    throw new Error(`Image must be between 1 byte and ${maxMb} MB.`);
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
  getStorageProvider,
  hasAnyCloudinaryConfig,
  isCloudinaryConfigured,
  buildObjectKey,
  saveLocalObject,
  saveCloudinaryObject,
  saveStoredObject,
  deleteStoredObject,
  validateAndDecodeImage,
  validateAndDecodeGlb,
};

const assert = require("assert");
const {
  getStorageProvider,
  saveCloudinaryObject,
  saveStoredObject,
} = require("../utils/storage");
const { isEmailConfigured, sendNotificationEmail } = require("../utils/mailer");
const {
  MAX_MEDIA_STORAGE_BYTES,
  reserveMediaObject,
} = require("../utils/storageQuota");

const configKeys = [
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
  "RESEND_API_KEY",
  "RESEND_FROM",
];
const originalEnv = Object.fromEntries(
  [...configKeys, "NODE_ENV"].map((key) => [key, process.env[key]])
);

async function run() {
  try {
    for (const key of configKeys) delete process.env[key];
    process.env.NODE_ENV = "development";
    assert.strictEqual(getStorageProvider(), "local");
    assert.strictEqual(isEmailConfigured(), false);

    process.env.NODE_ENV = "production";
    assert.strictEqual(getStorageProvider(), "unconfigured");
    await assert.rejects(
      saveStoredObject("profile-photos/user-1/test.png", Buffer.from("data"), "image/png"),
      (err) => err.code === "UPLOAD_STORAGE_NOT_CONFIGURED"
    );

    process.env.CLOUDINARY_CLOUD_NAME = "cloud";
    assert.strictEqual(getStorageProvider(), "misconfigured");
    await assert.rejects(
      saveStoredObject("profile-photos/user-1/test.png", Buffer.from("data"), "image/png"),
      (err) => err.code === "UPLOAD_STORAGE_NOT_CONFIGURED"
    );

    process.env.CLOUDINARY_API_KEY = "api-key";
    process.env.CLOUDINARY_API_SECRET = "api-secret";
    assert.strictEqual(getStorageProvider(), "cloudinary");
    let uploadOptions;
    let reservedKey;
    const stored = await saveCloudinaryObject(
      "product-images/user-2/test.png",
      Buffer.from("image"),
      "image/png",
      {
        client: {
          uploader: {
            upload_stream: (options, callback) => {
              uploadOptions = options;
              return {
                end: () => callback(null, { secure_url: "https://res.cloudinary.com/demo/image/upload/test.png" }),
              };
            },
          },
        },
        reserve: async (key) => { reservedKey = key; },
        release: async () => {},
      }
    );
    assert.strictEqual(stored.provider, "cloudinary");
    assert.strictEqual(reservedKey, "product-images/user-2/test.png");
    assert.strictEqual(stored.url, "https://res.cloudinary.com/demo/image/upload/test.png");
    assert.strictEqual(uploadOptions.resource_type, "image");
    assert.strictEqual(uploadOptions.public_id, "product-images/user-2/test");

    let rawUploadOptions;
    await saveCloudinaryObject(
      "product-3d/product-9/model.glb",
      Buffer.from("glTF"),
      "model/gltf-binary",
      {
        client: {
          uploader: {
            upload_stream: (options, callback) => {
              rawUploadOptions = options;
              return { end: () => callback(null, { secure_url: "https://res.cloudinary.com/demo/raw/upload/model.glb" }) };
            },
          },
        },
        reserve: async () => {},
        release: async () => {},
      }
    );
    assert.strictEqual(rawUploadOptions.resource_type, "raw");
    assert.strictEqual(rawUploadOptions.public_id, "product-3d/product-9/model.glb");

    let releasedKey;
    await assert.rejects(
      saveCloudinaryObject(
        "product-images/user-2/failure.png",
        Buffer.from("image"),
        "image/png",
        {
          client: {
            uploader: {
              upload_stream: (_options, callback) => ({
                end: () => callback(new Error("storage unavailable")),
              }),
            },
          },
          reserve: async () => {},
          release: async (key) => { releasedKey = key; },
        }
      ),
      (err) =>
        err.code === "UPLOAD_STORAGE_FAILED" &&
        err.cause.message === "storage unavailable"
    );
    assert.strictEqual(releasedKey, "product-images/user-2/failure.png");

    const makeQuotaPool = (usedBytes) => {
      let totalBytes = BigInt(usedBytes);
      const queries = [];
      const client = {
        query: async (sql, params) => {
          queries.push(sql);
          if (sql.includes("COALESCE(SUM(size_bytes)")) {
            return { rows: [{ total_bytes: totalBytes.toString() }] };
          }
          if (sql.startsWith("INSERT INTO media_storage_objects")) {
            totalBytes += BigInt(params[1]);
            return { rowCount: 1 };
          }
          return { rows: [] };
        },
        release: () => {},
      };
      return {
        queries,
        connect: async () => client,
      };
    };
    const quotaPool = makeQuotaPool(MAX_MEDIA_STORAGE_BYTES - 1);
    await reserveMediaObject("image.png", 1, quotaPool);
    assert(
      quotaPool.queries.some((sql) => sql.includes("pg_advisory_xact_lock")),
      "Quota reservations should serialize concurrent uploads."
    );
    await assert.rejects(
      reserveMediaObject("too-large.png", 1, makeQuotaPool(MAX_MEDIA_STORAGE_BYTES)),
      (err) => err.code === "MEDIA_STORAGE_LIMIT_REACHED"
    );

    process.env.RESEND_API_KEY = "test-key";
    process.env.RESEND_FROM = "BuyWise <noreply@example.com>";
    assert.strictEqual(isEmailConfigured(), true);
    let sentPayload;
    const emailResult = await sendNotificationEmail(
      { to: "seller@example.com", subject: "Setup", text: "Finish setup." },
      {
        emails: {
          send: async (payload) => {
            sentPayload = payload;
            return { data: { id: "email-test-id" }, error: null };
          },
        },
      }
    );
    assert.strictEqual(emailResult.sent, true);
    assert.strictEqual(sentPayload.from, process.env.RESEND_FROM);
    assert.strictEqual(sentPayload.to, "seller@example.com");
    const originalConsoleError = console.error;
    console.error = () => {};
    try {
      const failedEmail = await sendNotificationEmail(
        { to: "seller@example.com", subject: "Setup", text: "Finish setup." },
        { emails: { send: async () => ({ data: null, error: { message: "Invalid API key." } }) } }
      );
      assert.strictEqual(failedEmail.sent, false);
      assert.strictEqual(failedEmail.configured, true);
    } finally {
      console.error = originalConsoleError;
    }
    console.log("Service configuration checks passed.");
  } finally {
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

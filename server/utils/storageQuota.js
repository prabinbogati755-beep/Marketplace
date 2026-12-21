const MAX_MEDIA_STORAGE_BYTES = 8 * 1000 * 1000 * 1000;

function getDatabasePool() {
  return require("../config/db");
}

async function reserveMediaObject(objectKey, sizeBytes, dbPool = getDatabasePool()) {
  if (!objectKey || !Number.isSafeInteger(sizeBytes) || sizeBytes <= 0) {
    throw new Error("A valid object key and size are required.");
  }

  const client = await dbPool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(17022026, 1);");
    const usage = await client.query(
      "SELECT COALESCE(SUM(size_bytes), 0)::text AS total_bytes FROM media_storage_objects;"
    );
    const usedBytes = BigInt(usage.rows[0].total_bytes);
    if (usedBytes + BigInt(sizeBytes) > BigInt(MAX_MEDIA_STORAGE_BYTES)) {
      const error = new Error("The 8 GB upload storage limit has been reached.");
      error.code = "MEDIA_STORAGE_LIMIT_REACHED";
      throw error;
    }

    await client.query(
      "INSERT INTO media_storage_objects (object_key, size_bytes) VALUES ($1, $2);",
      [objectKey, sizeBytes]
    );
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch((rollbackError) => {
      console.error("Media storage reservation rollback failed:", rollbackError.message);
    });
    throw err;
  } finally {
    client.release();
  }
}

async function releaseMediaObject(objectKey, dbPool = getDatabasePool()) {
  if (!objectKey) return false;
  const result = await dbPool.query(
    "DELETE FROM media_storage_objects WHERE object_key = $1;",
    [objectKey]
  );
  return result.rowCount > 0;
}

module.exports = {
  MAX_MEDIA_STORAGE_BYTES,
  reserveMediaObject,
  releaseMediaObject,
};

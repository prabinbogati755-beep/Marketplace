DO $$
BEGIN
  IF to_regclass('media_storage_objects') IS NULL THEN
    IF to_regclass('r2_storage_objects') IS NOT NULL THEN
      ALTER TABLE r2_storage_objects RENAME TO media_storage_objects;
    ELSE
      CREATE TABLE media_storage_objects (
        object_key TEXT PRIMARY KEY,
        size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    END IF;
  END IF;
END
$$;

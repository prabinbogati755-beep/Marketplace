CREATE TABLE IF NOT EXISTS r2_storage_objects (
  object_key TEXT PRIMARY KEY,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS submission_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_products_submission_id
  ON products (submission_id)
  WHERE submission_id IS NOT NULL;

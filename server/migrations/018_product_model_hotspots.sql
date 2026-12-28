ALTER TABLE products
  ADD COLUMN IF NOT EXISTS model_hotspots JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE product_3d_requests
  ADD COLUMN IF NOT EXISTS model_hotspots JSONB NOT NULL DEFAULT '[]'::jsonb;

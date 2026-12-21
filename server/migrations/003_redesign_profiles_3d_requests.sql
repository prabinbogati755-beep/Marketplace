-- BuyWise Redesign Migration: Profile Avatars, Product Soft Delete, and 3D Model Requests
-- Idempotent & Non-Destructive

-- 1. Profile avatar columns on users
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_object_key TEXT;

-- 2. Soft-delete support on products to preserve order/cart history
ALTER TABLE products ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE products ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_products_active_visible
  ON products (is_deleted, is_active, status, created_at DESC);

-- 3. 3D Model Requests workflow (Seller -> Admin -> Customer)
CREATE TABLE IF NOT EXISTS product_3d_requests (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  seller_id INTEGER NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  status VARCHAR(30) NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'in_review', 'in_progress', 'ready', 'declined')),
  seller_note TEXT,
  admin_note TEXT,
  model_object_key TEXT,
  model_url TEXT,
  reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_product_3d_requests_product_id
  ON product_3d_requests (product_id);

CREATE INDEX IF NOT EXISTS idx_product_3d_requests_seller_id
  ON product_3d_requests (seller_id);

CREATE INDEX IF NOT EXISTS idx_product_3d_requests_status
  ON product_3d_requests (status);

CREATE TABLE IF NOT EXISTS product_mesh_info (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  mesh_name TEXT NOT NULL,
  title TEXT,
  description TEXT,
  subtitle TEXT,
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  icon TEXT,
  image TEXT,
  learn_more_url TEXT,
  UNIQUE (product_id, mesh_name)
);

CREATE INDEX IF NOT EXISTS idx_product_mesh_info_product_id
  ON product_mesh_info (product_id);

-- Add profile data, secondary contacts, and seller login linking without
-- converting any existing approved seller accounts.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS gender VARCHAR(40),
  ADD COLUMN IF NOT EXISTS country VARCHAR(100) NOT NULL DEFAULT 'Nepal',
  ADD COLUMN IF NOT EXISTS linked_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_contact_check;
ALTER TABLE users
  ADD CONSTRAINT users_contact_check
  CHECK (email IS NOT NULL OR phone IS NOT NULL OR linked_user_id IS NOT NULL);

ALTER TABLE sellers
  ADD COLUMN IF NOT EXISTS seller_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_sellers_seller_user_id
  ON sellers (seller_user_id)
  WHERE seller_user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS contacts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(10) NOT NULL CHECK (type IN ('email', 'phone')),
  value TEXT NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_contacts_user_type_value
  ON contacts (user_id, type, LOWER(value));

CREATE UNIQUE INDEX IF NOT EXISTS idx_contacts_one_primary_per_type
  ON contacts (user_id, type)
  WHERE is_primary = TRUE;

CREATE TABLE IF NOT EXISTS password_setup_tokens (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

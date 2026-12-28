ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_contact_check;

ALTER TABLE users
  ADD CONSTRAINT users_contact_check
  CHECK (email IS NOT NULL OR phone IS NOT NULL OR linked_user_id IS NOT NULL OR role = 'delivery');

CREATE TABLE IF NOT EXISTS delivery_login_attempts (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  failed_attempts SMALLINT NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 5),
  locked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

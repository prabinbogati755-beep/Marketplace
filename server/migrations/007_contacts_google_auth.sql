ALTER TABLE users
  ADD COLUMN IF NOT EXISTS google_sub TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub
  ON users (google_sub)
  WHERE google_sub IS NOT NULL;

UPDATE contacts AS c
SET is_primary = FALSE
FROM users AS u
WHERE c.user_id = u.id
  AND c.type = 'email'
  AND c.is_primary = TRUE
  AND (u.email IS NULL OR LOWER(c.value) <> LOWER(u.email));

UPDATE contacts AS c
SET is_primary = FALSE
FROM users AS u
WHERE c.user_id = u.id
  AND c.type = 'phone'
  AND c.is_primary = TRUE
  AND (u.phone IS NULL OR c.value <> u.phone);

INSERT INTO contacts (user_id, type, value, is_primary)
SELECT id, 'email', LOWER(email), TRUE
FROM users
WHERE email IS NOT NULL
ON CONFLICT (user_id, type, (LOWER(value)))
DO UPDATE SET is_primary = TRUE;

INSERT INTO contacts (user_id, type, value, is_primary)
SELECT id, 'phone', phone, TRUE
FROM users
WHERE phone IS NOT NULL
ON CONFLICT (user_id, type, (LOWER(value)))
DO UPDATE SET is_primary = TRUE;

CREATE OR REPLACE FUNCTION sync_user_primary_contacts()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.email IS DISTINCT FROM OLD.email THEN
    UPDATE contacts
    SET is_primary = FALSE
    WHERE user_id = NEW.id
      AND type = 'email'
      AND is_primary = TRUE
      AND (NEW.email IS NULL OR LOWER(value) <> LOWER(NEW.email));

    IF NEW.email IS NOT NULL THEN
      INSERT INTO contacts (user_id, type, value, is_primary)
      VALUES (NEW.id, 'email', LOWER(NEW.email), TRUE)
      ON CONFLICT (user_id, type, (LOWER(value)))
      DO UPDATE SET is_primary = TRUE;
    END IF;
  END IF;

  IF TG_OP = 'INSERT' OR NEW.phone IS DISTINCT FROM OLD.phone THEN
    UPDATE contacts
    SET is_primary = FALSE
    WHERE user_id = NEW.id
      AND type = 'phone'
      AND is_primary = TRUE
      AND (NEW.phone IS NULL OR value <> NEW.phone);

    IF NEW.phone IS NOT NULL THEN
      INSERT INTO contacts (user_id, type, value, is_primary)
      VALUES (NEW.id, 'phone', NEW.phone, TRUE)
      ON CONFLICT (user_id, type, (LOWER(value)))
      DO UPDATE SET is_primary = TRUE;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER users_sync_primary_contacts
AFTER INSERT OR UPDATE OF email, phone ON users
FOR EACH ROW
EXECUTE FUNCTION sync_user_primary_contacts();

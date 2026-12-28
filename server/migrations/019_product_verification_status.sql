ALTER TABLE products
  ADD COLUMN IF NOT EXISTS verification_status VARCHAR(30);

UPDATE products p
SET verification_status = CASE
  WHEN p.seller_id IS NULL THEN 'fake'
  WHEN p.status = 'approved'
    AND EXISTS (
      SELECT 1
      FROM sellers s
      WHERE s.id = p.seller_id
        AND s.status = 'approved'
    )
    THEN 'verified'
  ELSE 'verification_in_progress'
END
WHERE verification_status IS NULL;

ALTER TABLE products
  ALTER COLUMN verification_status SET DEFAULT 'verification_in_progress',
  ALTER COLUMN verification_status SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'products_verification_status_check'
      AND conrelid = 'products'::regclass
  ) THEN
    ALTER TABLE products
      ADD CONSTRAINT products_verification_status_check
      CHECK (verification_status IN ('fake', 'verified', 'verification_in_progress'));
  END IF;
END $$;

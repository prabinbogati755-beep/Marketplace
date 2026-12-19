CREATE UNIQUE INDEX IF NOT EXISTS orders_user_payment_reference_unique
  ON orders (user_id, payment_reference)
  WHERE payment_reference IS NOT NULL;

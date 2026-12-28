CREATE TABLE IF NOT EXISTS cod_delivery_confirmations (
  order_item_id INTEGER PRIMARY KEY REFERENCES order_items(id) ON DELETE CASCADE,
  code_hash CHAR(64) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  failed_attempts SMALLINT NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 5),
  resend_count SMALLINT NOT NULL DEFAULT 0 CHECK (resend_count >= 0),
  last_issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  customer_confirmed_at TIMESTAMPTZ,
  customer_confirmed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  seller_confirmed_at TIMESTAMPTZ,
  seller_confirmed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cod_delivery_confirmations_expiry
  ON cod_delivery_confirmations (expires_at);

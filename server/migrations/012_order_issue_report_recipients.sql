CREATE TABLE IF NOT EXISTS report_seller_recipients (
  report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  seller_id INTEGER NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (report_id, seller_id)
);

CREATE INDEX IF NOT EXISTS idx_report_seller_recipients_seller_created
  ON report_seller_recipients (seller_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reports_order_cancellation_requests
  ON reports (target_id, created_at DESC)
  WHERE target_type = 'order' AND reason = 'Order cancellation request';

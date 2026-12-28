CREATE INDEX IF NOT EXISTS idx_order_items_out_for_delivery_updated
  ON order_items (updated_at, id)
  WHERE status = 'out_for_delivery';

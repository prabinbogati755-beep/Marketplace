UPDATE platform_settings
SET value = '0',
    updated_at = NOW()
WHERE key = 'delivery_charge';

INSERT INTO platform_settings (key, value)
VALUES ('delivery_charge', '0')
ON CONFLICT (key) DO NOTHING;

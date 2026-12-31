-- Customer-facing support contact: email and mobile.
UPDATE settings
SET
  value = jsonb_set(
    jsonb_set(
      jsonb_set(COALESCE(value, '{}'::jsonb), '{supportEmail}', '"dwaartak@gmail.com"'::jsonb, true),
      '{supportPhone}',
      '"919183633101"'::jsonb,
      true
    ),
    '{whatsappNumber}',
    '"919183633101"'::jsonb,
    true
  ),
  "updatedAt" = NOW()
WHERE key = 'brand';

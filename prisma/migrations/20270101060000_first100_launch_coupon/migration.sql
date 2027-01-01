-- Launch-day FIRST100 coupon: ₹100 off, first 40 successful redemptions, 1 Jan 2027 IST only.
ALTER TABLE "coupons" ADD COLUMN IF NOT EXISTS "autoExpired" BOOLEAN NOT NULL DEFAULT false;

INSERT INTO "coupons" (
  "id",
  "code",
  "description",
  "descriptionHi",
  "type",
  "value",
  "maxDiscountPaise",
  "minOrderPaise",
  "firstOrderOnly",
  "startsAt",
  "endsAt",
  "usageLimit",
  "perUserLimit",
  "usedCount",
  "active",
  "autoExpired",
  "createdAt"
) VALUES (
  'first100launch20270101',
  'FIRST100',
  'Enjoy ₹100 OFF on your first order today! Use FIRST100.',
  'आज अपने पहले ऑर्डर पर ₹100 की छूट पाएँ! FIRST100 लगाएँ।',
  'FLAT',
  10000,
  10000,
  0,
  false,
  TIMESTAMP '2026-12-31 18:30:00',
  TIMESTAMP '2027-01-01 18:29:59.999',
  40,
  1,
  0,
  true,
  false,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("code") DO UPDATE SET
  "description" = EXCLUDED."description",
  "descriptionHi" = EXCLUDED."descriptionHi",
  "type" = EXCLUDED."type",
  "value" = EXCLUDED."value",
  "maxDiscountPaise" = EXCLUDED."maxDiscountPaise",
  "minOrderPaise" = EXCLUDED."minOrderPaise",
  "firstOrderOnly" = EXCLUDED."firstOrderOnly",
  "startsAt" = EXCLUDED."startsAt",
  "endsAt" = EXCLUDED."endsAt",
  "usageLimit" = EXCLUDED."usageLimit",
  "perUserLimit" = EXCLUDED."perUserLimit";

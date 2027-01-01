-- Close the launch-day FIRST100 offer. Later FIRST100 attempts must pay the regular amount.
UPDATE "coupons"
SET
  "active" = false,
  "autoExpired" = true,
  "endsAt" = CURRENT_TIMESTAMP
WHERE "code" = 'FIRST100';

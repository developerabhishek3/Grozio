-- Stop advertising the first-order and free-delivery coupons on the customer PWA.
UPDATE coupons
SET active = false
WHERE code IN ('WELCOME50', 'FREEDEL');

UPDATE banners
SET active = false
WHERE title ILIKE '%50 off%'
   OR "titleHi" LIKE '%पहले ऑर्डर%'
   OR COALESCE(subtitle, '') ILIKE '%WELCOME50%'
   OR COALESCE("subtitleHi", '') ILIKE '%WELCOME50%';

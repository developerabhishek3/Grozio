-- The price list names Fortune on the kilo rates for maida, besan and sooji.
UPDATE products p
SET brand = 'Fortune', "updatedAt" = CURRENT_TIMESTAMP
FROM shops s
WHERE p."shopId" = s.id
  AND s.slug = 'dwaartak-fresh'
  AND p.name IN ('Maida', 'Besan', 'Sooji (Rava)');

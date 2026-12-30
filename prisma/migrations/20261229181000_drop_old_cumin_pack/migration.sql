-- The updated jeera price is per kg. The old 200 g pack is not one of the loose sizes.
UPDATE product_variants pv
SET active = false, "updatedAt" = CURRENT_TIMESTAMP
FROM products p
JOIN shops s ON s.id = p."shopId"
WHERE pv."productId" = p.id
  AND s.slug = 'dwaartak-fresh'
  AND p.name = 'Cumin Seeds'
  AND pv.label = '200 g'
  AND pv.active;

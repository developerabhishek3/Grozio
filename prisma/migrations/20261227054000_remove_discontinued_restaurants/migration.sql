-- Remove discontinued restaurants and sweet shops.
-- Retain deactivated records only when needed to preserve orders and financial history.
DO $$
DECLARE
  target RECORD;
  preserve_history BOOLEAN;
BEGIN
  FOR target IN
    SELECT id, slug FROM shops
    WHERE slug IN (
    'preeti-chat-bhandar',
    'bundeli-restaurant-niwari',
    'indiana-restaurant-niwari',
    'royal-fast-food-niwari',
    'shankar-mishthan-bhandar',
    'deepak-dhaba',
    'bhola-restaurant-niwari',
    'cafe-no-mads-niwari',
    'kaptan-mishthan-bhandar'
    )
    FOR UPDATE
  LOOP
    DELETE FROM carts WHERE "shopId" = target.id;
    DELETE FROM cart_items
    WHERE "variantId" IN (
      SELECT v.id FROM product_variants v
      JOIN products p ON p.id = v."productId"
      WHERE p."shopId" = target.id
    );

    UPDATE banners SET active = false
    WHERE split_part(split_part(link, '?', 1), '#', 1) IN ('/shops/' || target.slug, '/shops/' || target.slug || '/')
       OR regexp_replace(split_part(split_part(link, '?', 1), '#', 1), '^https?://[^/]+', '') IN ('/shops/' || target.slug, '/shops/' || target.slug || '/')
       OR regexp_replace(split_part(split_part(link, '?', 1), '#', 1), '^https?://[^/]+', '') IN (
         SELECT '/products/' || p.id FROM products p WHERE p."shopId" = target.id
       );

    UPDATE coupons SET active = false WHERE "shopId" = target.id;

    SELECT
      EXISTS (SELECT 1 FROM orders WHERE "shopId" = target.id)
      OR EXISTS (SELECT 1 FROM reviews WHERE "shopId" = target.id)
      OR EXISTS (SELECT 1 FROM ledger_entries WHERE "shopId" = target.id)
      OR EXISTS (SELECT 1 FROM payouts WHERE "shopId" = target.id)
      OR EXISTS (SELECT 1 FROM coupons WHERE "shopId" = target.id)
      OR EXISTS (
        SELECT 1 FROM order_items oi
        JOIN product_variants v ON v.id = oi."variantId"
        JOIN products p ON p.id = v."productId"
        WHERE p."shopId" = target.id
      )
    INTO preserve_history;

    IF preserve_history THEN
      UPDATE shops
      SET status = 'DEACTIVATED', "isAcceptingOrders" = false, featured = false, "updatedAt" = CURRENT_TIMESTAMP
      WHERE id = target.id;
      UPDATE products
      SET active = false, "adminDisabled" = true, "updatedAt" = CURRENT_TIMESTAMP
      WHERE "shopId" = target.id;
      UPDATE product_variants SET active = false
      WHERE "productId" IN (SELECT id FROM products WHERE "shopId" = target.id);
      DELETE FROM shop_categories WHERE "shopId" = target.id;
    ELSE
      DELETE FROM shops WHERE id = target.id;
    END IF;
  END LOOP;
END $$;

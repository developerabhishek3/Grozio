-- Transfer retail catalogues to DwaarTak's own store and remove third-party marts and stores.
-- Preserve order and financial history by deactivating shops that have historical records.
DO $$
DECLARE
  own_id TEXT;
  target RECORD;
  src_p products%ROWTYPE;
  src_v product_variants%ROWTYPE;
  dest_id TEXT;
  new_id TEXT;
  preserve_history BOOLEAN;
  slugs TEXT[] := ARRAY[
    'as-mart-2oxy',
    'kherapati-phool-bhandar',
    'laxmi-supermart',
    'ramraja-super-mart',
    'aapna-kirana-store',
    'rimjhim-general-store',
    'modi-medical-store'
  ];
BEGIN
  SELECT id INTO own_id FROM shops WHERE slug = 'dwaartak-fresh' FOR UPDATE;

  IF own_id IS NULL THEN
    IF EXISTS (
      SELECT 1 FROM products pr JOIN shops s ON s.id = pr."shopId"
      WHERE s.slug <> 'dwaartak-fresh'
        AND (s.slug = ANY(slugs) OR s.type IN ('GROCERY','GENERAL','STATIONERY','PHARMACY'))
        AND s.status = 'ACTIVE' AND pr.active AND NOT pr."adminDisabled"
    ) THEN
      RAISE EXCEPTION 'DwaarTak Fresh is required to transfer retail products';
    END IF;
  ELSE
    FOR src_p IN
      SELECT pr.* FROM products pr
      JOIN shops s ON s.id = pr."shopId"
      JOIN categories c ON c.id = pr."categoryId"
      WHERE s.id <> own_id
        AND (s.slug = ANY(slugs) OR s.type IN ('GROCERY','GENERAL','STATIONERY','PHARMACY'))
        AND s.status = 'ACTIVE'
        AND pr.active AND NOT pr."adminDisabled" AND c.active
        AND NOT pr."requiresPrescription"
      ORDER BY CASE WHEN s.slug = 'laxmi-supermart' THEN 0 ELSE 1 END, s.slug, pr."createdAt", pr.id
    LOOP
      dest_id := NULL;
      SELECT d.id INTO dest_id FROM products d
      WHERE d."shopId" = own_id AND d.active AND NOT d."adminDisabled"
        AND d."categoryId" = src_p."categoryId"
        AND trim(regexp_replace(regexp_replace(lower(d.name), '\m[0-9]+(\.[0-9]+)?\s*(ml|kg|l|g|pcs?)\M', ' ', 'g'), '[^[:alnum:]]+', ' ', 'g'))
          = trim(regexp_replace(regexp_replace(lower(src_p.name), '\m[0-9]+(\.[0-9]+)?\s*(ml|kg|l|g|pcs?)\M', ' ', 'g'), '[^[:alnum:]]+', ' ', 'g'))
        AND (
          coalesce(d.brand,'') = '' OR coalesce(src_p.brand,'') = ''
          OR replace(lower(d.brand), chr(39), '') = replace(lower(src_p.brand), chr(39), '')
        )
      ORDER BY d."createdAt", d.id LIMIT 1;

      IF dest_id IS NULL THEN
        dest_id := 'own_' || md5(src_p.id);
        INSERT INTO products
        SELECT (jsonb_populate_record(NULL::products, to_jsonb(src_p) || jsonb_build_object(
          'id', dest_id,
          'shopId', own_id,
          'description', 'Sold and delivered by DwaarTak.',
          'descriptionHi', 'द्वार तक द्वारा बेचा और पहुँचाया जाता है।',
          'soldCount', 0,
          'updatedAt', CURRENT_TIMESTAMP
        ))).*;
      END IF;

      FOR src_v IN SELECT * FROM product_variants WHERE "productId" = src_p.id AND active ORDER BY "sortOrder" LOOP
        IF NOT EXISTS (SELECT 1 FROM product_variants WHERE "productId" = dest_id AND lower(label) = lower(src_v.label)) THEN
          new_id := 'own_' || md5(src_v.id);
          INSERT INTO product_variants
          SELECT (jsonb_populate_record(NULL::product_variants, to_jsonb(src_v) || jsonb_build_object(
            'id', new_id,
            'productId', dest_id,
            'sortOrder', (SELECT count(*) FROM product_variants WHERE "productId" = dest_id),
            'updatedAt', CURRENT_TIMESTAMP
          ))).*;
        END IF;
      END LOOP;

      UPDATE banners SET link = '/products/' || dest_id
      WHERE active AND regexp_replace(split_part(split_part(link, '?', 1), '#', 1), '^https?://[^/]+', '') = '/products/' || src_p.id;
    END LOOP;

    INSERT INTO shop_categories ("shopId","categoryId")
    SELECT DISTINCT own_id, pr."categoryId" FROM products pr
    WHERE pr."shopId" = own_id AND pr.active AND NOT pr."adminDisabled"
    ON CONFLICT DO NOTHING;

    UPDATE shops SET
      description = 'Groceries, fruits, vegetables, dairy and daily essentials — sold and delivered by DwaarTak.',
      "descriptionHi" = 'किराना, फल, सब्ज़ियाँ, डेयरी और रोज़मर्रा का सामान — द्वार तक से सीधे आपके घर।',
      "updatedAt" = CURRENT_TIMESTAMP
    WHERE id = own_id;
  END IF;

  FOR target IN
    SELECT id, slug FROM shops
    WHERE slug <> 'dwaartak-fresh'
      AND (slug = ANY(slugs) OR type IN ('GROCERY','GENERAL','STATIONERY','PHARMACY'))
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

-- Keep only items with prices from the handwritten kirana list (+ Ashirvaad atta 5 kg ₹265 / 10 kg ₹495).
DO $$
DECLARE
  own_id text;
  cat_id text;
  pid text;
  vid text;
  keep_names text[] := ARRAY[
    'Whole Wheat Atta',
    'Maida', 'Besan', 'Sooji (Rava)', 'Poha', 'Basmati Rice', 'Patanjali Daliya', 'Lotus Sabudana',
    'Soyabean Oil', 'Mustard Oil',
    'Turmeric Powder', 'Coriander Powder', 'Red Chilli Powder',
    'Cumin Seeds', 'Black Pepper',
    'Meat Masala', 'Garam Masala', 'Paneer Masala',
    'Haldiram''s Aloo Bhujia', 'Haldiram''s Sev', 'Haldiram''s Meetha',
    'Parle-G', 'Good Day Butter Cookies',
    'Toor Dal', 'Moong Dal', 'Chana Dal', 'Urad Dal',
    'Tata Salt', 'Sugar', 'Sugar Packet', 'Jaggery',
    'Red Label Tea', 'Taso Tea', 'Surf Excel'
  ];
BEGIN
  SELECT id INTO own_id FROM shops WHERE slug = 'dwaartak-fresh';
  IF own_id IS NULL THEN
    RETURN;
  END IF;

  -- Hide every grocery-aisle SKU that is not on the shopkeeper's price list.
  UPDATE products p
  SET active = false, "updatedAt" = CURRENT_TIMESTAMP
  FROM categories c
  WHERE p."shopId" = own_id
    AND p."categoryId" = c.id
    AND c.slug IN ('grocery-staples', 'oil-masala', 'snacks', 'pulses', 'kitchen-essentials')
    AND p.name <> ALL (keep_names);

  -- Extra atta SKUs and mis-typed masala are not on the list.
  UPDATE products p
  SET active = false, "updatedAt" = CURRENT_TIMESTAMP
  WHERE p."shopId" = own_id
    AND p.name IN (
      'Aashirvaad Atta 5 kg', 'Pillsbury Atta 5 kg', 'Chakki Atta',
      'Patanjali Dhaniya', 'Sabudana', 'Tomato Ketchup'
    );

  -- Only the two Fortune oils belong in the grocery range; other bottled oils are demo stock.
  UPDATE products p
  SET active = false, "updatedAt" = CURRENT_TIMESTAMP
  FROM categories c
  WHERE p."shopId" = own_id
    AND p."categoryId" = c.id
    AND c.slug = 'dairy-bread'
    AND p.name IN (
      'Fortune Oil 1 L', 'Groundnut Oil', 'Refined Sunflower Oil', 'Sesame Oil', 'Ghee'
    );

  -- Ashirvaad atta: only 5 kg ₹265 and 10 kg ₹495.
  UPDATE product_variants pv
  SET "pricePaise" = CASE pv.label
        WHEN '5 kg' THEN 26500
        WHEN '10 kg' THEN 49500
        ELSE pv."pricePaise"
      END,
      "mrpPaise" = NULL,
      active = pv.label IN ('5 kg', '10 kg'),
      "updatedAt" = CURRENT_TIMESTAMP
  FROM products p
  WHERE pv."productId" = p.id
    AND p."shopId" = own_id
    AND p.name = 'Whole Wheat Atta';

  UPDATE products SET brand = 'Aashirvaad', active = true, "adminDisabled" = false, "updatedAt" = CURRENT_TIMESTAMP
  WHERE "shopId" = own_id AND name = 'Whole Wheat Atta';

  -- Basmati rice open @ ₹120/kg.
  SELECT id INTO cat_id FROM categories WHERE slug = 'grocery-staples';
  pid := NULL;
  SELECT pr.id INTO pid FROM products pr
  WHERE pr."shopId" = own_id AND pr.name IN ('Basmati Rice', 'Basmati Rice (Open)')
  ORDER BY (pr.name = 'Basmati Rice') DESC, pr.active DESC, pr."createdAt", pr.id
  LIMIT 1;

  IF pid IS NULL THEN
    pid := 'groc_' || md5(own_id || ':Basmati Rice');
    INSERT INTO products (id, "shopId", "categoryId", name, "nameHi", brand, "imageUrl", tags, "isVeg", active, "adminDisabled", "taxRateBps", "updatedAt")
    VALUES (pid, own_id, cat_id, 'Basmati Rice', 'बासमती चावल', NULL, '/images/products/india-gate-basmati.jpg', ARRAY['basmati rice'], true, true, false, 500, CURRENT_TIMESTAMP);
  ELSE
    UPDATE products SET
      name = 'Basmati Rice', "nameHi" = 'बासमती चावल', "categoryId" = cat_id, brand = NULL,
      active = true, "adminDisabled" = false, "updatedAt" = CURRENT_TIMESTAMP
    WHERE id = pid;
  END IF;

  SELECT pv.id INTO vid FROM product_variants pv
  WHERE pv."productId" = pid AND pv.label = '1 kg' ORDER BY pv.active DESC, pv."createdAt", pv.id LIMIT 1;
  IF vid IS NULL THEN
    vid := 'groc_var_' || md5(pid || ':1 kg');
    INSERT INTO product_variants (id, "productId", label, unit, "pricePaise", stock, active, "sortOrder", "updatedAt")
    VALUES (vid, pid, '1 kg', 'kg', 12000, 50, true, 1000, CURRENT_TIMESTAMP);
  ELSE
    UPDATE product_variants SET unit = 'kg', "pricePaise" = 12000, "mrpPaise" = NULL, active = true, "sortOrder" = 1000, "updatedAt" = CURRENT_TIMESTAMP
    WHERE id = vid;
  END IF;
  PERFORM dt_ensure_standard_quantities(pid, vid, true);

  -- Patanjali daliya 500 g @ ₹35 (the note listed daliya, not dhaniya powder).
  pid := NULL;
  SELECT pr.id INTO pid FROM products pr
  WHERE pr."shopId" = own_id AND pr.name IN ('Patanjali Daliya', 'Patanjali Dhaniya', 'Broken Wheat (Dalia)', 'Wheat Daliya')
  ORDER BY (pr.name = 'Patanjali Daliya') DESC, pr."createdAt", pr.id
  LIMIT 1;

  IF pid IS NULL THEN
    pid := 'groc_' || md5(own_id || ':Patanjali Daliya');
    INSERT INTO products (id, "shopId", "categoryId", name, "nameHi", brand, "imageUrl", tags, "isVeg", active, "adminDisabled", "taxRateBps", "updatedAt")
    VALUES (pid, own_id, cat_id, 'Patanjali Daliya', 'पतंजलि दलिया', 'Patanjali', '/images/products/daliya.webp', ARRAY['patanjali daliya', 'daliya'], true, true, false, 500, CURRENT_TIMESTAMP);
  ELSE
    UPDATE products SET
      name = 'Patanjali Daliya', "nameHi" = 'पतंजलि दलिया', "categoryId" = cat_id, brand = 'Patanjali',
      "imageUrl" = COALESCE("imageUrl", '/images/products/daliya.webp'),
      active = true, "adminDisabled" = false, "updatedAt" = CURRENT_TIMESTAMP
    WHERE id = pid;
  END IF;

  UPDATE product_variants SET active = false, "updatedAt" = CURRENT_TIMESTAMP WHERE "productId" = pid;
  SELECT pv.id INTO vid FROM product_variants pv WHERE pv."productId" = pid AND pv.label = '500 g' ORDER BY pv."createdAt", pv.id LIMIT 1;
  IF vid IS NULL THEN
    vid := 'groc_var_' || md5(pid || ':500 g');
    INSERT INTO product_variants (id, "productId", label, unit, "pricePaise", stock, active, "sortOrder", "updatedAt")
    VALUES (vid, pid, '500 g', 'g', 3500, 50, true, 0, CURRENT_TIMESTAMP);
  ELSE
    UPDATE product_variants SET unit = 'g', "pricePaise" = 3500, "mrpPaise" = NULL, active = true, "sortOrder" = 0, "updatedAt" = CURRENT_TIMESTAMP
    WHERE id = vid;
  END IF;
END $$;
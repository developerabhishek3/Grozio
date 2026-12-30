-- Apply the handwritten grocery price list and split the store into the six aisles.
DO $$
DECLARE
  own_id text;
  cat_id text;
  item record;
  pid text;
  vid text;
  stock_qty integer;
BEGIN
  SELECT id INTO own_id FROM shops WHERE slug = 'dwaartak-fresh';
  IF own_id IS NULL THEN
    RETURN;
  END IF;

  UPDATE categories SET name = 'Atta, Flour & Grains', "nameHi" = 'आटा, मैदा और अनाज', "sortOrder" = 1, active = true WHERE slug = 'grocery-staples';
  UPDATE categories SET name = 'Oil, Ghee & Dairy Essentials', "nameHi" = 'तेल, घी और डेयरी', icon = '🥛', "sortOrder" = 2, active = true WHERE slug = 'dairy-bread';
  UPDATE categories SET name = 'Masala & Spices', "nameHi" = 'मसाले', "sortOrder" = 3, active = true WHERE slug = 'oil-masala';
  UPDATE categories SET name = 'Snacks, Namkeen & Biscuits', "nameHi" = 'स्नैक्स, नमकीन और बिस्कुट', "sortOrder" = 4, active = true WHERE slug = 'snacks';
  UPDATE categories SET "sortOrder" = 8 WHERE slug = 'sweets';
  UPDATE categories SET "sortOrder" = 9 WHERE slug = 'restaurant';
  UPDATE categories SET "sortOrder" = 14 WHERE slug = 'personal-care';
  UPDATE categories SET "sortOrder" = 15 WHERE slug = 'household';

  INSERT INTO categories (id, slug, name, "nameHi", icon, "sortOrder", restricted, active)
  VALUES
    ('category_pulses', 'pulses', 'Pulses & Dals', 'दालें', '🫘', 5, false, true),
    ('category_kitchen_essentials', 'kitchen-essentials', 'Daily Kitchen Essentials', 'रोज़ के किचन सामान', '🧂', 6, false, true)
  ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name, "nameHi" = EXCLUDED."nameHi", icon = EXCLUDED.icon,
    "sortOrder" = EXCLUDED."sortOrder", active = true;

  INSERT INTO shop_categories ("shopId", "categoryId")
  SELECT own_id, id FROM categories
  WHERE slug IN ('pulses', 'kitchen-essentials', 'grocery-staples', 'dairy-bread', 'oil-masala', 'snacks')
  ON CONFLICT DO NOTHING;

  UPDATE products SET "categoryId" = (SELECT id FROM categories WHERE slug = 'pulses'), "updatedAt" = CURRENT_TIMESTAMP
  WHERE "shopId" = own_id AND name IN (
    'Black Chana', 'Chana Dal', 'Chole', 'Green Moong Whole', 'Kabuli Chana',
    'Masoor Dal', 'Moong Dal', 'Moong Dal 1 kg', 'Rajma', 'Toor Dal', 'Urad Dal'
  );

  UPDATE products SET "categoryId" = (SELECT id FROM categories WHERE slug = 'dairy-bread'), "updatedAt" = CURRENT_TIMESTAMP
  WHERE "shopId" = own_id AND name IN (
    'Fortune Oil 1 L', 'Groundnut Oil', 'Mustard Oil', 'Refined Sunflower Oil', 'Sesame Oil', 'Soyabean Oil', 'Ghee'
  );

  UPDATE products SET "categoryId" = (SELECT id FROM categories WHERE slug = 'kitchen-essentials'), "updatedAt" = CURRENT_TIMESTAMP
  WHERE "shopId" = own_id AND name IN (
    'Sugar', 'Jaggery', 'Iodised Salt', 'Tata Salt', 'Rock Salt', 'Tomato Ketchup', 'Honey'
  );

  UPDATE products SET "imageUrl" = '/images/products/sabudana.webp', "updatedAt" = CURRENT_TIMESTAMP
  WHERE "shopId" = own_id AND name IN ('Sabudana', 'Lotus Sabudana');

  UPDATE products SET "imageUrl" = '/images/products/black-pepper.webp', "updatedAt" = CURRENT_TIMESTAMP
  WHERE "shopId" = own_id AND name = 'Black Pepper';

  UPDATE products SET "imageUrl" = '/images/products/haldiram-bhujia.webp', "updatedAt" = CURRENT_TIMESTAMP
  WHERE "shopId" = own_id AND name IN ('Haldiram''s Bhujia', 'Haldiram Bhujia 200 g', 'Haldiram''s Aloo Bhujia')
    AND ("imageUrl" IS NULL OR "imageUrl" = '');

  -- Loose items sold by weight. Brand stays empty so 250 g to 5 kg options remain.
  FOR item IN
    SELECT * FROM (VALUES
      ('Toor Dal', 'तुअर दाल', 'pulses', '/images/products/toor-dal.webp', 160, ARRAY['Toor Dal']::text[]),
      ('Moong Dal', 'मूंग दाल', 'pulses', '/images/products/moong-dal.webp', 110, ARRAY['Moong Dal', 'Moong Dal 1 kg']::text[]),
      ('Chana Dal', 'चना दाल', 'pulses', '/images/products/chana-dal.webp', 100, ARRAY['Chana Dal']::text[]),
      ('Urad Dal', 'उड़द दाल', 'pulses', '/images/products/urad-dal.webp', 100, ARRAY['Urad Dal']::text[]),
      ('Sugar', 'चीनी', 'kitchen-essentials', '/images/products/sugar.webp', 62, ARRAY['Sugar']::text[]),
      ('Jaggery', 'गुड़', 'kitchen-essentials', '/images/products/jaggery.webp', 50, ARRAY['Jaggery']::text[]),
      ('Cumin Seeds', 'जीरा', 'oil-masala', '/images/products/cumin.webp', 331, ARRAY['Cumin Seeds']::text[]),
      ('Black Pepper', 'काली मिर्च', 'oil-masala', '/images/products/black-pepper.webp', 900, ARRAY['Black Pepper']::text[]),
      ('Sabudana', 'साबूदाना', 'grocery-staples', '/images/products/sabudana.webp', 170, ARRAY['Sabudana']::text[]),
      ('Maida', 'मैदा', 'grocery-staples', '/images/products/maida.webp', 60, ARRAY['Maida']::text[]),
      ('Besan', 'बेसन', 'grocery-staples', '/images/products/besan.webp', 120, ARRAY['Besan']::text[]),
      ('Sooji (Rava)', 'सूजी', 'grocery-staples', '/images/products/sooji.webp', 60, ARRAY['Sooji (Rava)']::text[])
    ) AS t(name, name_hi, cat, image, price, aliases)
  LOOP
    SELECT id INTO cat_id FROM categories WHERE slug = item.cat;
    pid := NULL;
    SELECT pr.id INTO pid
    FROM products pr
    WHERE pr."shopId" = own_id AND lower(pr.name) IN (SELECT lower(a) FROM unnest(item.aliases) a)
    ORDER BY (pr.name = item.name) DESC, pr.active DESC, pr."createdAt", pr.id
    LIMIT 1;

    IF pid IS NULL THEN
      pid := 'groc_' || md5(own_id || ':' || item.name);
      INSERT INTO products (id, "shopId", "categoryId", name, "nameHi", brand, "imageUrl", tags, "isVeg", active, "adminDisabled", "taxRateBps", "updatedAt")
      VALUES (pid, own_id, cat_id, item.name, item.name_hi, NULL, item.image, ARRAY[lower(item.name)], true, true, false, 500, CURRENT_TIMESTAMP);
    ELSE
      UPDATE products SET
        name = item.name, "nameHi" = item.name_hi, "categoryId" = cat_id, brand = NULL,
        "imageUrl" = item.image, active = true, "adminDisabled" = false, "updatedAt" = CURRENT_TIMESTAMP
      WHERE id = pid;
    END IF;

    SELECT COALESCE(NULLIF(MAX(pv.stock) FILTER (WHERE pv.active), 0), 50) INTO stock_qty
    FROM product_variants pv WHERE pv."productId" = pid;

    vid := NULL;
    SELECT pv.id INTO vid FROM product_variants pv
    WHERE pv."productId" = pid AND pv.label = '1 kg'
    ORDER BY pv.active DESC, pv."createdAt", pv.id LIMIT 1;

    IF vid IS NULL THEN
      vid := 'groc_var_' || md5(pid || ':1 kg');
      INSERT INTO product_variants (id, "productId", label, unit, "pricePaise", stock, active, "sortOrder", "updatedAt")
      VALUES (vid, pid, '1 kg', 'kg', item.price * 100, stock_qty, true, 1000, CURRENT_TIMESTAMP);
    ELSE
      UPDATE product_variants SET
        unit = 'kg', "pricePaise" = item.price * 100, "mrpPaise" = NULL,
        stock = CASE WHEN stock > 0 THEN stock ELSE stock_qty END,
        active = true, "sortOrder" = 1000, "updatedAt" = CURRENT_TIMESTAMP
      WHERE id = vid;
    END IF;

    -- The note sells kali mirch open by the kilo, not as the old 100 g pack.
    IF item.name = 'Black Pepper' THEN
      UPDATE product_variants SET active = false, "updatedAt" = CURRENT_TIMESTAMP
      WHERE "productId" = pid AND id <> vid AND label = '100 g';
    END IF;

    PERFORM dt_ensure_standard_quantities(pid, vid, true);
  END LOOP;

  UPDATE products SET tags = ARRAY(SELECT DISTINCT unnest(tags || ARRAY['fortune', 'maida']))
  WHERE "shopId" = own_id AND name = 'Maida';
  UPDATE products SET tags = ARRAY(SELECT DISTINCT unnest(tags || ARRAY['fortune', 'besan']))
  WHERE "shopId" = own_id AND name = 'Besan';
  UPDATE products SET tags = ARRAY(SELECT DISTINCT unnest(tags || ARRAY['fortune', 'sooji', 'rava']))
  WHERE "shopId" = own_id AND name = 'Sooji (Rava)';

  -- Sealed packs: only the size written on the price list.
  FOR item IN
    SELECT * FROM (VALUES
      ('Haldiram''s Aloo Bhujia', 'हल्दीराम आलू भुजिया', 'snacks', 'Haldiram''s', '/images/products/haldiram-bhujia.webp', '200 g', 'g', 55, ARRAY['Haldiram''s Aloo Bhujia', 'Haldiram Bhujia 200 g', 'Haldiram''s Bhujia']::text[]),
      ('Haldiram''s Sev', 'हल्दीराम सेव', 'snacks', 'Haldiram''s', '/images/products/sev.webp', '200 g', 'g', 55, ARRAY['Haldiram''s Sev']::text[]),
      ('Haldiram''s Meetha', 'हल्दीराम मीठा', 'snacks', 'Haldiram''s', '/images/products/mixture.webp', '175 g', 'g', 50, ARRAY['Haldiram''s Meetha']::text[]),
      ('Parle-G', 'पारले-जी', 'snacks', 'Parle', '/images/products/parle-g.webp', '1 packet', 'pack', 10, ARRAY['Parle-G']::text[]),
      ('Good Day Butter Cookies', 'गुड डे बिस्कुट', 'snacks', 'Britannia', '/images/products/good-day.webp', '200 g', 'g', 40, ARRAY['Good Day Butter Cookies']::text[]),
      ('Tata Salt', 'टाटा नमक', 'kitchen-essentials', 'Tata', '/images/products/tata-salt.webp', '1 kg', 'kg', 30, ARRAY['Tata Salt', 'Iodised Salt']::text[]),
      ('Sugar Packet', 'चीनी पैकेट', 'kitchen-essentials', NULL, '/images/products/sugar.webp', '1 kg packet', 'pack', 65, ARRAY['Sugar Packet']::text[]),
      ('Red Label Tea', 'रेड लेबल चाय', 'kitchen-essentials', 'Brooke Bond', '/images/products/black-tea.webp', '250 g', 'g', 120, ARRAY['Red Label Tea']::text[]),
      ('Taso Tea', 'टैसो चाय', 'kitchen-essentials', NULL, '/images/products/black-tea.webp', '250 g', 'g', 65, ARRAY['Taso Tea']::text[]),
      ('Tomato Ketchup', 'टमाटर केचप', 'kitchen-essentials', 'Kissan', '/images/products/tomato-ketchup.webp', '400 g', 'g', 50, ARRAY['Tomato Ketchup', 'Kissan Tomato Ketchup']::text[]),
      ('Surf Excel', 'सर्फ एक्सेल', 'kitchen-essentials', 'Surf Excel', '/images/products/surf-excel.webp', '500 g', 'g', 75, ARRAY['Surf Excel']::text[]),
      ('Poha', 'पोहा', 'grocery-staples', 'Neelam', '/images/products/poha.webp', '1 kg', 'kg', 55, ARRAY['Poha', 'Neelam Poha']::text[]),
      ('Patanjali Dhaniya', 'पतंजलि धनिया', 'oil-masala', 'Patanjali', '/images/products/coriander-powder.webp', '500 g', 'g', 35, ARRAY['Patanjali Dhaniya']::text[]),
      ('Lotus Sabudana', 'लोटस साबूदाना', 'grocery-staples', 'Lotus', '/images/products/sabudana.webp', '500 g', 'g', 50, ARRAY['Lotus Sabudana']::text[]),
      ('Soyabean Oil', 'सोयाबीन तेल', 'dairy-bread', 'Fortune', '/images/products/soyabean-oil.webp', '1 L', 'L', 155, ARRAY['Soyabean Oil', 'Fortune Soyabean Oil']::text[]),
      ('Mustard Oil', 'सरसों तेल', 'dairy-bread', 'Fortune', '/images/products/fortune-mustard-oil.webp', '1 L', 'L', 225, ARRAY['Mustard Oil', 'Fortune Mustard Oil']::text[]),
      ('Turmeric Powder', 'हल्दी पाउडर', 'oil-masala', 'Goldie', '/images/products/turmeric-powder.webp', '200 g', 'g', 75, ARRAY['Turmeric Powder', 'Goldie Turmeric Powder']::text[]),
      ('Coriander Powder', 'धनिया पाउडर', 'oil-masala', 'Goldie', '/images/products/coriander-powder.webp', '200 g', 'g', 65, ARRAY['Coriander Powder', 'Goldie Coriander Powder']::text[]),
      ('Red Chilli Powder', 'लाल मिर्च पाउडर', 'oil-masala', 'Goldie', '/images/products/red-chilli.webp', '200 g', 'g', 90, ARRAY['Red Chilli Powder', 'Goldie Red Chilli Powder']::text[]),
      ('Meat Masala', 'मीट मसाला', 'oil-masala', 'Everest', '/images/products/meat-masala.webp', '50 g', 'g', 49, ARRAY['Meat Masala', 'Everest Meat Masala']::text[]),
      ('Garam Masala', 'गरम मसाला', 'oil-masala', 'Everest', '/images/products/garam-masala.webp', '50 g', 'g', 50, ARRAY['Garam Masala', 'Everest Garam Masala']::text[]),
      ('Paneer Masala', 'पनीर मसाला', 'oil-masala', 'Everest', '/images/products/garam-masala.webp', '50 g', 'g', 50, ARRAY['Paneer Masala', 'Everest Paneer Masala']::text[])
    ) AS t(name, name_hi, cat, brand, image, label, unit, price, aliases)
  LOOP
    SELECT id INTO cat_id FROM categories WHERE slug = item.cat;
    IF cat_id IS NULL THEN
      RAISE EXCEPTION 'Missing category %', item.cat;
    END IF;

    pid := NULL;
    SELECT pr.id INTO pid
    FROM products pr
    WHERE pr."shopId" = own_id AND lower(pr.name) IN (SELECT lower(a) FROM unnest(item.aliases) a)
    ORDER BY (pr.name = item.name) DESC, pr.active DESC, pr."createdAt", pr.id
    LIMIT 1;

    IF pid IS NULL THEN
      pid := 'groc_' || md5(own_id || ':' || item.name);
      INSERT INTO products (id, "shopId", "categoryId", name, "nameHi", brand, "imageUrl", tags, "isVeg", active, "adminDisabled", "taxRateBps", "updatedAt")
      VALUES (pid, own_id, cat_id, item.name, item.name_hi, item.brand, item.image, ARRAY[lower(item.name)], true, true, false, 500, CURRENT_TIMESTAMP);
    ELSE
      UPDATE products SET
        name = item.name, "nameHi" = item.name_hi, "categoryId" = cat_id, brand = item.brand,
        "imageUrl" = item.image, active = true, "adminDisabled" = false, "updatedAt" = CURRENT_TIMESTAMP
      WHERE id = pid;
    END IF;

    SELECT COALESCE(NULLIF(MAX(pv.stock) FILTER (WHERE pv.active), 0), 50) INTO stock_qty
    FROM product_variants pv WHERE pv."productId" = pid;

    UPDATE product_variants SET active = false, "updatedAt" = CURRENT_TIMESTAMP WHERE "productId" = pid;

    vid := NULL;
    SELECT pv.id INTO vid FROM product_variants pv
    WHERE pv."productId" = pid AND pv.label = item.label
    ORDER BY pv."createdAt", pv.id LIMIT 1;

    IF vid IS NULL THEN
      vid := 'groc_var_' || md5(pid || ':' || item.label);
      INSERT INTO product_variants (id, "productId", label, unit, "pricePaise", stock, active, "sortOrder", "updatedAt")
      VALUES (vid, pid, item.label, item.unit, item.price * 100, stock_qty, true, 0, CURRENT_TIMESTAMP);
    ELSE
      UPDATE product_variants SET
        unit = item.unit, "pricePaise" = item.price * 100, "mrpPaise" = NULL,
        stock = CASE WHEN stock > 0 THEN stock ELSE stock_qty END,
        active = true, "sortOrder" = 0, "updatedAt" = CURRENT_TIMESTAMP
      WHERE id = vid;
    END IF;
  END LOOP;

  UPDATE products SET tags = ARRAY(SELECT DISTINCT unnest(tags || ARRAY['neelam', 'poha']))
  WHERE "shopId" = own_id AND name = 'Poha';
  UPDATE products SET tags = ARRAY(SELECT DISTINCT unnest(tags || ARRAY['parle', 'parle-g', 'biscuit']))
  WHERE "shopId" = own_id AND name = 'Parle-G';
  UPDATE products SET tags = ARRAY(SELECT DISTINCT unnest(tags || ARRAY['tea', 'chai', 'red label']))
  WHERE "shopId" = own_id AND name = 'Red Label Tea';
  UPDATE products SET tags = ARRAY(SELECT DISTINCT unnest(tags || ARRAY['tea', 'chai']))
  WHERE "shopId" = own_id AND name = 'Taso Tea';

  -- The 200 g bhujia cards are the same pack. Keep the renamed listing only.
  UPDATE products SET active = false, "adminDisabled" = true, "updatedAt" = CURRENT_TIMESTAMP
  WHERE "shopId" = own_id
    AND name IN ('Haldiram''s Bhujia', 'Haldiram Bhujia 200 g')
    AND id <> (
      SELECT id FROM products
      WHERE "shopId" = own_id AND name = 'Haldiram''s Aloo Bhujia' AND active
      ORDER BY "createdAt", id LIMIT 1
    );
END $$;

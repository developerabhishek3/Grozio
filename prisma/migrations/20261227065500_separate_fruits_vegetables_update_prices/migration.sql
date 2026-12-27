-- Separate fresh produce into Vegetables and Fruits and apply the current price list.
DO $$
DECLARE
  old_id TEXT;
  veg_id TEXT;
  fruit_id TEXT;
  own_id TEXT;
  target_cat TEXT;
  pid TEXT;
  vid TEXT;
  item RECORD;
  p RECORD;
BEGIN
  SELECT id INTO old_id FROM categories WHERE slug = 'fruits-vegetables';

  INSERT INTO categories (id, slug, name, "nameHi", icon, "sortOrder", restricted, active)
  VALUES
    ('category_vegetables', 'vegetables', 'Vegetables', 'सब्ज़ियाँ', '🥦', 10, false, true),
    ('category_fruits', 'fruits', 'Fruits', 'फल', '🍎', 11, false, true)
  ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name, "nameHi" = EXCLUDED."nameHi", icon = EXCLUDED.icon,
    "sortOrder" = EXCLUDED."sortOrder", active = true;

  SELECT id INTO veg_id FROM categories WHERE slug = 'vegetables';
  SELECT id INTO fruit_id FROM categories WHERE slug = 'fruits';
  SELECT id INTO own_id FROM shops WHERE slug = 'dwaartak-fresh' FOR UPDATE;

  UPDATE products SET
    "categoryId" = CASE
      WHEN lower(trim(name)) = ANY(ARRAY['banana','apple','orange','papaya','pomegranate','guava','coconut','chickoo','chikoo','sapota','grapes','kiwi','mosambi','muskmelon','pineapple','watermelon','mango','strawberry','strawberries','pear','peach','plum','lychee','litchi','custard apple','dragon fruit','avocado','jackfruit','dates','fresh dates','sweet lime','banana (kela)','apple (seb)','orange (santra)','papaya (papita)','pomegranate (anar)','guava (amrood)']::text[]) THEN fruit_id
      ELSE veg_id END,
    "updatedAt" = CURRENT_TIMESTAMP
  WHERE "categoryId" = old_id;

  INSERT INTO shop_categories ("shopId", "categoryId")
  SELECT DISTINCT sc."shopId", c.id
  FROM shop_categories sc
  CROSS JOIN categories c
  WHERE sc."categoryId" = old_id AND c.id IN (veg_id, fruit_id)
  ON CONFLICT DO NOTHING;

  IF own_id IS NOT NULL THEN
    FOR item IN
      SELECT * FROM (VALUES
        ('Potato','आलू','vegetables',3000,'1 kg','kg','/images/products/potato.webp','aalu',80,ARRAY['potato','potato (aalu)','aalu','alu']::text[]),
        ('Onion','प्याज़','vegetables',6000,'1 kg','kg','/images/products/onion.webp','pyaz',80,ARRAY['onion','onion (pyaz)']::text[]),
        ('Tomato','टमाटर','vegetables',4000,'1 kg','kg','/images/products/tomato.webp','tamatar',60,ARRAY['tomato','tomato (tamatar)']::text[]),
        ('Cauliflower','फूलगोभी','vegetables',5000,'1 kg','kg','/images/products/cauliflower.webp','phool gobhi',30,ARRAY['cauliflower','cauliflower (phool gobhi)']::text[]),
        ('Cabbage','पत्ता गोभी','vegetables',5000,'1 kg','kg','/images/products/cabbage.webp','patta gobhi',30,ARRAY['cabbage','cabbage (patta gobhi)']::text[]),
        ('Brinjal','बैंगन','vegetables',6000,'1 kg','kg','/images/products/brinjal.webp','baigan',40,ARRAY['brinjal','brinjal (baigan)','eggplant']::text[]),
        ('Okra (Bhindi)','भिंडी','vegetables',10000,'1 kg','kg','/images/products/bhindi.webp','lady finger',40,ARRAY['okra (bhindi)','lady finger','lady finger (bhindi)','okra','bhindi']::text[]),
        ('Bottle Gourd','लौकी','vegetables',6000,'1 kg','kg','/images/products/lauki.webp','lauki',30,ARRAY['bottle gourd','bottle gourd (lauki)']::text[]),
        ('Bitter Gourd','करेला','vegetables',10000,'1 kg','kg','/images/products/karela.webp','karela',30,ARRAY['bitter gourd','bitter gourd (karela)']::text[]),
        ('Radish','मूली','vegetables',2000,'5 pieces','pcs','/images/products/mooli.webp','mooli',30,ARRAY['radish','radish (mooli)']::text[]),
        ('Carrot','गाजर','vegetables',6000,'1 kg','kg','/images/products/carrot.webp','gajar',40,ARRAY['carrot','carrot (gajar)']::text[]),
        ('Coriander Leaves','धनिया पत्ता','vegetables',6000,'1 kg','kg','/images/products/coriander-leaves.webp','dhaniya',40,ARRAY['coriander leaves','coriander','coriander (dhaniya)']::text[]),
        ('Green Chilli','हरी मिर्च','vegetables',10000,'1 kg','kg','/images/products/green-chilli.webp','hari mirch',40,ARRAY['green chilli','green chilli (hari mirch)','green chili']::text[]),
        ('Spinach','पालक','vegetables',4000,'1 kg','kg','/images/products/palak.webp','palak',40,ARRAY['spinach','spinach (palak)']::text[]),
        ('Green Peas','मटर','vegetables',4000,'1 kg','kg','/images/products/matar.webp','matar',30,ARRAY['green peas','green peas (matar)']::text[]),
        ('Capsicum','शिमला मिर्च','vegetables',6000,'1 kg','kg','/images/products/capsicum.webp','shimla mirch',35,ARRAY['capsicum','capsicum (shimla mirch)']::text[]),
        ('Beetroot','चुकंदर','vegetables',7000,'1 kg','kg','/images/products/beetroot.webp','chukandar',25,ARRAY['beetroot','beetroot (chukandar)']::text[]),
        ('Cucumber','खीरा','vegetables',5000,'1 kg','kg','/images/products/cucumber.webp','khira',30,ARRAY['cucumber','cucumber (khira)']::text[]),
        ('Banana','केला','fruits',5000,'1 kg','kg','/images/products/banana.webp','kela',30,ARRAY['banana','banana (kela)']::text[]),
        ('Apple','सेब','fruits',14000,'1 kg','kg','/images/products/apple.webp','seb',20,ARRAY['apple','apple (seb)']::text[]),
        ('Orange','संतरा','fruits',8000,'1 kg','kg','/images/products/orange.webp','santra',25,ARRAY['orange','orange (santra)']::text[]),
        ('Papaya','पपीता','fruits',6000,'1 kg','kg','/images/products/papaya.webp','papita',20,ARRAY['papaya','papaya (papita)']::text[]),
        ('Pomegranate','अनार','fruits',13000,'1 kg','kg','/images/products/anaar.webp','anar',20,ARRAY['pomegranate','pomegranate (anar)']::text[]),
        ('Guava','अमरूद','fruits',5000,'1 kg','kg','/images/products/guava.webp','amrood',25,ARRAY['guava','guava (amrood)']::text[])
      ) AS t(name, name_hi, cat, price, label, unit, image, alias, stock, aliases)
    LOOP
      target_cat := CASE WHEN item.cat = 'fruits' THEN fruit_id ELSE veg_id END;
      pid := NULL;

      SELECT pr.id INTO pid FROM products pr
      WHERE pr."shopId" = own_id
        AND lower(trim(pr.name)) = ANY(item.aliases)
        AND pr."categoryId" IN (veg_id, fruit_id)
      ORDER BY (pr.active AND NOT pr."adminDisabled") DESC, pr.active DESC, pr."createdAt", pr.id
      LIMIT 1;

      IF pid IS NULL THEN
        pid := 'produce_' || md5(own_id || ':' || item.name);
        INSERT INTO products (id, "shopId", "categoryId", name, "nameHi", description, "descriptionHi",
          "imageUrl", tags, "isVeg", active, "adminDisabled", "updatedAt")
        VALUES (pid, own_id, target_cat, item.name, item.name_hi,
          'DwaarTak own stock — platform-managed catalogue.',
          'द्वार तक का अपना स्टॉक — प्लेटफ़ॉर्म द्वारा प्रबंधित।',
          item.image, ARRAY[item.alias], true, true, false, CURRENT_TIMESTAMP);
      ELSE
        UPDATE products SET
          "categoryId" = target_cat,
          active = true,
          "adminDisabled" = false,
          "imageUrl" = COALESCE(NULLIF("imageUrl", ''), item.image),
          tags = CASE WHEN item.alias = ANY(COALESCE(tags, ARRAY[]::text[]))
                 THEN tags ELSE array_append(COALESCE(tags, ARRAY[]::text[]), item.alias) END,
          "updatedAt" = CURRENT_TIMESTAMP
        WHERE id = pid;
      END IF;

      vid := NULL;
      SELECT v.id INTO vid FROM product_variants v
      WHERE v."productId" = pid
      ORDER BY v.active DESC, (lower(v.label) = lower(item.label)) DESC, v."sortOrder", v."createdAt", v.id
      LIMIT 1;

      IF vid IS NULL THEN
        vid := 'produce_variant_' || md5(pid);
        INSERT INTO product_variants (id, "productId", label, unit, "pricePaise", "mrpPaise", stock, active, "sortOrder", "updatedAt")
        VALUES (vid, pid, item.label, item.unit, item.price, NULL, item.stock, true, 0, CURRENT_TIMESTAMP);
      ELSE
        UPDATE product_variants SET
          label = item.label, unit = item.unit, "pricePaise" = item.price,
          "mrpPaise" = NULL, active = true, "sortOrder" = 0, "updatedAt" = CURRENT_TIMESTAMP
        WHERE id = vid;
      END IF;

      UPDATE product_variants SET active = false, "updatedAt" = CURRENT_TIMESTAMP
      WHERE "productId" = pid AND id <> vid;
    END LOOP;

    INSERT INTO shop_categories ("shopId", "categoryId")
    VALUES (own_id, veg_id), (own_id, fruit_id)
    ON CONFLICT DO NOTHING;
  END IF;

  IF old_id IS NOT NULL THEN
    DELETE FROM shop_categories WHERE "categoryId" = old_id;
    UPDATE categories SET active = false WHERE id = old_id;
  END IF;

  UPDATE banners SET link = '/categories'
  WHERE link IN ('/categories/fruits-vegetables', '/categories/fruits-vegetables/');
END $$;

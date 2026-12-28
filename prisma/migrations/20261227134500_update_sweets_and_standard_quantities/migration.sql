-- Update sweets prices and provide standard quantities for measured products.
CREATE OR REPLACE FUNCTION dt_measure_amount(measure_label text) RETURNS numeric
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN lower(m[2]) IN ('kg','l','lt','ltr','litre','liter') THEN m[1]::numeric * 1000
    ELSE m[1]::numeric
  END
  FROM (SELECT regexp_match(trim(measure_label), '^([0-9]+(?:\.[0-9]+)?)\s*(kg|g|gm|gms|gram|grams|ml|l|lt|ltr|litre|liter)$', 'i') AS m) parsed
  WHERE m IS NOT NULL
$$;

CREATE OR REPLACE FUNCTION dt_measure_kind(measure_label text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN lower(m[2]) IN ('ml','l','lt','ltr','litre','liter') THEN 'volume'
    ELSE 'weight'
  END
  FROM (SELECT regexp_match(trim(measure_label), '^([0-9]+(?:\.[0-9]+)?)\s*(kg|g|gm|gms|gram|grams|ml|l|lt|ltr|litre|liter)$', 'i') AS m) parsed
  WHERE m IS NOT NULL
$$;

-- Adds missing standard sizes. Existing prices and additional pack sizes are retained.
CREATE OR REPLACE FUNCTION dt_ensure_standard_quantities(target_product text, base_variant text DEFAULT NULL, sync_prices boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  base_row product_variants%ROWTYPE;
  target_row product_variants%ROWTYPE;
  size_amount integer;
  size_label text;
  size_unit text;
  measure_kind text;
  category_slug text;
  new_price integer;
  new_mrp integer;
  new_stock integer;
  target_id text;
BEGIN
  SELECT c.slug INTO category_slug FROM products pr JOIN categories c ON c.id=pr."categoryId" WHERE pr.id=target_product;

  IF base_variant IS NOT NULL THEN
    SELECT pv.* INTO base_row FROM product_variants pv
    WHERE pv.id=base_variant AND pv."productId"=target_product AND pv.active
      AND dt_measure_amount(pv.label)>0;
  END IF;

  IF base_row.id IS NULL THEN
    SELECT pv.* INTO base_row FROM product_variants pv
    WHERE pv."productId"=target_product AND pv.active AND dt_measure_amount(pv.label)>0
    ORDER BY (dt_measure_amount(pv.label)=1000) DESC, pv."sortOrder", pv."createdAt", pv.id
    LIMIT 1;
  END IF;

  IF base_row.id IS NULL THEN RETURN; END IF;
  measure_kind := dt_measure_kind(base_row.label);
  -- Restaurant drinks sold by the bottle remain fixed servings.
  IF measure_kind='volume' AND category_slug='restaurant' THEN RETURN; END IF;

  SELECT COALESCE(NULLIF(base_row.stock,0), MAX(pv.stock), 0) INTO new_stock
  FROM product_variants pv
  WHERE pv."productId"=target_product AND pv.active AND dt_measure_kind(pv.label)=measure_kind;

  FOREACH size_amount IN ARRAY ARRAY[250,500,750,1000,2000,3000,4000,5000] LOOP
    IF measure_kind='volume' THEN
      size_unit := CASE WHEN size_amount<1000 THEN 'ml' ELSE 'L' END;
    ELSE
      size_unit := CASE WHEN size_amount<1000 THEN 'g' ELSE 'kg' END;
    END IF;
    size_label := CASE WHEN size_amount<1000 THEN size_amount::text ELSE (size_amount/1000)::text END || ' ' || size_unit;
    new_price := GREATEST(1, round(base_row."pricePaise"::numeric * size_amount / dt_measure_amount(base_row.label)))::integer;
    new_mrp := CASE WHEN base_row."mrpPaise" IS NULL THEN NULL
      ELSE GREATEST(new_price, round(base_row."mrpPaise"::numeric * size_amount / dt_measure_amount(base_row.label))::integer) END;

    target_row := NULL;
    SELECT pv.* INTO target_row FROM product_variants pv
    WHERE pv."productId"=target_product
      AND dt_measure_kind(pv.label)=measure_kind
      AND dt_measure_amount(pv.label)=size_amount
    ORDER BY pv.active DESC, pv."createdAt", pv.id
    LIMIT 1;

    IF target_row.id IS NULL THEN
      target_id := 'qty_' || md5(target_product || ':' || size_label);
      INSERT INTO product_variants (id,"productId",label,unit,"pricePaise","mrpPaise",stock,"lowStockThreshold",active,"sortOrder","updatedAt")
      VALUES (target_id,target_product,size_label,size_unit,new_price,new_mrp,new_stock,base_row."lowStockThreshold",true,size_amount,CURRENT_TIMESTAMP);
    ELSIF NOT target_row.active OR (sync_prices AND target_row.id<>base_row.id) THEN
      UPDATE product_variants SET
        label=size_label, unit=size_unit, "pricePaise"=new_price, "mrpPaise"=new_mrp,
        stock=CASE WHEN NOT active THEN new_stock ELSE stock END,
        active=true, "updatedAt"=CURRENT_TIMESTAMP
      WHERE id=target_row.id;
    END IF;
  END LOOP;

  IF sync_prices THEN
    UPDATE product_variants pv SET
      "pricePaise"=GREATEST(1,round(base_row."pricePaise"::numeric*dt_measure_amount(pv.label)/dt_measure_amount(base_row.label)))::integer,
      "mrpPaise"=CASE WHEN base_row."mrpPaise" IS NULL THEN NULL ELSE
        GREATEST(
          GREATEST(1,round(base_row."pricePaise"::numeric*dt_measure_amount(pv.label)/dt_measure_amount(base_row.label)))::integer,
          round(base_row."mrpPaise"::numeric*dt_measure_amount(pv.label)/dt_measure_amount(base_row.label))::integer
        ) END,
      "updatedAt"=CURRENT_TIMESTAMP
    WHERE pv."productId"=target_product AND pv.active AND pv.id<>base_row.id
      AND dt_measure_kind(pv.label)=measure_kind AND dt_measure_amount(pv.label)>0;
  END IF;

  UPDATE product_variants pv SET "sortOrder"=dt_measure_amount(pv.label)::integer
  WHERE pv."productId"=target_product AND pv.active AND dt_measure_amount(pv.label)>0
    AND dt_measure_amount(pv.label)<100000000;
END $$;

DO $$
DECLARE
  shop_row record;
  item record;
  prod_row record;
  sweets_id text;
  pid text;
  vid text;
  aliases text[];
  section_tag text;
  variant_stock integer;
BEGIN
  SELECT id INTO sweets_id FROM categories WHERE slug='sweets';
  IF sweets_id IS NULL THEN
    -- A fresh database is populated later by seed scripts.
    RETURN;
  END IF;
  UPDATE categories SET active=true WHERE id=sweets_id;

  FOR shop_row IN SELECT id,slug FROM shops WHERE slug IN ('bikaner-misthan-bhandar','mohit-sweets') LOOP
    FOR item IN SELECT * FROM (VALUES
(0,'Kalakand Malai Barfi','कलाकंद मलाई बर्फी',400,'barfi','/images/products/bikaner/malaikalakand.webp',ARRAY['Kalakand Malai Barfi','Kalakand Malai Barfi (Bikaner)','Malai Kalakand (Bikaner)']::text[],ARRAY['Kalakand Malai Barfi']::text[]),
(1,'Milk Cake','मिल्क केक',400,'barfi','/images/products/bikaner/milkcake.webp',ARRAY['Milk Cake','Milk Cake (Bikaner)']::text[],ARRAY['Milk Cake']::text[]),
(2,'Doda Barfi','डोडा बर्फी',400,'barfi','/images/products/bikaner/doda.webp',ARRAY['Doda Barfi','Doda Barfi (Bikaner)']::text[],ARRAY['Doda Barfi']::text[]),
(3,'Chironji Barfi','चिरौंजी बर्फी',400,'barfi','/images/products/bikaner/chironji.webp',ARRAY['Chironji Barfi','Chironji Barfi (Bikaner)']::text[],ARRAY['Chironji Barfi']::text[]),
(4,'Kaju Katli','काजू कतली',900,'barfi','/images/products/kaju-katli.webp',ARRAY['Kaju Katli','Kaju Katli (Bikaner)']::text[],ARRAY['Kaju Katli','Kaju Katalas']::text[]),
(5,'Badam Pista Barfi','बादाम पिस्ता बर्फी',380,'barfi','/images/products/bikaner/badam.webp',ARRAY['Badam Pista Barfi','Badam Pista Barfi (Bikaner)']::text[],ARRAY['Badam Pista Barfi']::text[]),
(6,'Malai Katli','मलाई कतली',400,'barfi','/images/products/bikaner/malai.webp',ARRAY['Malai Katli','Malai Katli (Bikaner)']::text[],ARRAY['Malai Katli']::text[]),
(7,'Badam Barfi','बादाम बर्फी',400,'barfi','/images/products/mohit/badam.webp',ARRAY['Badam Barfi','Badam Barfi (Bikaner)']::text[],ARRAY['Badam Barfi']::text[]),
(8,'Pepsi Peda','पेप्सी पेड़ा',380,'peda','/images/products/bikaner/meva.webp',ARRAY['Pepsi Peda','Pepsi Peda (Bikaner)']::text[],ARRAY['Pepsi Peda']::text[]),
(9,'Garimalai Laddu','गोरी मलाई लड्डू',400,'ladoo','/images/products/bikaner/gori.webp',ARRAY['Garimalai Laddu','Garimalai Laddu (Bikaner)','Gori Malai Ladoo (Bikaner)']::text[],ARRAY['Garimalai Laddu']::text[]),
(10,'Chocolate Barfi','चॉकलेट बर्फी',380,'barfi',NULL,ARRAY['Chocolate Barfi','Chocolate Barfi (Bikaner)']::text[],ARRAY['Chocolate Barfi']::text[]),
(11,'Malai Peda','मलाई पेड़ा',320,'peda','/images/products/bikaner/malaipeda.webp',ARRAY['Malai Peda','Malai Peda (Bikaner)']::text[],ARRAY['Malai Peda']::text[]),
(12,'Kesar Peda','केसर पेड़ा',320,'peda','/images/products/bikaner/kesar.webp',ARRAY['Kesar Peda','Kesar Peda (Bikaner)']::text[],ARRAY['Kesar Peda']::text[]),
(13,'Fruit Roll','फ्रूट रोल',360,'barfi',NULL,ARRAY['Fruit Roll','Fruit Roll (Bikaner)']::text[],ARRAY['Fruit Roll']::text[]),
(14,'Elaichi Patisa','इलायची पतीसा',400,'gazak','/images/products/soan-papdi.webp',ARRAY['Elaichi Patisa','Elaichi Patisa (Bikaner)']::text[],ARRAY['Elaichi Patisa']::text[]),
(15,'Orange Patisa','ऑरेंज पतीसा',400,'gazak','/images/products/soan-papdi.webp',ARRAY['Orange Patisa','Orange Patisa (Bikaner)']::text[],ARRAY['Orange Patisa']::text[]),
(16,'Desi Peda','देशी पेड़ा',340,'peda','/images/products/bikaner/desipeda.webp',ARRAY['Desi Peda','Desi Peda (Bikaner)']::text[],ARRAY['Desi Peda']::text[]),
(17,'Besan Laddu (Desi Ghee)','बेसन लड्डू (देसी घी)',420,'ladoo','/images/products/besan-ladoo.webp',ARRAY['Besan Laddu (Desi Ghee)','Besan Laddu (Desi Ghee) (Bikaner)']::text[],ARRAY['Besan Laddu (Desi Ghee)']::text[]),
(18,'Besan Sada Laddu','बेसन सादा लड्डू',200,'ladoo','/images/products/besan-ladoo.webp',ARRAY['Besan Sada Laddu','Besan Sada Laddu (Bikaner)']::text[],ARRAY['Besan Sada Laddu']::text[]),
(19,'Motichoor Laddu','मोतीचूर लड्डू',200,'ladoo','/images/products/motichoor-ladoo.webp',ARRAY['Motichoor Laddu','Motichoor Laddu (Bikaner)','Motichoor Ladoo (Bikaner)']::text[],ARRAY['Motichoor Laddu']::text[]),
(20,'Pind Khajoor Dry Fruit Laddu','पिंड खजूर ड्राई फ्रूट लड्डू',380,'ladoo',NULL,ARRAY['Pind Khajoor Dry Fruit Laddu','Pind Khajoor Dry Fruit Laddu (Bikaner)']::text[],ARRAY['Pind Khajoor Dry Fruit Laddu']::text[]),
(21,'Gond Dry Fruit Laddu','गोंद ड्राई फ्रूट लड्डू',500,'ladoo',NULL,ARRAY['Gond Dry Fruit Laddu','Gond Dry Fruit Laddu (Bikaner)']::text[],ARRAY['Gond Dry Fruit Laddu']::text[]),
(22,'Rabri','रबड़ी',25,'syrup','/images/products/bikaner/rabri.webp',ARRAY['Rabri','Rabri (Bikaner)','Malai Rabri (Bikaner)']::text[],ARRAY['Rabri']::text[]),
(23,'Malai Chaap','मलाई चाप',340,'chaap','/images/products/restaurants/malai-chaap.webp',ARRAY['Malai Chaap','Malai Chaap (Bikaner)']::text[],ARRAY['Malai Chaap']::text[]),
(24,'Dry Rasgulla (Chhena)','ड्राई रसगुल्ला (छैना)',260,'syrup','/images/products/bikaner/rasgulla2.webp',ARRAY['Dry Rasgulla (Chhena)','Dry Rasgulla (Chhena) (Bikaner)','Chhenna Rasgulla (Bikaner)']::text[],ARRAY['Dry Rasgulla (Chhena)','Dry Chhena']::text[]),
(25,'Rasgulla (Chhena)','रसगुल्ला (छैना)',240,'syrup','/images/products/bikaner/rasgulla.webp',ARRAY['Rasgulla (Chhena)','Rasgulla (Chhena) (Bikaner)','Chhena Rasgulla (Bikaner)']::text[],ARRAY['Rasgulla (Chhena)']::text[]),
(26,'Gulab Jamun','गुलाब जामुन',260,'syrup','/images/products/gulab-jamun.webp',ARRAY['Gulab Jamun','Gulab Jamun (Bikaner)']::text[],ARRAY['Gulab Jamun']::text[]),
(27,'Gajar Halwa','गाजर हलवा',360,'syrup','/images/products/restaurants/halwa.webp',ARRAY['Gajar Halwa','Gajar Halwa (Bikaner)']::text[],ARRAY['Gajar Halwa']::text[]),
(28,'Moong Dal Halwa','मूंग दाल हलवा',400,'syrup','/images/products/restaurants/halwa.webp',ARRAY['Moong Dal Halwa','Moong Dal Halwa (Bikaner)']::text[],ARRAY['Moong Dal Halwa']::text[]),
(29,'Rasmalai','रसमलाई',400,'syrup','/images/products/bikaner/rasmalai.webp',ARRAY['Rasmalai','Rasmalai (Bikaner)']::text[],ARRAY['Rasmalai']::text[])
    ) AS t(idx,name,name_hi,price,section,image,bikaner_aliases,mohit_aliases)
    LOOP
      aliases := CASE WHEN shop_row.slug='bikaner-misthan-bhandar' THEN item.bikaner_aliases ELSE item.mohit_aliases END;
      pid := NULL;
      SELECT pr.id INTO pid FROM products pr
      WHERE pr."shopId"=shop_row.id AND pr.name=ANY(aliases)
      ORDER BY (pr.name=item.name) DESC, pr.active DESC, pr."createdAt", pr.id
      LIMIT 1;

      section_tag := CASE
        WHEN shop_row.slug='mohit-sweets' AND item.section IN ('peda') THEN 'barfi'
        WHEN shop_row.slug='mohit-sweets' AND item.section IN ('gazak','syrup') THEN 'other'
        ELSE item.section END;

      IF pid IS NULL THEN
        pid := 'sweet_' || md5(shop_row.id || ':' || item.name);
        INSERT INTO products (id,"shopId","categoryId",name,"nameHi","imageUrl",tags,"taxRateBps","isVeg",active,"adminDisabled","createdAt","updatedAt")
        VALUES (pid,shop_row.id,sweets_id,item.name,item.name_hi,item.image,
          ARRAY['menu:'||section_tag,'sweets-list:'||lpad(item.idx::text,2,'0'),'mithai'],
          500,true,true,false,CURRENT_TIMESTAMP + item.idx * interval '1 millisecond',CURRENT_TIMESTAMP);
      ELSE
        UPDATE products SET
          name=item.name,"nameHi"=item.name_hi,"categoryId"=sweets_id,
          "imageUrl"=COALESCE(NULLIF("imageUrl",''),item.image),
          description=CASE WHEN description LIKE 'Illustrative Bikaner%' THEN NULL ELSE description END,
          "descriptionHi"=CASE WHEN description LIKE 'Illustrative Bikaner%' THEN NULL ELSE "descriptionHi" END,
          tags=ARRAY(SELECT t FROM unnest(tags) t WHERE t NOT LIKE 'menu:%' AND t NOT LIKE 'sweets-list:%')
               || ARRAY['menu:'||section_tag,'sweets-list:'||lpad(item.idx::text,2,'0'),'mithai'],
          active=true,"adminDisabled"=false,"updatedAt"=CURRENT_TIMESTAMP
        WHERE id=pid;
      END IF;

      SELECT COALESCE(NULLIF(MAX(pv.stock) FILTER (WHERE pv.active),0),50) INTO variant_stock
      FROM product_variants pv WHERE pv."productId"=pid;

      vid := NULL;
      IF item.name='Rabri' THEN
        SELECT pv.id INTO vid FROM product_variants pv WHERE pv."productId"=pid
        ORDER BY (pv.label IN ('1 packet','1 pc')) DESC,pv.active DESC,pv."createdAt",pv.id LIMIT 1;
      ELSE
        SELECT pv.id INTO vid FROM product_variants pv WHERE pv."productId"=pid
          AND dt_measure_kind(pv.label)='weight' AND dt_measure_amount(pv.label)=1000
        ORDER BY pv.active DESC,pv."createdAt",pv.id LIMIT 1;
      END IF;

      IF vid IS NULL THEN
        vid := 'sweet_variant_' || md5(pid);
        INSERT INTO product_variants(id,"productId",label,unit,"pricePaise",stock,active,"sortOrder","updatedAt")
        VALUES(vid,pid,
          CASE WHEN item.name='Rabri' THEN '1 packet' ELSE '1 kg' END,
          CASE WHEN item.name='Rabri' THEN 'pack' ELSE 'kg' END,
          CASE WHEN item.name='Rabri' THEN item.price*100 ELSE (item.price+10)*100 END,
          variant_stock,true,1000,CURRENT_TIMESTAMP);
      ELSE
        UPDATE product_variants SET
          label=CASE WHEN item.name='Rabri' THEN '1 packet' ELSE '1 kg' END,
          unit=CASE WHEN item.name='Rabri' THEN 'pack' ELSE 'kg' END,
          "pricePaise"=CASE WHEN item.name='Rabri' THEN item.price*100 ELSE (item.price+10)*100 END,
          "mrpPaise"=NULL,
          stock=CASE WHEN NOT active AND stock=0 THEN variant_stock ELSE stock END,
          active=true,"updatedAt"=CURRENT_TIMESTAMP
        WHERE id=vid;
      END IF;

      UPDATE product_variants SET active=false,"updatedAt"=CURRENT_TIMESTAMP
      WHERE "productId"=pid AND id<>vid AND (
        item.name='Rabri'
        OR dt_measure_kind(label) IS DISTINCT FROM 'weight'
        OR dt_measure_amount(label) NOT IN (250,500,750,1000,2000,3000,4000,5000)
      );

      IF item.name<>'Rabri' THEN
        PERFORM dt_ensure_standard_quantities(pid,vid,true);
      END IF;
    END LOOP;
  END LOOP;

  -- Include traditional sweets that were previously listed under other categories.
  UPDATE products pr SET "categoryId"=sweets_id,"updatedAt"=CURRENT_TIMESTAMP
  FROM shops sh, categories c
  WHERE pr."shopId"=sh.id AND pr."categoryId"=c.id
    AND sh.status='ACTIVE' AND pr.active AND NOT pr."adminDisabled"
    AND c.slug<>'sweets'
    AND (
      (pr.name ~* '^(gulab jamun|rasgulla|rasmalai|rabri|rabdi|jalebi|imarti|balushahi|kalakand|kaju katli|soan papdi|ghewar|mawa ghewar|chikki|kheer|shrikhand)( |$|\()')
      OR (sh.type='SWEETS' AND pr.name ~* '(barfi|burfi|laddu|ladoo|peda|halwa|mithai)')
    );

  INSERT INTO shop_categories("shopId","categoryId")
  SELECT DISTINCT pr."shopId",sweets_id FROM products pr
  JOIN shops sh ON sh.id=pr."shopId"
  WHERE sh.status='ACTIVE' AND pr.active AND pr."categoryId"=sweets_id
  ON CONFLICT DO NOTHING;

  FOR prod_row IN
    SELECT pr.id FROM products pr
    JOIN shops sh ON sh.id=pr."shopId"
    JOIN categories c ON c.id=pr."categoryId"
    WHERE sh.status='ACTIVE' AND pr.active AND NOT pr."adminDisabled" AND c.active
  LOOP
    PERFORM dt_ensure_standard_quantities(prod_row.id);
  END LOOP;
END $$;

-- Replace shop photos that display the previous prices.
UPDATE products SET "imageUrl"='/images/products/milk-cake.webp', "updatedAt"=CURRENT_TIMESTAMP
WHERE "shopId" IN (SELECT id FROM shops WHERE slug='mohit-sweets')
  AND name='Milk Cake' AND "imageUrl"='/images/products/mohit/milkcake.webp';

UPDATE products SET "imageUrl"='/images/products/kaju-katli.webp', "updatedAt"=CURRENT_TIMESTAMP
WHERE "shopId" IN (SELECT id FROM shops WHERE slug='mohit-sweets')
  AND name='Kaju Katli' AND "imageUrl"='/images/products/mohit/kaju.webp';

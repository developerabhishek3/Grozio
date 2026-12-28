-- Add the supplied dairy and bread prices to DwaarTak Fresh.
DO $$
DECLARE
  own_id text;
  dairy_id text;
  item record;
  pid text;
  vid text;
  size_amount integer;
  size_label text;
  size_unit text;
  size_price integer;
  initial_stock integer;
  idx integer;
BEGIN
  SELECT id INTO own_id FROM shops WHERE slug='dwaartak-fresh';
  SELECT id INTO dairy_id FROM categories WHERE slug='dairy-bread';
  IF own_id IS NULL OR dairy_id IS NULL THEN RETURN; END IF;

  UPDATE categories SET active=true WHERE id=dairy_id;

  FOR item IN SELECT * FROM (VALUES
    ('Milk (₹60/kg)', 'दूध (₹60/किग्रा)', 60, false, '/images/products/full-cream-milk.webp', ARRAY['Milk (₹60/kg)']::text[], ARRAY['milk','doodh']::text[]),
    ('Milk (₹50/kg)', 'दूध (₹50/किग्रा)', 50, false, '/images/products/amul-milk.webp', ARRAY['Milk (₹50/kg)','Toned Milk','Milk']::text[], ARRAY['milk','doodh']::text[]),
    ('Dahi (Curd)', 'दही', 80, false, '/images/products/curd.webp', ARRAY['Dahi (Curd)','Dahi','Curd']::text[], ARRAY['dahi','curd']::text[]),
    ('Paneer', 'पनीर', 320, false, '/images/products/paneer.webp', ARRAY['Paneer']::text[], ARRAY['paneer']::text[]),
    ('Ghee', 'घी', 700, false, '/images/products/amul-ghee.webp', ARRAY['Ghee','Desi Ghee']::text[], ARRAY['ghee','desi ghee']::text[]),
    ('Bread', 'ब्रेड', 0, true, '/images/products/bread.webp', ARRAY['Bread']::text[], ARRAY['bread','fixed-packets']::text[]),
    ('Khoya', 'खोया', 300, false, NULL, ARRAY['Khoya','Mawa']::text[], ARRAY['khoya','mawa']::text[])
  ) AS t(name,name_hi,price,packets,image,aliases,tags)
  LOOP
    pid := NULL;
    SELECT pr.id INTO pid FROM products pr
    WHERE pr."shopId"=own_id AND lower(pr.name) IN (SELECT lower(a) FROM unnest(item.aliases) a)
    ORDER BY (pr.name=item.name) DESC, pr.active DESC, pr."createdAt", pr.id
    LIMIT 1;

    IF pid IS NULL THEN
      pid := 'dairy_' || md5(own_id || ':' || item.name);
      INSERT INTO products(id,"shopId","categoryId",name,"nameHi","imageUrl",tags,"isVeg",active,"adminDisabled","updatedAt")
      VALUES(pid,own_id,dairy_id,item.name,item.name_hi,item.image,item.tags,true,true,false,CURRENT_TIMESTAMP);
    ELSE
      UPDATE products SET
        name=item.name,"nameHi"=item.name_hi,"categoryId"=dairy_id,
        "imageUrl"=COALESCE(item.image,"imageUrl"),
        brand=NULL,
        tags=ARRAY(SELECT DISTINCT unnest(COALESCE(tags,ARRAY[]::text[]) || item.tags)),
        active=true,"adminDisabled"=false,"updatedAt"=CURRENT_TIMESTAMP
      WHERE id=pid;
    END IF;

    SELECT COALESCE(NULLIF(MAX(pv.stock) FILTER (WHERE pv.active),0),50)
      INTO initial_stock FROM product_variants pv WHERE pv."productId"=pid;

    UPDATE product_variants SET active=false,"updatedAt"=CURRENT_TIMESTAMP WHERE "productId"=pid;

    idx := 0;
    FOREACH size_amount IN ARRAY
      CASE WHEN item.packets THEN ARRAY[10,20,25,35,50]
           ELSE ARRAY[250,500,750,1000,2000,3000,4000,5000] END
    LOOP
      idx := idx+1;
      vid := NULL;
      IF item.packets THEN
        size_label := '₹' || size_amount::text || ' packet';
        size_unit := 'pack';
        size_price := size_amount*100;
        SELECT pv.id INTO vid FROM product_variants pv
        WHERE pv."productId"=pid AND pv.label=size_label
        ORDER BY pv."createdAt",pv.id LIMIT 1;
      ELSE
        size_unit := CASE WHEN size_amount<1000 THEN 'g' ELSE 'kg' END;
        size_label := CASE WHEN size_amount<1000 THEN size_amount::text ELSE (size_amount/1000)::text END || ' ' || size_unit;
        size_price := round(item.price::numeric*100*size_amount/1000)::integer;
        SELECT pv.id INTO vid FROM product_variants pv
        WHERE pv."productId"=pid AND dt_measure_amount(pv.label)=size_amount
        ORDER BY (pv.label=size_label) DESC,pv."createdAt",pv.id LIMIT 1;
      END IF;

      IF vid IS NULL THEN
        INSERT INTO product_variants(id,"productId",label,unit,"pricePaise","mrpPaise",stock,active,"sortOrder","updatedAt")
        VALUES('dairy_variant_' || md5(pid || ':' || size_label),pid,size_label,size_unit,size_price,NULL,initial_stock,true,idx,CURRENT_TIMESTAMP);
      ELSE
        UPDATE product_variants SET label=size_label,unit=size_unit,"pricePaise"=size_price,
          "mrpPaise"=NULL,active=true,"sortOrder"=idx,"updatedAt"=CURRENT_TIMESTAMP
        WHERE id=vid;
      END IF;
    END LOOP;
  END LOOP;

  INSERT INTO shop_categories("shopId","categoryId") VALUES(own_id,dairy_id) ON CONFLICT DO NOTHING;
END $$;

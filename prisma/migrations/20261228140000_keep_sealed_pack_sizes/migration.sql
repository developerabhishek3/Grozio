-- Standard loose quantities (250 g to 5 kg) apply only to unbranded products.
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
  -- Branded products are factory-sealed, so only their real pack sizes can be sold.
  IF EXISTS (SELECT 1 FROM products pr WHERE pr.id=target_product AND btrim(COALESCE(pr.brand,''))<>'') THEN RETURN; END IF;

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

-- Remove generated sizes from sealed products. Real pack sizes never use the "qty_" prefix.
UPDATE product_variants pv SET active=false, "updatedAt"=CURRENT_TIMESTAMP
FROM products pr
WHERE pr.id=pv."productId" AND btrim(COALESCE(pr.brand,''))<>'' AND pv.id LIKE 'qty\_%'
  AND EXISTS (SELECT 1 FROM order_items oi WHERE oi."variantId"=pv.id);

DELETE FROM product_variants pv
USING products pr
WHERE pr.id=pv."productId" AND btrim(COALESCE(pr.brand,''))<>'' AND pv.id LIKE 'qty\_%'
  AND NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi."variantId"=pv.id);

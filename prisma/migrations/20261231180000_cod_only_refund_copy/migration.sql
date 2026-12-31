-- Customer checkout is cash on delivery only; rewrite prepaid refund copy.
UPDATE settings
SET
  value = jsonb_set(
    jsonb_set(
      COALESCE(value, '{}'::jsonb),
      '{refund}',
      '"DwaarTak currently accepts cash on delivery only. If an order is cancelled before delivery, no cash is collected. If cash was already collected, refunds are reviewed and paid manually. [Draft]"'::jsonb,
      true
    ),
    '{refundHi}',
    '"द्वार तक अभी केवल कैश ऑन डिलीवरी स्वीकार करता है। डिलीवरी से पहले ऑर्डर रद्द होने पर कोई नकद नहीं लिया जाता। अगर नकद पहले ही लिया जा चुका हो, तो रिफंड की समीक्षा कर मैन्युअल भुगतान किया जाता है। [मसौदा]"'::jsonb,
    true
  ),
  "updatedAt" = NOW()
WHERE key = 'policies'
  AND COALESCE(value->>'refund', '') LIKE '%Prepaid orders%';

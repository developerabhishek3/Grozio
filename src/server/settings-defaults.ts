export type DeliverySlab = { uptoKm: number; feePaise: number };

export type PlatformSettings = {
  brand: {
    name: string;
    nameHi: string;
    tagline: string;
    taglineHi: string;
    logoUrl: string | null;
    supportPhone: string;
    whatsappNumber: string;
    supportEmail: string;
    grievanceOfficer: string;
  };
  operations: {
    openTime: string; // "07:00"
    closeTime: string; // "22:00"
    deliveryPromiseMin: number;
    deliveryPromiseMax: number;
    defaultAcceptanceTimeoutSec: number;
    autoCancelAfterSec: number; // after the acceptance deadline passes
    autoAssignRiders: boolean;
    riderOfferTimeoutSec: number;
    pendingPaymentExpiryMin: number;
    pharmacyEnabled: boolean; // compliance gate
    foodEnabled: boolean; // compliance gate
  };
  delivery: {
    mode: "FLAT" | "DISTANCE" | "ZONE";
    flatFeePaise: number;
    slabs: DeliverySlab[];
    maxDistanceKm: number;
    freeDeliveryAbovePaise: number | null;
    freeDeliveryCampaignUntil: string | null;
    riderBasePayPaise: number;
    riderPerKmPaise: number;
    avgSpeedKmph: number;
  };
  orders: {
    minOrderPaise: number;
    maxItemQty: number;
    cancellationPolicy: string;
    cancellationPolicyHi: string;
  };
  tax: {
    platformGstin: string;
    invoicePrefix: string;
    deliveryFeeGstBps: number;
  };
  notifications: {
    smsVendorNewOrder: boolean;
    whatsappCustomerUpdates: boolean;
    adminAlertPhones: string[];
  };
  referral: {
    enabled: boolean;
    referrerCreditPaise: number;
    refereeCreditPaise: number;
  };
  policies: {
    terms: string;
    termsHi: string;
    privacy: string;
    privacyHi: string;
    refund: string;
    refundHi: string;
    about: string;
    aboutHi: string;
  };
};

export const DEFAULT_SETTINGS: PlatformSettings = {
  brand: {
    name: "DwaarTak",
    nameHi: "द्वार तक",
    tagline: "Niwari's local shops, delivered to your door",
    taglineHi: "निवाड़ी की अपनी दुकानें, अब द्वार तक",
    logoUrl: null,
    supportPhone: "919183633101",
    whatsappNumber: "919183633101",
    supportEmail: "dwaartak@gmail.com",
    grievanceOfficer: "",
  },
  operations: {
    openTime: "07:00",
    closeTime: "22:00",
    deliveryPromiseMin: 30,
    deliveryPromiseMax: 90,
    defaultAcceptanceTimeoutSec: 180,
    autoCancelAfterSec: 300,
    autoAssignRiders: false,
    riderOfferTimeoutSec: 120,
    pendingPaymentExpiryMin: 30,
    pharmacyEnabled: false,
    foodEnabled: false,
  },
  delivery: {
    mode: "DISTANCE",
    flatFeePaise: 2000,
    slabs: [
      { uptoKm: 2, feePaise: 1500 },
      { uptoKm: 4, feePaise: 2000 },
      { uptoKm: 6, feePaise: 3000 },
      { uptoKm: 12, feePaise: 5000 },
      { uptoKm: 20, feePaise: 7000 },
    ],
    maxDistanceKm: 20,
    freeDeliveryAbovePaise: null,
    freeDeliveryCampaignUntil: null,
    riderBasePayPaise: 2000,
    riderPerKmPaise: 300,
    avgSpeedKmph: 18,
  },
  orders: {
    minOrderPaise: 9900,
    maxItemQty: 20,
    cancellationPolicy:
      "Orders can be cancelled free of charge until DwaarTak accepts them. After acceptance, cancellation requests are reviewed. Orders cannot be cancelled after pickup.",
    cancellationPolicyHi:
      "DwaarTak द्वारा स्वीकार किए जाने तक ऑर्डर मुफ्त में रद्द किया जा सकता है। स्वीकार होने के बाद रद्द करने के अनुरोध की समीक्षा की जाती है। पिकअप के बाद ऑर्डर रद्द नहीं किया जा सकता।",
  },
  tax: { platformGstin: "", invoicePrefix: "DT", deliveryFeeGstBps: 0 },
  notifications: { smsVendorNewOrder: true, whatsappCustomerUpdates: false, adminAlertPhones: [] },
  referral: { enabled: false, referrerCreditPaise: 2500, refereeCreditPaise: 2500 },
  policies: {
    terms: "These terms govern use of the platform. [Draft — to be finalised with legal counsel before launch.]",
    termsHi: "ये शर्तें प्लेटफ़ॉर्म के उपयोग पर लागू होती हैं। [मसौदा — लॉन्च से पहले कानूनी सलाह से अंतिम रूप दिया जाएगा।]",
    privacy:
      "We collect your mobile number, name, addresses and order details only to deliver your orders. Delivery partners see only what they need to complete a delivery. [Draft — to be reviewed for DPDP Act compliance.]",
    privacyHi:
      "हम आपका मोबाइल नंबर, नाम, पता और ऑर्डर विवरण केवल आपका ऑर्डर पहुँचाने के लिए लेते हैं। डिलीवरी पार्टनर को केवल डिलीवरी के लिए आवश्यक जानकारी दिखती है। [मसौदा]",
    refund:
      "DwaarTak currently accepts cash on delivery only. If an order is cancelled before delivery, no cash is collected. If cash was already collected, refunds are reviewed and paid manually. [Draft]",
    refundHi:
      "द्वार तक अभी केवल कैश ऑन डिलीवरी स्वीकार करता है। डिलीवरी से पहले ऑर्डर रद्द होने पर कोई नकद नहीं लिया जाता। अगर नकद पहले ही लिया जा चुका हो, तो रिफंड की समीक्षा कर मैन्युअल भुगतान किया जाता है। [मसौदा]",
    about: "DwaarTak is a local marketplace connecting Niwari's shops with customers through fast doorstep delivery.",
    aboutHi: "द्वार तक निवाड़ी की दुकानों को ग्राहकों से जोड़ने वाला स्थानीय मार्केटप्लेस है, तेज़ होम डिलीवरी के साथ।",
  },
};


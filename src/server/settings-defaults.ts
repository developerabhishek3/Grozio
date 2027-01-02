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
    terms: `These terms apply to the DwaarTak website and Android app for home delivery of food, sweets, groceries and daily essentials in Niwari, Madhya Pradesh.

By creating an account or placing an order, you agree to these terms, the Privacy policy, and the Refund and cancellation policy.

Account
You sign in with your Indian mobile number and a one-time password. Keep your phone and OTP private. You are responsible for orders placed from your account.

Orders and shops
DwaarTak lists local shops and delivers accepted orders to the address you provide. Menu items, prices, availability and shop hours can change. An order is confirmed only after the shop or DwaarTak accepts it.

Payment
DwaarTak currently accepts cash on delivery unless the checkout screen shows another method. Pay the amount shown at delivery.

Delivery
Delivery is available only in the service area shown in the app. Provide a correct address, landmark and reachable phone number. Delivery times are estimates.

Cancellations
You can cancel free of charge until the order is accepted. After acceptance, cancellation requests are reviewed. Orders cannot be cancelled after pickup.

Acceptable use
Do not misuse the platform, harass shops or delivery partners, place fake orders, or interfere with the service.

Account deletion
You can delete your account from Account in the app or at https://dwaartak.in/delete-account.

Contact
DwaarTak, Niwari. Email: dwaartak@gmail.com. Phone / WhatsApp: +91 91836 33101. Website: https://dwaartak.in.

Last updated: 2 January 2027.`,
    termsHi: `ये शर्तें निवाड़ी, मध्य प्रदेश में खाना, मिठाई, किराना और रोज़मर्रा की चीज़ों की होम डिलीवरी के लिए द्वार तक वेबसाइट और Android ऐप पर लागू होती हैं।

खाता बनाकर या ऑर्डर देकर आप इन शर्तों, गोपनीयता नीति और रिफंड व रद्दीकरण नीति से सहमत होते हैं।

खाता
आप भारतीय मोबाइल नंबर और OTP से लॉगिन करते हैं। फ़ोन और OTP गोपनीय रखें। आपके खाते से दिए गए ऑर्डर की ज़िम्मेदारी आपकी है।

ऑर्डर और दुकानें
द्वार तक स्थानीय दुकानों को सूचीबद्ध करता है और स्वीकार किए गए ऑर्डर आपके पते पर पहुँचाता है। मेनू, कीमत, उपलब्धता और दुकान के समय बदल सकते हैं। ऑर्डर तभी पक्का होता है जब दुकान या द्वार तक उसे स्वीकार करे।

भुगतान
जब तक चेकआउट पर कोई और तरीका न दिखे, द्वार तक कैश ऑन डिलीवरी लेता है। डिलीवरी पर दिखाया गया राशि चुकाएँ।

डिलीवरी
डिलीवरी केवल ऐप में दिखने वाले सेवा क्षेत्र में उपलब्ध है। सही पता, लैंडमार्क और चालू फ़ोन नंबर दें। डिलीवरी समय अनुमानित है।

रद्दीकरण
ऑर्डर स्वीकार होने तक आप उसे मुफ्त में रद्द कर सकते हैं। स्वीकार होने के बाद अनुरोध की समीक्षा होती है। पिकअप के बाद ऑर्डर रद्द नहीं हो सकता।

स्वीकार्य उपयोग
प्लेटफ़ॉर्म का दुरुपयोग न करें, दुकान या डिलीवरी पार्टनर को परेशान न करें, फर्जी ऑर्डर न दें, और सेवा में बाधा न डालें।

खाता हटाना
आप ऐप में खाता से या https://dwaartak.in/delete-account पर खाता हटा सकते हैं।

संपर्क
द्वार तक, निवाड़ी। ईमेल: dwaartak@gmail.com. फ़ोन / WhatsApp: +91 91836 33101. वेबसाइट: https://dwaartak.in.

अंतिम अपडेट: 2 जनवरी 2027.`,
    privacy: `This privacy policy explains how DwaarTak collects, uses, shares and protects personal information when you use https://dwaartak.in or the DwaarTak Android app.

Who we are
DwaarTak provides home delivery from local shops in Niwari, Madhya Pradesh. Contact: dwaartak@gmail.com, +91 91836 33101, https://dwaartak.in.

Information we collect
• Account details: mobile number, name, optional email, language preference.
• Delivery details: saved addresses, landmark, contact name and phone, map pin / latitude and longitude.
• Order details: items, shop, amounts, cash-on-delivery status, cancellation and support history.
• Location: approximate or precise location when you set a delivery location or when a delivery partner is on an active trip, so we can deliver and show live tracking.
• Device and notifications: push notification tokens, basic device information, and app diagnostics needed to run the service.
• Delivery partner onboarding, where applicable: name, address, masked ID details, vehicle details, emergency contact, and payout identifiers such as UPI or bank last 4 digits.
• Support: messages you send to DwaarTak.

How we use information
We use this information to create and secure your account, fulfil orders, assign shops and delivery partners, send order updates, provide customer support, prevent fraud, keep business and tax records, and improve the service.

Who we share information with
• The shop fulfilling your order sees the items and the details needed to prepare it.
• The assigned delivery partner sees the customer name, delivery address, phone number and order details needed to complete delivery.
• Service providers that help us operate DwaarTak, including hosting, SMS / OTP, maps, and push notifications such as Firebase.
• Authorities when required by law.

We do not sell your personal information.

Payments
Cash is collected at delivery. We store order and payment status needed for fulfilment, refunds and accounting.

Retention
We keep account and order records for as long as your account is active and as needed for delivery, disputes, accounting and legal requirements. Order and payment records may be kept after account deletion where the law or accounting requires it.

Account deletion
You can delete your account in the Android app under Account → Delete account, or request deletion at https://dwaartak.in/delete-account. Deletion signs you out, removes saved addresses and device notification tokens, and blocks login.

Security
We use HTTPS and access controls. Delivery partners see only the information needed for an active delivery.

Children
DwaarTak is intended for users 18 and over.

Your choices
You can update your name and addresses in the app, turn off location or notification permission in device settings, and request access or deletion by contacting us.

Contact
Email dwaartak@gmail.com or WhatsApp +91 91836 33101.

Last updated: 2 January 2027.`,
    privacyHi: `यह गोपनीयता नीति बताती है कि द्वार तक https://dwaartak.in या द्वार तक Android ऐप इस्तेमाल करने पर व्यक्तिगत जानकारी कैसे इकट्ठा, उपयोग, साझा और सुरक्षित करता है।

हम कौन हैं
द्वार तक निवाड़ी, मध्य प्रदेश की स्थानीय दुकानों से होम डिलीवरी देता है। संपर्क: dwaartak@gmail.com, +91 91836 33101, https://dwaartak.in.

हम कौन सी जानकारी लेते हैं
• खाता: मोबाइल नंबर, नाम, वैकल्पिक ईमेल, भाषा।
• डिलीवरी: सेव पते, लैंडमार्क, संपर्क नाम और फ़ोन, मैप पिन / अक्षांश और देशांतर।
• ऑर्डर: आइटम, दुकान, राशि, कैश ऑन डिलीवरी स्थिति, रद्दीकरण और सहायता इतिहास।
• लोकेशन: डिलीवरी लोकेशन सेट करते समय या डिलीवरी पार्टनर की सक्रिय ट्रिप पर अनुमानित या सटीक लोकेशन, ताकि डिलीवरी और लाइव ट्रैकिंग हो सके।
• डिवाइस और नोटिफिकेशन: पुश टोकन, सेवा चलाने के लिए ज़रूरी डिवाइस जानकारी और डायग्नोस्टिक्स।
• डिलीवरी पार्टनर ऑनबोर्डिंग, जहाँ लागू हो: नाम, पता, मास्क की गई ID, वाहन, आपातकालीन संपर्क, और UPI या बैंक के अंतिम 4 अंक।
• सहायता: द्वार तक को भेजे गए संदेश।

जानकारी का उपयोग
हम इसका उपयोग खाता बनाने और सुरक्षित रखने, ऑर्डर पूरा करने, दुकान और डिलीवरी पार्टनर असाइन करने, ऑर्डर अपडेट भेजने, सहायता देने, धोखाधड़ी रोकने, व्यापार व कर रिकॉर्ड रखने और सेवा सुधारने के लिए करते हैं।

किसके साथ साझा करते हैं
• ऑर्डर पूरा करने वाली दुकान को आइटम और तैयारी के लिए ज़रूरी जानकारी दिखती है।
• असाइन डिलीवरी पार्टनर को ग्राहक का नाम, पता, फ़ोन और डिलीवरी के लिए ज़रूरी ऑर्डर विवरण दिखता है।
• होस्टिंग, SMS / OTP, मैप और Firebase जैसे पुश नोटिफिकेशन सेवा प्रदाता।
• कानूनन आवश्यक होने पर अधिकारी।

हम आपकी व्यक्तिगत जानकारी नहीं बेचते।

भुगतान
नकद डिलीवरी पर लिया जाता है। हम पूर्ति, रिफंड और लेखांकन के लिए ऑर्डर व भुगतान स्थिति रखते हैं।

रिटेंशन
खाता सक्रिय रहने तक और डिलीवरी, विवाद, लेखांकन व कानूनी ज़रूरत तक रिकॉर्ड रखते हैं। खाता हटाने के बाद भी कानून या लेखांकन के लिए ऑर्डर व भुगतान रिकॉर्ड रह सकते हैं।

खाता हटाना
Android ऐप में खाता → खाता हटाएँ से, या https://dwaartak.in/delete-account पर अनुरोध करें। हटाने पर आप लॉग आउट होते हैं, सेव पते और डिवाइस नोटिफिकेशन हटते हैं, और लॉगिन बंद होता है।

सुरक्षा
हम HTTPS और एक्सेस नियंत्रण उपयोग करते हैं। डिलीवरी पार्टनर को केवल सक्रिय डिलीवरी के लिए ज़रूरी जानकारी दिखती है।

बच्चे
द्वार तक 18 वर्ष या उससे अधिक आयु के उपयोगकर्ताओं के लिए है।

आपके विकल्प
ऐप में नाम और पते अपडेट करें, डिवाइस सेटिंग में लोकेशन या नोटिफिकेशन बंद करें, और हमसे संपर्क कर पहुँच या हटाने का अनुरोध करें।

संपर्क
ईमेल dwaartak@gmail.com या WhatsApp +91 91836 33101.

अंतिम अपडेट: 2 जनवरी 2027.`,
    refund: `DwaarTak currently accepts cash on delivery.

If an order is cancelled before delivery, no cash is collected.

If cash was already collected and a refund is approved, DwaarTak reviews the case and pays the refund manually to the customer.

Missing, wrong or damaged items should be reported through Help or support as soon as possible, with the order number.

Contact: dwaartak@gmail.com or WhatsApp +91 91836 33101.

Last updated: 2 January 2027.`,
    refundHi: `द्वार तक अभी कैश ऑन डिलीवरी लेता है।

डिलीवरी से पहले ऑर्डर रद्द होने पर कोई नकद नहीं लिया जाता।

अगर नकद पहले ही लिया जा चुका हो और रिफंड स्वीकार हो, तो द्वार तक मामले की समीक्षा कर ग्राहक को मैन्युअल भुगतान करता है।

गलत, अधूरी या खराब वस्तु की सूचना जल्द से जल्द Help या सहायता से ऑर्डर नंबर के साथ दें।

संपर्क: dwaartak@gmail.com या WhatsApp +91 91836 33101.

अंतिम अपडेट: 2 जनवरी 2027.`,
    about: "DwaarTak is a local marketplace connecting Niwari's shops with customers through fast doorstep delivery.",
    aboutHi: "द्वार तक निवाड़ी की दुकानों को ग्राहकों से जोड़ने वाला स्थानीय मार्केटप्लेस है, तेज़ होम डिलीवरी के साथ।",
  },
};


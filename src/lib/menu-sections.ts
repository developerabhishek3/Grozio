export type MenuSection = { id: string; en: string; hi: string };

export const MENU_SECTIONS: Record<string, MenuSection[]> = {
  "dhanushdhari-restaurant": [
    {
      "id": "main",
      "en": "Main Course",
      "hi": "मुख्य व्यंजन"
    },
    {
      "id": "breakfast",
      "en": "Breakfast",
      "hi": "नाश्ता"
    },
    {
      "id": "pakora",
      "en": "Pakora",
      "hi": "पकोड़ा"
    },
    {
      "id": "soup",
      "en": "Soup",
      "hi": "सूप"
    },
    {
      "id": "beverages",
      "en": "Beverages",
      "hi": "पेय"
    },
    {
      "id": "breads",
      "en": "Indian Breads",
      "hi": "भारतीय रोटियाँ"
    },
    {
      "id": "rice",
      "en": "Rice",
      "hi": "चावल"
    },
    {
      "id": "papad",
      "en": "Papad",
      "hi": "पापड़"
    },
    {
      "id": "burgers",
      "en": "Burgers",
      "hi": "बर्गर"
    },
    {
      "id": "pizza",
      "en": "Pizza",
      "hi": "पिज़्ज़ा"
    },
    {
      "id": "sandwich",
      "en": "Sandwich & Bread",
      "hi": "सैंडविच और ब्रेड"
    },
    {
      "id": "thali",
      "en": "Thali",
      "hi": "थाली"
    },
    {
      "id": "chinese",
      "en": "Chinese",
      "hi": "चाइनीज़"
    },
    {
      "id": "south",
      "en": "South Indian",
      "hi": "दक्षिण भारतीय"
    },
    {
      "id": "pasta",
      "en": "Pasta",
      "hi": "पास्ता"
    },
    {
      "id": "tikka",
      "en": "Tikka",
      "hi": "टिक्का"
    },
    {
      "id": "raita",
      "en": "Raita",
      "hi": "रायता"
    }
  ],
  "chaap-darbar": [
    {
      "id": "gravy",
      "en": "Gravy Items",
      "hi": "ग्रेवी आइटम्स"
    },
    {
      "id": "dry",
      "en": "Dry Items",
      "hi": "ड्राई आइटम्स"
    },
    {
      "id": "rolls",
      "en": "Rolls",
      "hi": "रोल्स"
    },
    {
      "id": "tandoori-momos",
      "en": "Tandoori Momos",
      "hi": "तंदूरी मोमोज़"
    },
    {
      "id": "momos",
      "en": "Steam & Fried Momos",
      "hi": "स्टीम और फ्राई मोमोज़"
    },
    {
      "id": "roti",
      "en": "Roti",
      "hi": "रोटी"
    },
    {
      "id": "patties",
      "en": "Patties",
      "hi": "पैटीज़"
    },
    {
      "id": "maggi",
      "en": "Maggi",
      "hi": "मैगी"
    }
  ],
  "mohit-sweets": [
    { "id": "ladoo", "en": "Ladoo", "hi": "लड्डू" },
    { "id": "barfi", "en": "Barfi & Peda", "hi": "बर्फी और पेड़ा" },
    { "id": "other", "en": "Chhena & Halwa", "hi": "छैना और हलवा" },
    { "id": "chaap", "en": "Chaap", "hi": "चाप" },
    { "id": "cakes", "en": "Cakes", "hi": "केक" }
  ],
  "jay-mahakal-fast-food": [
    { "id": "pizza", "en": "Pizza", "hi": "पिज़्ज़ा" },
    { "id": "sandwich", "en": "Sandwich", "hi": "सैंडविच" },
    { "id": "burger", "en": "Burger", "hi": "बर्गर" }
  ]
};

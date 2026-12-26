/**
 * Printed-menu update:
 * - The Orchha Kitchen & Cafe: full card from the latest menu photos
 * - Deepak Dhaba: new kitchen from the shared menu photo
 *
 * Safe to re-run. Old Orchha dishes that are no longer on the card are deactivated.
 *
 *   npx tsx prisma/seed-printed-menus.ts
 */
import { existsSync } from "fs";
import { join } from "path";
import { PrismaClient, type PrismaClient as Db } from "@prisma/client";

if (process.env.NODE_ENV === "production" && process.env.ALLOW_TEST_PROVIDERS !== "true" && process.env.DWAARTAK_CATALOGUE_RELEASE !== "20261226") {
  console.error("seed-printed-menus is disabled in production");
  process.exit(1);
}

type Variant = [string, string, number, number | null, number];
type Dish = {
  name: string;
  nameHi: string;
  cat?: string;
  veg?: boolean;
  tax?: number;
  image?: string;
  variants: Variant[];
};

const rs = (n: number) => n * 100;
const one = (price: number, label = "1 plate", unit = "plate"): Variant[] => [[label, unit, rs(price), null, 50]];
const hf = (half: number, full: number): Variant[] => [
  ["Half", "plate", rs(half), null, 40],
  ["Full", "plate", rs(full), null, 30],
];
const pc = (price: number, label = "1 pc"): Variant[] => [[label, "pc", rs(price), null, 60]];

/** Full Orchha Kitchen & Cafe card (₹). */
export const ORCHHA_MENU: Dish[] = [
  // Pizza / Burger
  { name: "Veg Burger", nameHi: "वेज बर्गर", image: "veg-burger", variants: pc(40) },
  { name: "Paneer Burger", nameHi: "पनीर बर्गर", image: "veg-burger", variants: pc(50) },
  { name: "Cheese Burger", nameHi: "चीज़ बर्गर", image: "cheese-burger", variants: pc(60) },
  { name: "Plain Pizza", nameHi: "प्लेन पिज़्ज़ा", variants: pc(100) },
  { name: "Capsicum Pizza", nameHi: "कैप्सिकम पिज़्ज़ा", variants: pc(120) },
  { name: "Onion Pizza", nameHi: "अनियन पिज़्ज़ा", variants: pc(120) },
  { name: "Tomato Pizza", nameHi: "टोमेटो पिज़्ज़ा", variants: pc(120) },
  { name: "Paneer Pizza", nameHi: "पनीर पिज़्ज़ा", image: "paneer-pizza", variants: pc(140) },
  { name: "Corn Pizza", nameHi: "कॉर्न पिज़्ज़ा", variants: pc(140) },
  { name: "Loaded Pizza", nameHi: "लोडेड पिज़्ज़ा", image: "veg-loaded-pizza", variants: pc(150) },
  { name: "Double Cheese Pizza", nameHi: "डबल चीज़ पिज़्ज़ा", variants: pc(150) },
  { name: "Extra Cheese", nameHi: "एक्स्ट्रा चीज़", variants: one(50, "1 add-on", "pc") },
  { name: "Orchha Kitchen Special Pav Bhaji", nameHi: "ओरछा किचन स्पेशल पाव भाजी", variants: one(70) },

  // Sandwich / Roll
  { name: "Grilled Veg Sandwich", nameHi: "ग्रिल्ड वेज सैंडविच", image: "grilled-sandwich", variants: pc(50) },
  { name: "Plain Butter Sandwich", nameHi: "प्लेन बटर सैंडविच", image: "veg-sandwich", variants: pc(40) },
  { name: "Grilled Cheese Sandwich", nameHi: "ग्रिल्ड चीज़ सैंडविच", variants: pc(70) },
  { name: "Grilled Paneer Sandwich", nameHi: "ग्रिल्ड पनीर सैंडविच", variants: pc(60) },
  { name: "Spring Roll", nameHi: "स्प्रिंग रोल", image: "spring-rolls", variants: one(60, "1 plate") },
  { name: "Chinese Corn Roll", nameHi: "चाइनीज़ कॉर्न रोल", variants: one(70) },
  { name: "Orchha Kitchen Special Roll", nameHi: "ओरछा किचन स्पेशल रोल", variants: pc(100) },
  { name: "Potato Roll", nameHi: "पोटैटो रोल", variants: pc(50) },
  { name: "Vegetable Roll", nameHi: "वेजिटेबल रोल", variants: pc(50) },
  { name: "Paneer Tikka Roll", nameHi: "पनीर टिक्का रोल", image: "paneer-roll", variants: pc(70) },

  // Chinese
  { name: "Manchurian Gravy", nameHi: "मंचूरियन ग्रेवी", image: "gobi-manchurian", variants: hf(70, 110) },
  { name: "Manchurian Dry", nameHi: "मंचूरियन ड्राई", variants: hf(80, 130) },
  { name: "Chilli Paneer", nameHi: "चिल्ली पनीर", image: "chilli-paneer", variants: hf(100, 150) },
  { name: "Veg Noodle (Chowmein)", nameHi: "वेज नूडल", image: "veg-chowmein", variants: hf(50, 90) },
  { name: "Hakka Noodle", nameHi: "हक्का नूडल", image: "hakka-noodles", variants: hf(60, 90) },
  { name: "Shezwan Noodle", nameHi: "शेजवान नूडल", variants: hf(60, 90) },
  { name: "Garlic Noodle", nameHi: "गारलिक नूडल", variants: hf(60, 90) },
  { name: "Noodle with Manchurian Ball", nameHi: "नूडल विद मंचूरियन बॉल", variants: hf(80, 120) },
  { name: "Singapuri Noodle", nameHi: "सिंगापुरी नूडल", variants: hf(70, 100) },
  { name: "Chilli Mushroom", nameHi: "चिल्ली मशरूम", variants: hf(100, 140) },
  { name: "Veg Crispy Corn", nameHi: "वेज क्रिस्पी कॉर्न", variants: hf(70, 120) },
  { name: "Chilli Potato", nameHi: "चिल्ली पोटैटो", variants: hf(60, 90) },
  { name: "Honey Chilli Potato", nameHi: "हनी चिल्ली पोटैटो", variants: hf(60, 90) },
  { name: "French Fries", nameHi: "फ्रेंच फ्राइज", image: "french-fries", variants: hf(50, 70) },
  { name: "Fried Rice", nameHi: "फ्राइड राइस", image: "veg-fried-rice", variants: hf(70, 100) },
  { name: "Garlic Fry Rice", nameHi: "गारलिक फ्राइड राइस", variants: hf(70, 100) },
  { name: "Shezwan Fry Rice", nameHi: "शेजवान फ्राइड राइस", variants: hf(70, 100) },
  { name: "Singapuri Fry Rice", nameHi: "सिंगापुरी फ्राइड राइस", variants: hf(70, 100) },
  { name: "Fry Rice with Manchurian Ball", nameHi: "फ्राइ राइस विद मंचूरियन बॉल", variants: hf(80, 120) },

  // South Indian / Continental
  { name: "Masala Dosa", nameHi: "मसाला डोसा", image: "masala-dosa", variants: pc(70) },
  { name: "Paper Dosa", nameHi: "पेपर डोसा", variants: pc(50) },
  { name: "Paneer Dosa", nameHi: "पनीर डोसा", variants: pc(90) },
  { name: "Onion Dosa", nameHi: "अनियन डोसा", variants: pc(70) },
  { name: "Onion Tomato Dosa", nameHi: "अनियन टोमेटो डोसा", variants: pc(70) },
  { name: "Orchha Kitchen Special Dosa", nameHi: "ओरछा किचन स्पेशल डोसा", variants: pc(100) },
  { name: "Idli Sambhar", nameHi: "इडली सांभर", image: "idli-sambar", variants: one(60, "2 pcs", "pcs") },
  { name: "White Sauce Pasta", nameHi: "व्हाइट सॉस पास्ता", image: "pasta-white", variants: hf(80, 120) },
  { name: "Pasta with Mushroom", nameHi: "पास्ता विद मशरूम", variants: hf(90, 140) },
  { name: "Red Sauce Pasta", nameHi: "रेड सॉस पास्ता", image: "pasta-red", variants: hf(80, 120) },
  { name: "Baked Vegetable", nameHi: "बेक्ड वेजिटेबल", variants: hf(70, 100) },

  // Indian main course
  { name: "Matar Paneer", nameHi: "मटर पनीर", variants: hf(80, 130) },
  { name: "Shahi Paneer", nameHi: "शाही पनीर", image: "shahi-paneer", variants: hf(100, 150) },
  { name: "Kadhai Paneer", nameHi: "कढ़ाई पनीर", variants: hf(100, 150) },
  { name: "Paneer Do Pyaza", nameHi: "पनीर दो प्याजा", variants: hf(100, 150) },
  { name: "Paneer Butter Masala", nameHi: "पनीर बटर मसाला", image: "paneer-butter-masala", variants: hf(120, 160) },
  { name: "Palak Paneer", nameHi: "पालक पनीर", variants: hf(90, 140) },
  { name: "Orchha Kitchen Special Paneer", nameHi: "ओरछा किचन स्पेशल पनीर", variants: hf(120, 180) },
  { name: "Tawa Paneer Masala", nameHi: "तवा पनीर मसाला", variants: hf(110, 150) },
  { name: "Paneer Lawabdar", nameHi: "पनीर लवाबदार", variants: hf(110, 150) },
  { name: "Paneer Tikka", nameHi: "पनीर टिक्का", variants: hf(120, 170) },
  { name: "Kadhai Mushroom", nameHi: "कढ़ाई मशरूम", variants: hf(120, 160) },
  { name: "Mushroom Matar Masala", nameHi: "मशरूम मटर मसाला", variants: hf(120, 160) },
  { name: "Dum Malai Kofta", nameHi: "दम मलाई कोफ्ता", variants: one(150) },
  { name: "Mix Veg", nameHi: "मिक्स वेज", image: "mix-veg-sabzi", variants: hf(70, 120) },
  { name: "Orchha Kitchen Special Mix Veg", nameHi: "ओरछा किचन स्पेशल मिक्स वेज", variants: hf(100, 160) },
  { name: "Ghee Dal Tadka", nameHi: "घी दाल तड़का", variants: hf(80, 120) },
  { name: "Dal Makhani", nameHi: "दाल मखनी", variants: hf(80, 120) },
  { name: "Zeera Aloo", nameHi: "जीरा आलू", image: "jeera-aloo", variants: one(60) },
  { name: "Seasonal Veg", nameHi: "सीज़नल वेज", image: "seasonal-sabzi", variants: one(70) },
  { name: "Began Bharta", nameHi: "बेगन भरता", variants: one(70) },
  { name: "Bhindi Masala", nameHi: "भिंडी मसाला", image: "bhindi", variants: one(80) },
  { name: "Chana Pindi", nameHi: "चना पिंडी", variants: one(80) },
  { name: "Aloo Matar", nameHi: "आलू मटर", variants: one(70) },
  { name: "Chana Masala", nameHi: "चना मसाला", variants: hf(70, 100) },
  { name: "Chhole Paneer", nameHi: "छोले पनीर", variants: hf(80, 130) },
  { name: "Paneer Bhurji", nameHi: "पनीर भुर्जी", variants: hf(80, 140) },
  { name: "Dum Aaloo", nameHi: "दम आलू", variants: hf(80, 140) },
  { name: "Kashmiri Dum Aaloo", nameHi: "कश्मीरी दम आलू", variants: hf(100, 150) },

  // Tandoori / salad / raita / breads
  { name: "Paneer Tikka (Tandoori)", nameHi: "पनीर टिक्का तंदूरी", variants: one(150) },
  { name: "Paneer Haryali Tikka", nameHi: "पनीर हरियाली टिक्का", variants: one(150) },
  { name: "Paneer Tikka Achari", nameHi: "पनीर टिक्का अचारी", variants: one(150) },
  { name: "Veg Sea Kabab", nameHi: "वेज सी कबाब", variants: one(140) },
  { name: "Veg Reshmi Kabab", nameHi: "वेज रेशमी कबाब", variants: one(140) },
  { name: "Paneer Mushroom", nameHi: "पनीर मशरूम", variants: one(150) },
  { name: "Malai Chaap", nameHi: "मलाई चाप", variants: one(160) },
  { name: "Onion-Tomato Salad", nameHi: "अनियन-टोमेटो सलाद", variants: one(20, "1 plate") },
  { name: "Green Salad", nameHi: "ग्रीन सलाद", variants: one(40) },
  { name: "Cucumber with Onion", nameHi: "खीरा प्याज", variants: one(30) },
  { name: "Plain Rayta", nameHi: "प्लेन रायता", image: "raita", variants: one(30, "1 bowl", "bowl") },
  { name: "Boondi Rayta", nameHi: "बूंदी रायता", variants: one(40, "1 bowl", "bowl") },
  { name: "Veg Rayta", nameHi: "वेज रायता", variants: one(40, "1 bowl", "bowl") },
  { name: "Fruit Rayta", nameHi: "फ्रूट रायता", variants: one(50, "1 bowl", "bowl") },
  { name: "Plain Naan", nameHi: "प्लेन नान", variants: pc(25) },
  { name: "Butter Naan", nameHi: "बटर नान", image: "butter-naan", variants: pc(30) },
  { name: "Garlic Naan", nameHi: "गारलिक नान", variants: pc(30) },
  { name: "Aloo Naan", nameHi: "आलू नान", variants: pc(30) },
  { name: "Stuff Kulcha", nameHi: "स्टफ कुलचा", variants: pc(40) },
  { name: "Paneer Stuff Naan", nameHi: "पनीर स्टफ नान", variants: pc(50) },
  { name: "Laccha Parantha", nameHi: "लच्छा परांठा", variants: pc(30) },
  { name: "Amritsari Naan", nameHi: "अमृतसरी नान", variants: pc(40) },
  { name: "Kadhai Kulcha", nameHi: "कढ़ाई कुलचा", variants: pc(50) },

  // Breakfast / pakoda / soup / tea
  { name: "Pudi Sabji", nameHi: "पूड़ी सब्जी", variants: one(70) },
  { name: "Chole Bhature", nameHi: "छोले भटूरे", image: "chole-bhature", variants: one(70) },
  { name: "Aloo Parantha (2)", nameHi: "आलू परांठा", image: "aloo-paratha", variants: one(50, "2 pcs", "pcs") },
  { name: "Pyaz Parantha (2)", nameHi: "प्याज परांठा", variants: one(50, "2 pcs", "pcs") },
  { name: "Paneer Parantha (2)", nameHi: "पनीर परांठा", image: "paneer-paratha", variants: one(70, "2 pcs", "pcs") },
  { name: "Mix Veg Parantha (2)", nameHi: "मिक्स वेज परांठा", variants: one(60, "2 pcs", "pcs") },
  { name: "Poha", nameHi: "पोहा", image: "poha-plate", variants: one(40) },
  { name: "Paneer Pakoda", nameHi: "पनीर पकोड़ा", variants: one(80) },
  { name: "Veg Pakoda", nameHi: "वेज पकोड़ा", image: "pakora", variants: one(60) },
  { name: "Pyaz Pakoda", nameHi: "प्याज पकोड़ा", variants: one(60) },
  { name: "Aaloo Pakoda", nameHi: "आलू पकोड़ा", variants: one(60) },
  { name: "Bread Pakoda (2)", nameHi: "ब्रेड पकोड़ा", variants: one(60, "2 pcs", "pcs") },
  { name: "Pav Bhaji", nameHi: "पाव भाजी", variants: one(70) },
  { name: "Tea", nameHi: "चाय", image: "masala-chai", variants: one(15, "1 cup", "cup") },
  { name: "Green Tea", nameHi: "ग्रीन टी", variants: one(20, "1 cup", "cup") },
  { name: "Lemon Tea", nameHi: "लेमन टी", image: "lemon-tea", variants: one(20, "1 cup", "cup") },
  { name: "Hot Coffee", nameHi: "हॉट कॉफी", variants: one(20, "1 cup", "cup") },
  { name: "Cold Coffee", nameHi: "कोल्ड कॉफी", image: "cold-coffee", tax: 1800, variants: one(50, "1 glass", "glass") },
  { name: "Cold Coffee with Ice Cream", nameHi: "कोल्ड कॉफी विद आइसक्रीम", tax: 1800, variants: one(70, "1 glass", "glass") },
  { name: "Tomato Soup", nameHi: "टोमेटो सूप", variants: one(50, "1 bowl", "bowl") },
  { name: "Veg Hot Soup", nameHi: "वेज हॉट सूप", variants: one(50, "1 bowl", "bowl") },
  { name: "Manchow Soup", nameHi: "मनचाऊ सूप", variants: one(50, "1 bowl", "bowl") },
  { name: "Hot & Sour Soup", nameHi: "हॉट एण्ड सौर सूप", variants: one(60, "1 bowl", "bowl") },
  { name: "Veg Clear Soup", nameHi: "वेज क्लीयर सूप", variants: one(50, "1 bowl", "bowl") },
  { name: "Sweet Corn Soup", nameHi: "स्वीट कॉर्न सूप", variants: one(60, "1 bowl", "bowl") },

  // Breads / rice / thali / sides
  { name: "Tandoori Roti", nameHi: "तंदूरी रोटी", image: "tandoori-roti", variants: pc(10) },
  { name: "Tandoori Butter Roti", nameHi: "तंदूरी बटर रोटी", variants: pc(12) },
  { name: "Tawa Roti", nameHi: "तवा रोटी", image: "tawa-roti", variants: pc(8) },
  { name: "Tawa Butter Roti", nameHi: "तवा बटर रोटी", image: "butter-tawa-roti", variants: pc(10) },
  { name: "Missi Roti", nameHi: "मिस्सी रोटी", image: "missi-roti", variants: pc(25) },
  { name: "Veg Dum Biryani", nameHi: "वेज दम बिरयानी", image: "veg-biryani", variants: hf(40, 70) },
  { name: "Veg Soya Biryani", nameHi: "वेज सोया बिरयानी", variants: hf(40, 70) },
  { name: "Plain Rice", nameHi: "प्लेन राइस", image: "plain-rice", variants: hf(40, 60) },
  { name: "Jeera Rice", nameHi: "जीरा राइस", image: "jeera-rice", variants: hf(50, 70) },
  { name: "Matar Pulao", nameHi: "मटर पुलाव", variants: hf(70, 100) },
  { name: "Veg Pulao", nameHi: "वेज पुलाव", variants: hf(80, 120) },
  { name: "Papad Plain", nameHi: "पापड़ प्लेन", image: "papad", variants: pc(10) },
  { name: "Papad Masala", nameHi: "पापड़ मसाला", variants: pc(30) },
  { name: "Normal Thali", nameHi: "सादा थाली", image: "veg-thali", variants: one(100, "1 thali") },
  { name: "Special Thali", nameHi: "स्पेशल थाली", variants: one(120, "1 thali") },
  { name: "Pyaz Utpam", nameHi: "प्याज उत्पम", variants: one(60) },
  { name: "Capsicum Utpam", nameHi: "कैप्सिकम उत्पम", variants: one(60) },
  { name: "Corn Utpam", nameHi: "कॉर्न उत्पम", variants: one(70) },
  { name: "Mix Veg Utpam", nameHi: "मिक्स वेज उत्पम", variants: one(70) },
  { name: "Paneer Utpam", nameHi: "पनीर उत्पम", variants: one(90) },
  { name: "Gulab Jamun", nameHi: "गुलाब जामुन", image: "gulab-jamun", variants: one(20, "2 pcs", "pcs") },
  { name: "Sweet Lemon Water", nameHi: "स्वीट लेमन वाटर", variants: one(20, "1 glass", "glass") },

  // Shakes & lassi
  { name: "Sweet Lassi", nameHi: "स्वीट लस्सी", image: "sweet-lassi", variants: one(30, "1 glass", "glass") },
  { name: "Mango Lassi", nameHi: "मैंगो लस्सी", variants: one(40, "1 glass", "glass") },
  { name: "Chocolate Shake", nameHi: "चॉकलेट शेक", image: "chocolate-shake", tax: 1800, variants: one(50, "1 glass", "glass") },
  { name: "Strawberry Shake", nameHi: "स्ट्रॉबेरी शेक", tax: 1800, variants: one(50, "1 glass", "glass") },
  { name: "Vanilla Shake", nameHi: "वनीला शेक", tax: 1800, variants: one(50, "1 glass", "glass") },
  { name: "Kesar Pista Shake", nameHi: "केसर पिस्ता शेक", tax: 1800, variants: one(60, "1 glass", "glass") },
  { name: "Butter Scotch Shake", nameHi: "बटर स्कॉच शेक", tax: 1800, variants: one(50, "1 glass", "glass") },
  { name: "Mango Shake", nameHi: "मैंगो शेक", tax: 1800, variants: one(40, "1 glass", "glass") },
  { name: "Banana Shake", nameHi: "बनाना शेक", tax: 1800, variants: one(40, "1 glass", "glass") },
  { name: "Pineapple Shake", nameHi: "पाइनएप्पल शेक", tax: 1800, variants: one(60, "1 glass", "glass") },
  { name: "Shake with Ice Cream", nameHi: "शेक विद आइसक्रीम", tax: 1800, variants: one(20, "extra", "pc") },
];

/** Deepak Dhaba — only items with printed prices on the shared photo. Paratha rates were cut off. */
export const DEEPAK_MENU: Dish[] = [
  { name: "Dal Fry", nameHi: "दाल फ्राई", image: "dal-fry-dhaba", variants: hf(60, 120) },
  { name: "Dal Tadka", nameHi: "दाल तड़का", variants: hf(70, 140) },
  { name: "Sev Bhaji", nameHi: "सेव भाजी", variants: hf(80, 160) },
  { name: "Sev Tamatar", nameHi: "सेव टमाटर", image: "sev-tamatar", variants: hf(60, 120) },
  { name: "Aloo Matar", nameHi: "आलू मटर", variants: hf(60, 120) },
  { name: "Aloo Tamatar", nameHi: "आलू टमाटर", variants: hf(60, 120) },
  { name: "Aloo Chole", nameHi: "आलू छोले", variants: hf(60, 120) },
  { name: "Baigan Bharta", nameHi: "बैंगन भर्ता", variants: hf(70, 140) },
  { name: "Peanut Masala", nameHi: "पीनट मसाला", variants: one(80) },
  { name: "Chola Roasted", nameHi: "छोला रोस्टेड", variants: one(80) },
  { name: "Fried Papad", nameHi: "फ्राई पापड़", image: "papad", variants: pc(10) },
  { name: "Dry Papad", nameHi: "ड्राई पापड़", variants: pc(10) },
  { name: "Masala Papad", nameHi: "मसाला पापड़", variants: pc(20) },
  { name: "Matar Paneer", nameHi: "मटर पनीर", variants: hf(90, 180) },
  { name: "Butter Paneer", nameHi: "बटर पनीर", image: "paneer-butter-masala", variants: hf(160, 240) },
  { name: "Shahi Paneer", nameHi: "शाही पनीर", image: "shahi-paneer", variants: hf(120, 200) },
  { name: "Kadhai Paneer", nameHi: "कढ़ाई पनीर", variants: hf(150, 300) },
  { name: "Chola Masala", nameHi: "छोला मसाला", variants: hf(100, 200) },
  { name: "Chola Paneer", nameHi: "छोला पनीर", variants: hf(100, 200) },
  { name: "Jeera Rice", nameHi: "जीरा राइस", image: "jeera-rice", variants: hf(30, 60) },
  { name: "Plain Rice", nameHi: "सादा चावल", image: "plain-rice", variants: hf(25, 50) },
  { name: "Veg Rice", nameHi: "वेज राइस", variants: hf(40, 80) },
  { name: "Veg Chawal", nameHi: "वेज चावल", variants: hf(60, 120) },
  { name: "Matar Pulao", nameHi: "मटर पुलाव", variants: hf(50, 100) },
];

function imageUrl(stem?: string) {
  if (!stem) return undefined;
  const root = join(process.cwd(), "public", "images", "products");
  for (const ext of ["webp", "jpg", "png"]) {
    if (existsSync(join(root, `${stem}.${ext}`))) return `/images/products/${stem}.${ext}`;
  }
  return undefined;
}

async function upsertDish(db: Db, shopId: string, cats: Record<string, string>, d: Dish, description: string) {
  const existing = await db.product.findFirst({ where: { shopId, name: d.name } });
  const img = imageUrl(d.image);
  const data = {
    categoryId: cats[d.cat ?? "restaurant"]!,
    nameHi: d.nameHi,
    taxRateBps: d.tax ?? 500,
    isVeg: d.veg ?? true,
    active: true,
    adminDisabled: false,
    description,
    ...(img ? { imageUrl: img } : {}),
  };
  const product = existing
    ? await db.product.update({ where: { id: existing.id }, data })
    : await db.product.create({ data: { shopId, name: d.name, ...data } });

  const keep = new Set(d.variants.map(([label]) => label));
  for (const [i, [label, unit, price, mrp, stock]] of d.variants.entries()) {
    const v = await db.productVariant.findFirst({ where: { productId: product.id, label } });
    if (v) {
      await db.productVariant.update({
        where: { id: v.id },
        data: { unit, pricePaise: price, mrpPaise: mrp, stock: Math.max(v.stock, stock), sortOrder: i, active: true },
      });
    } else {
      await db.productVariant.create({
        data: { productId: product.id, label, unit, pricePaise: price, mrpPaise: mrp, stock, sortOrder: i },
      });
    }
  }
  await db.productVariant.updateMany({
    where: { productId: product.id, label: { notIn: [...keep] } },
    data: { active: false },
  });
}

async function deactivateMissing(db: Db, shopId: string, names: string[]) {
  await db.product.updateMany({
    where: { shopId, name: { notIn: names } },
    data: { active: false, adminDisabled: true },
  });
}

export async function seedPrintedMenus(client?: PrismaClient) {
  const db = client ?? new PrismaClient();
  const own = !client;
  try {
    const town = await db.town.findFirst({ where: { name: "Niwari" } });
    if (!town) throw new Error("Run npm run db:seed first (Niwari town missing)");
    const cats = Object.fromEntries((await db.category.findMany()).map((c) => [c.slug, c.id]));
    if (!cats.restaurant) throw new Error("Missing restaurant category");

    const orchha = await db.shop.findUnique({ where: { slug: "orchha-kitchen-cafe" } });
    if (!orchha) throw new Error("Orchha Kitchen & Cafe shop missing — run db:seed-food first");
    await db.shop.update({
      where: { id: orchha.id },
      data: {
        contactPhone: "919630727867",
        publicListingNote: "The Orchha Kitchen & Cafe — prices from the printed menu. Ice cream and packaged drinks are MRP.",
        isAcceptingOrders: true,
        status: "ACTIVE",
      },
    });
    for (const d of ORCHHA_MENU) {
      if (!cats[d.cat ?? "restaurant"]) throw new Error(`Missing category ${d.cat}`);
      await upsertDish(db, orchha.id, cats, d, "Price from The Orchha Kitchen & Cafe printed menu.");
    }
    await deactivateMissing(
      db,
      orchha.id,
      ORCHHA_MENU.map((d) => d.name),
    );

    const zone =
      (await db.serviceZone.findFirst({ where: { townId: town.id, name: "Chhota Bazar & Main Market" } })) ??
      (await db.serviceZone.findFirst({ where: { townId: town.id, active: true } }));
    const phone = "919098702614";
    const user = await db.user.upsert({
      where: { phone },
      create: { phone, role: "VENDOR", name: "Deepak Dhaba" },
      update: { role: "VENDOR", name: "Deepak Dhaba" },
    });
    const vp = await db.vendorProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ownerName: "Dheeraj Kushwaha" },
      update: { ownerName: "Dheeraj Kushwaha" },
    });
    const hours = Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, [["07:00", "23:00"] as [string, string]]]));
    const deepakData = {
      name: "Deepak Dhaba",
      nameHi: "दीपक ढाबा",
      type: "RESTAURANT" as const,
      townId: town.id,
      zoneId: zone?.id ?? null,
      vendorId: vp.id,
      addressLine: "Niwari, Madhya Pradesh 472442",
      landmark: "Deepak Dhaba",
      lat: 25.3494,
      lng: 78.8002,
      contactPhone: phone,
      imageUrl: "/images/shops/restaurant-cover.jpg",
      status: "ACTIVE" as const,
      ownerVerified: true,
      complianceVerified: true,
      isAcceptingOrders: true,
      featured: true,
      commissionBps: 1000,
      minOrderPaise: 9900,
      prepTimeMinutes: 25,
      deliveryRadiusKm: 5,
      openingHours: hours,
      publicListingNote: "Deepak Dhaba — prices from the printed menu. Paratha rates were not visible on the shared photo. Alt phone 9617731739.",
      fssaiNo: "TEMP-FSSAI-PENDING",
    };
    const existingDeepak = await db.shop.findUnique({ where: { slug: "deepak-dhaba" } });
    const deepak =
      existingDeepak ??
      (await db.shop.create({
        data: {
          slug: "deepak-dhaba",
          ...deepakData,
          categories: { create: [{ categoryId: cats.restaurant }] },
        },
      }));
    if (existingDeepak) {
      await db.shop.update({ where: { id: existingDeepak.id }, data: deepakData });
      await db.shopCategory.upsert({
        where: { shopId_categoryId: { shopId: existingDeepak.id, categoryId: cats.restaurant } },
        create: { shopId: existingDeepak.id, categoryId: cats.restaurant },
        update: {},
      });
    }
    for (const d of DEEPAK_MENU) {
      await upsertDish(db, deepak.id, cats, d, "Price from Deepak Dhaba printed menu.");
    }
    await deactivateMissing(
      db,
      deepak.id,
      DEEPAK_MENU.map((d) => d.name),
    );

    const { retireRemovedCategories } = await import("./retire-removed-categories");
    await retireRemovedCategories(db);

    const orchhaCount = await db.product.count({ where: { shopId: orchha.id, active: true, adminDisabled: false } });
    const deepakCount = await db.product.count({ where: { shopId: deepak.id, active: true, adminDisabled: false } });
    console.log(`Orchha Kitchen menu: ${orchhaCount} dishes`);
    console.log(`Deepak Dhaba ready: ${deepakCount} dishes · /shops/deepak-dhaba · vendor 9098702614`);
  } finally {
    if (own) await db.$disconnect();
  }
}

const isDirect = process.argv[1]?.includes("seed-printed-menus");
if (isDirect) {
  seedPrintedMenus().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

/**
 * Printed-menu update:
 * - The Orchha Kitchen & Cafe: full card from the latest menu photos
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
  { name: "Plain Pizza", nameHi: "प्लेन पिज़्ज़ा", image: "margherita-pizza", variants: pc(100) },
  { name: "Capsicum Pizza", nameHi: "कैप्सिकम पिज़्ज़ा", image: "restaurants/capsicum-pizza", variants: pc(120) },
  { name: "Onion Pizza", nameHi: "अनियन पिज़्ज़ा", image: "restaurants/onion-pizza", variants: pc(120) },
  { name: "Tomato Pizza", nameHi: "टोमेटो पिज़्ज़ा", image: "restaurants/tomato-pizza", variants: pc(120) },
  { name: "Paneer Pizza", nameHi: "पनीर पिज़्ज़ा", image: "paneer-pizza", variants: pc(140) },
  { name: "Corn Pizza", nameHi: "कॉर्न पिज़्ज़ा", image: "restaurants/corn-pizza", variants: pc(140) },
  { name: "Loaded Pizza", nameHi: "लोडेड पिज़्ज़ा", image: "veg-loaded-pizza", variants: pc(150) },
  { name: "Double Cheese Pizza", nameHi: "डबल चीज़ पिज़्ज़ा", image: "restaurants/cheese-pizza", variants: pc(150) },
  { name: "Extra Cheese", nameHi: "एक्स्ट्रा चीज़", image: "restaurants/extra-cheese", variants: one(50, "1 add-on", "pc") },
  { name: "Orchha Kitchen Special Pav Bhaji", nameHi: "ओरछा किचन स्पेशल पाव भाजी", image: "restaurants/pav-bhaji", variants: one(70) },

  // Sandwich / Roll
  { name: "Grilled Veg Sandwich", nameHi: "ग्रिल्ड वेज सैंडविच", image: "grilled-sandwich", variants: pc(50) },
  { name: "Plain Butter Sandwich", nameHi: "प्लेन बटर सैंडविच", image: "veg-sandwich", variants: pc(40) },
  { name: "Grilled Cheese Sandwich", nameHi: "ग्रिल्ड चीज़ सैंडविच", image: "restaurants/cheese-sandwich", variants: pc(70) },
  { name: "Grilled Paneer Sandwich", nameHi: "ग्रिल्ड पनीर सैंडविच", image: "restaurants/paneer-sandwich", variants: pc(60) },
  { name: "Spring Roll", nameHi: "स्प्रिंग रोल", image: "spring-rolls", variants: one(60, "1 plate") },
  { name: "Chinese Corn Roll", nameHi: "चाइनीज़ कॉर्न रोल", image: "restaurants/corn-roll", variants: one(70) },
  { name: "Orchha Kitchen Special Roll", nameHi: "ओरछा किचन स्पेशल रोल", image: "restaurants/veg-roll", variants: pc(100) },
  { name: "Potato Roll", nameHi: "पोटैटो रोल", image: "restaurants/aloo-tikka-roll", variants: pc(50) },
  { name: "Vegetable Roll", nameHi: "वेजिटेबल रोल", image: "restaurants/veg-roll", variants: pc(50) },
  { name: "Paneer Tikka Roll", nameHi: "पनीर टिक्का रोल", image: "paneer-roll", variants: pc(70) },

  // Chinese
  { name: "Manchurian Gravy", nameHi: "मंचूरियन ग्रेवी", image: "gobi-manchurian", variants: hf(70, 110) },
  { name: "Manchurian Dry", nameHi: "मंचूरियन ड्राई", image: "restaurants/manchurian-dry", variants: hf(80, 130) },
  { name: "Chilli Paneer", nameHi: "चिल्ली पनीर", image: "chilli-paneer", variants: hf(100, 150) },
  { name: "Veg Noodle (Chowmein)", nameHi: "वेज नूडल", image: "veg-chowmein", variants: hf(50, 90) },
  { name: "Hakka Noodle", nameHi: "हक्का नूडल", image: "hakka-noodles", variants: hf(60, 90) },
  { name: "Shezwan Noodle", nameHi: "शेजवान नूडल", image: "restaurants/schezwan-noodles", variants: hf(60, 90) },
  { name: "Garlic Noodle", nameHi: "गारलिक नूडल", image: "hakka-noodles", variants: hf(60, 90) },
  { name: "Noodle with Manchurian Ball", nameHi: "नूडल विद मंचूरियन बॉल", image: "restaurants/noodles-manchurian", variants: hf(80, 120) },
  { name: "Singapuri Noodle", nameHi: "सिंगापुरी नूडल", image: "restaurants/singapore-noodles", variants: hf(70, 100) },
  { name: "Chilli Mushroom", nameHi: "चिल्ली मशरूम", image: "restaurants/kadai-mushroom", variants: hf(100, 140) },
  { name: "Veg Crispy Corn", nameHi: "वेज क्रिस्पी कॉर्न", image: "restaurants/crispy-corn", variants: hf(70, 120) },
  { name: "Chilli Potato", nameHi: "चिल्ली पोटैटो", image: "restaurants/chilli-potato", variants: hf(60, 90) },
  { name: "Honey Chilli Potato", nameHi: "हनी चिल्ली पोटैटो", image: "restaurants/honey-chilli-potato", variants: hf(60, 90) },
  { name: "French Fries", nameHi: "फ्रेंच फ्राइज", image: "french-fries", variants: hf(50, 70) },
  { name: "Fried Rice", nameHi: "फ्राइड राइस", image: "veg-fried-rice", variants: hf(70, 100) },
  { name: "Garlic Fry Rice", nameHi: "गारलिक फ्राइड राइस", image: "restaurants/garlic-fried-rice", variants: hf(70, 100) },
  { name: "Shezwan Fry Rice", nameHi: "शेजवान फ्राइड राइस", image: "restaurants/schezwan-fried-rice", variants: hf(70, 100) },
  { name: "Singapuri Fry Rice", nameHi: "सिंगापुरी फ्राइड राइस", image: "restaurants/singapore-fried-rice", variants: hf(70, 100) },
  { name: "Fry Rice with Manchurian Ball", nameHi: "फ्राइ राइस विद मंचूरियन बॉल", image: "restaurants/fried-rice-manchurian", variants: hf(80, 120) },

  // South Indian / Continental
  { name: "Masala Dosa", nameHi: "मसाला डोसा", image: "masala-dosa", variants: pc(70) },
  { name: "Paper Dosa", nameHi: "पेपर डोसा", image: "restaurants/paper-dosa", variants: pc(50) },
  { name: "Paneer Dosa", nameHi: "पनीर डोसा", image: "masala-dosa", variants: pc(90) },
  { name: "Onion Dosa", nameHi: "अनियन डोसा", image: "masala-dosa", variants: pc(70) },
  { name: "Onion Tomato Dosa", nameHi: "अनियन टोमेटो डोसा", image: "masala-dosa", variants: pc(70) },
  { name: "Orchha Kitchen Special Dosa", nameHi: "ओरछा किचन स्पेशल डोसा", image: "restaurants/special-dosa", variants: pc(100) },
  { name: "Idli Sambhar", nameHi: "इडली सांभर", image: "idli-sambar", variants: one(60, "2 pcs", "pcs") },
  { name: "White Sauce Pasta", nameHi: "व्हाइट सॉस पास्ता", image: "pasta-white", variants: hf(80, 120) },
  { name: "Pasta with Mushroom", nameHi: "पास्ता विद मशरूम", image: "restaurants/mushroom-pasta", variants: hf(90, 140) },
  { name: "Red Sauce Pasta", nameHi: "रेड सॉस पास्ता", image: "pasta-red", variants: hf(80, 120) },
  { name: "Baked Vegetable", nameHi: "बेक्ड वेजिटेबल", image: "restaurants/baked-vegetables", variants: hf(70, 100) },

  // Indian main course
  { name: "Matar Paneer", nameHi: "मटर पनीर", image: "restaurants/matar-paneer", variants: hf(80, 130) },
  { name: "Shahi Paneer", nameHi: "शाही पनीर", image: "shahi-paneer", variants: hf(100, 150) },
  { name: "Kadhai Paneer", nameHi: "कढ़ाई पनीर", image: "restaurants/kadai-paneer", variants: hf(100, 150) },
  { name: "Paneer Do Pyaza", nameHi: "पनीर दो प्याजा", image: "restaurants/paneer-do-pyaza", variants: hf(100, 150) },
  { name: "Paneer Butter Masala", nameHi: "पनीर बटर मसाला", image: "paneer-butter-masala", variants: hf(120, 160) },
  { name: "Palak Paneer", nameHi: "पालक पनीर", image: "restaurants/palak-paneer", variants: hf(90, 140) },
  { name: "Orchha Kitchen Special Paneer", nameHi: "ओरछा किचन स्पेशल पनीर", image: "restaurants/paneer-masala", variants: hf(120, 180) },
  { name: "Tawa Paneer Masala", nameHi: "तवा पनीर मसाला", image: "restaurants/paneer-masala", variants: hf(110, 150) },
  { name: "Paneer Lawabdar", nameHi: "पनीर लवाबदार", image: "restaurants/paneer-lababdar", variants: hf(110, 150) },
  { name: "Paneer Tikka", nameHi: "पनीर टिक्का", image: "restaurants/paneer-tikka", variants: hf(120, 170) },
  { name: "Kadhai Mushroom", nameHi: "कढ़ाई मशरूम", image: "restaurants/kadai-mushroom", variants: hf(120, 160) },
  { name: "Mushroom Matar Masala", nameHi: "मशरूम मटर मसाला", image: "restaurants/kadai-mushroom", variants: hf(120, 160) },
  { name: "Dum Malai Kofta", nameHi: "दम मलाई कोफ्ता", image: "restaurants/malai-kofta", variants: one(150) },
  { name: "Mix Veg", nameHi: "मिक्स वेज", image: "mix-veg-sabzi", variants: hf(70, 120) },
  { name: "Orchha Kitchen Special Mix Veg", nameHi: "ओरछा किचन स्पेशल मिक्स वेज", image: "mix-veg-sabzi", variants: hf(100, 160) },
  { name: "Ghee Dal Tadka", nameHi: "घी दाल तड़का", image: "restaurants/dal-tadka", variants: hf(80, 120) },
  { name: "Dal Makhani", nameHi: "दाल मखनी", image: "restaurants/dal-makhani", variants: hf(80, 120) },
  { name: "Zeera Aloo", nameHi: "जीरा आलू", image: "jeera-aloo", variants: one(60) },
  { name: "Seasonal Veg", nameHi: "सीज़नल वेज", image: "seasonal-sabzi", variants: one(70) },
  { name: "Began Bharta", nameHi: "बेगन भरता", image: "restaurants/baingan-bharta", variants: one(70) },
  { name: "Bhindi Masala", nameHi: "भिंडी मसाला", image: "restaurants/bhindi-masala", variants: one(80) },
  { name: "Chana Pindi", nameHi: "चना पिंडी", image: "restaurants/pindi-chana", variants: one(80) },
  { name: "Aloo Matar", nameHi: "आलू मटर", image: "restaurants/aloo-matar", variants: one(70) },
  { name: "Chana Masala", nameHi: "चना मसाला", image: "restaurants/aloo-chole", variants: hf(70, 100) },
  { name: "Chhole Paneer", nameHi: "छोले पनीर", image: "restaurants/chole-paneer", variants: hf(80, 130) },
  { name: "Paneer Bhurji", nameHi: "पनीर भुर्जी", image: "restaurants/paneer-bhurji", variants: hf(80, 140) },
  { name: "Dum Aaloo", nameHi: "दम आलू", image: "restaurants/dum-aloo", variants: hf(80, 140) },
  { name: "Kashmiri Dum Aaloo", nameHi: "कश्मीरी दम आलू", image: "restaurants/kashmiri-dum-aloo", variants: hf(100, 150) },

  // Tandoori / salad / raita / breads
  { name: "Paneer Tikka (Tandoori)", nameHi: "पनीर टिक्का तंदूरी", image: "restaurants/paneer-tikka", variants: one(150) },
  { name: "Paneer Haryali Tikka", nameHi: "पनीर हरियाली टिक्का", image: "restaurants/haryali-tikka", variants: one(150) },
  { name: "Paneer Tikka Achari", nameHi: "पनीर टिक्का अचारी", image: "restaurants/paneer-tikka", variants: one(150) },
  { name: "Veg Sea Kabab", nameHi: "वेज सी कबाब", image: "restaurants/veg-seekh", variants: one(140) },
  { name: "Veg Reshmi Kabab", nameHi: "वेज रेशमी कबाब", image: "restaurants/reshmi-kabab", variants: one(140) },
  { name: "Paneer Mushroom", nameHi: "पनीर मशरूम", image: "restaurants/paneer-mushroom", variants: one(150) },
  { name: "Malai Chaap", nameHi: "मलाई चाप", image: "restaurants/malai-chaap", variants: one(160) },
  { name: "Onion-Tomato Salad", nameHi: "अनियन-टोमेटो सलाद", image: "restaurants/onion-tomato-salad", variants: one(20, "1 plate") },
  { name: "Green Salad", nameHi: "ग्रीन सलाद", image: "restaurants/green-salad", variants: one(40) },
  { name: "Cucumber with Onion", nameHi: "खीरा प्याज", image: "restaurants/cucumber-onion", variants: one(30) },
  { name: "Plain Rayta", nameHi: "प्लेन रायता", image: "raita", variants: one(30, "1 bowl", "bowl") },
  { name: "Boondi Rayta", nameHi: "बूंदी रायता", image: "restaurants/boondi-raita", variants: one(40, "1 bowl", "bowl") },
  { name: "Veg Rayta", nameHi: "वेज रायता", image: "restaurants/veg-raita", variants: one(40, "1 bowl", "bowl") },
  { name: "Fruit Rayta", nameHi: "फ्रूट रायता", image: "restaurants/fruit-raita", variants: one(50, "1 bowl", "bowl") },
  { name: "Plain Naan", nameHi: "प्लेन नान", image: "restaurants/plain-naan", variants: pc(25) },
  { name: "Butter Naan", nameHi: "बटर नान", image: "butter-naan", variants: pc(30) },
  { name: "Garlic Naan", nameHi: "गारलिक नान", image: "restaurants/garlic-naan", variants: pc(30) },
  { name: "Aloo Naan", nameHi: "आलू नान", image: "restaurants/aloo-naan", variants: pc(30) },
  { name: "Stuff Kulcha", nameHi: "स्टफ कुलचा", image: "restaurants/kulcha", variants: pc(40) },
  { name: "Paneer Stuff Naan", nameHi: "पनीर स्टफ नान", image: "restaurants/aloo-naan", variants: pc(50) },
  { name: "Laccha Parantha", nameHi: "लच्छा परांठा", image: "restaurants/lachha-paratha", variants: pc(30) },
  { name: "Amritsari Naan", nameHi: "अमृतसरी नान", image: "restaurants/kulcha", variants: pc(40) },
  { name: "Kadhai Kulcha", nameHi: "कढ़ाई कुलचा", image: "restaurants/kulcha", variants: pc(50) },

  // Breakfast / pakoda / soup / tea
  { name: "Pudi Sabji", nameHi: "पूड़ी सब्जी", image: "restaurants/puri-sabzi", variants: one(70) },
  { name: "Chole Bhature", nameHi: "छोले भटूरे", image: "chole-bhature", variants: one(70) },
  { name: "Aloo Parantha (2)", nameHi: "आलू परांठा", image: "aloo-paratha", variants: one(50, "2 pcs", "pcs") },
  { name: "Pyaz Parantha (2)", nameHi: "प्याज परांठा", image: "dhaba-paratha", variants: one(50, "2 pcs", "pcs") },
  { name: "Paneer Parantha (2)", nameHi: "पनीर परांठा", image: "paneer-paratha", variants: one(70, "2 pcs", "pcs") },
  { name: "Mix Veg Parantha (2)", nameHi: "मिक्स वेज परांठा", image: "gobi-paratha", variants: one(60, "2 pcs", "pcs") },
  { name: "Poha", nameHi: "पोहा", image: "poha-plate", variants: one(40) },
  { name: "Paneer Pakoda", nameHi: "पनीर पकोड़ा", image: "restaurants/paneer-pakora", variants: one(80) },
  { name: "Veg Pakoda", nameHi: "वेज पकोड़ा", image: "pakora", variants: one(60) },
  { name: "Pyaz Pakoda", nameHi: "प्याज पकोड़ा", image: "restaurants/onion-pakora", variants: one(60) },
  { name: "Aaloo Pakoda", nameHi: "आलू पकोड़ा", image: "restaurants/aloo-pakora", variants: one(60) },
  { name: "Bread Pakoda (2)", nameHi: "ब्रेड पकोड़ा", image: "restaurants/bread-pakora", variants: one(60, "2 pcs", "pcs") },
  { name: "Pav Bhaji", nameHi: "पाव भाजी", image: "restaurants/pav-bhaji", variants: one(70) },
  { name: "Tea", nameHi: "चाय", image: "masala-chai", variants: one(15, "1 cup", "cup") },
  { name: "Green Tea", nameHi: "ग्रीन टी", image: "restaurants/green-tea", variants: one(20, "1 cup", "cup") },
  { name: "Lemon Tea", nameHi: "लेमन टी", image: "lemon-tea", variants: one(20, "1 cup", "cup") },
  { name: "Hot Coffee", nameHi: "हॉट कॉफी", image: "restaurants/hot-coffee", variants: one(20, "1 cup", "cup") },
  { name: "Cold Coffee", nameHi: "कोल्ड कॉफी", image: "cold-coffee", tax: 1800, variants: one(50, "1 glass", "glass") },
  { name: "Cold Coffee with Ice Cream", nameHi: "कोल्ड कॉफी विद आइसक्रीम", tax: 1800, image: "restaurants/affogato", variants: one(70, "1 glass", "glass") },
  { name: "Tomato Soup", nameHi: "टोमेटो सूप", image: "restaurants/tomato-soup", variants: one(50, "1 bowl", "bowl") },
  { name: "Veg Hot Soup", nameHi: "वेज हॉट सूप", image: "restaurants/veg-soup", variants: one(50, "1 bowl", "bowl") },
  { name: "Manchow Soup", nameHi: "मनचाऊ सूप", image: "restaurants/manchow-soup", variants: one(50, "1 bowl", "bowl") },
  { name: "Hot & Sour Soup", nameHi: "हॉट एण्ड सौर सूप", image: "restaurants/hot-sour-soup", variants: one(60, "1 bowl", "bowl") },
  { name: "Veg Clear Soup", nameHi: "वेज क्लीयर सूप", image: "restaurants/clear-soup", variants: one(50, "1 bowl", "bowl") },
  { name: "Sweet Corn Soup", nameHi: "स्वीट कॉर्न सूप", image: "restaurants/sweet-corn-soup", variants: one(60, "1 bowl", "bowl") },

  // Breads / rice / thali / sides
  { name: "Tandoori Roti", nameHi: "तंदूरी रोटी", image: "tandoori-roti", variants: pc(10) },
  { name: "Tandoori Butter Roti", nameHi: "तंदूरी बटर रोटी", image: "restaurants/butter-tandoori-roti", variants: pc(12) },
  { name: "Tawa Roti", nameHi: "तवा रोटी", image: "tawa-roti", variants: pc(8) },
  { name: "Tawa Butter Roti", nameHi: "तवा बटर रोटी", image: "butter-tawa-roti", variants: pc(10) },
  { name: "Missi Roti", nameHi: "मिस्सी रोटी", image: "missi-roti", variants: pc(25) },
  { name: "Veg Dum Biryani", nameHi: "वेज दम बिरयानी", image: "veg-biryani", variants: hf(40, 70) },
  { name: "Veg Soya Biryani", nameHi: "वेज सोया बिरयानी", image: "veg-biryani", variants: hf(40, 70) },
  { name: "Plain Rice", nameHi: "प्लेन राइस", image: "plain-rice", variants: hf(40, 60) },
  { name: "Jeera Rice", nameHi: "जीरा राइस", image: "jeera-rice", variants: hf(50, 70) },
  { name: "Matar Pulao", nameHi: "मटर पुलाव", image: "restaurants/veg-pulao", variants: hf(70, 100) },
  { name: "Veg Pulao", nameHi: "वेज पुलाव", image: "restaurants/veg-pulao", variants: hf(80, 120) },
  { name: "Papad Plain", nameHi: "पापड़ प्लेन", image: "papad", variants: pc(10) },
  { name: "Papad Masala", nameHi: "पापड़ मसाला", image: "restaurants/masala-papad", variants: pc(30) },
  { name: "Normal Thali", nameHi: "सादा थाली", image: "veg-thali", variants: one(100, "1 thali") },
  { name: "Special Thali", nameHi: "स्पेशल थाली", image: "bundeli-thali", variants: one(120, "1 thali") },
  { name: "Pyaz Utpam", nameHi: "प्याज उत्पम", image: "restaurants/uttapam", variants: one(60) },
  { name: "Capsicum Utpam", nameHi: "कैप्सिकम उत्पम", image: "restaurants/capsicum-uttapam", variants: one(60) },
  { name: "Corn Utpam", nameHi: "कॉर्न उत्पम", image: "restaurants/capsicum-uttapam", variants: one(70) },
  { name: "Mix Veg Utpam", nameHi: "मिक्स वेज उत्पम", image: "restaurants/capsicum-uttapam", variants: one(70) },
  { name: "Paneer Utpam", nameHi: "पनीर उत्पम", image: "restaurants/capsicum-uttapam", variants: one(90) },
  { name: "Gulab Jamun", nameHi: "गुलाब जामुन", image: "gulab-jamun", variants: one(20, "2 pcs", "pcs") },
  { name: "Sweet Lemon Water", nameHi: "स्वीट लेमन वाटर", image: "nimbu-pani", variants: one(20, "1 glass", "glass") },

  // Shakes & lassi
  { name: "Sweet Lassi", nameHi: "स्वीट लस्सी", image: "sweet-lassi", variants: one(30, "1 glass", "glass") },
  { name: "Mango Lassi", nameHi: "मैंगो लस्सी", image: "restaurants/mango-lassi", variants: one(40, "1 glass", "glass") },
  { name: "Chocolate Shake", nameHi: "चॉकलेट शेक", image: "chocolate-shake", tax: 1800, variants: one(50, "1 glass", "glass") },
  { name: "Strawberry Shake", nameHi: "स्ट्रॉबेरी शेक", tax: 1800, image: "restaurants/strawberry-shake", variants: one(50, "1 glass", "glass") },
  { name: "Vanilla Shake", nameHi: "वनीला शेक", tax: 1800, image: "restaurants/vanilla-shake", variants: one(50, "1 glass", "glass") },
  { name: "Kesar Pista Shake", nameHi: "केसर पिस्ता शेक", tax: 1800, image: "restaurants/vanilla-shake", variants: one(60, "1 glass", "glass") },
  { name: "Butter Scotch Shake", nameHi: "बटर स्कॉच शेक", tax: 1800, image: "restaurants/ice-cream-shake", variants: one(50, "1 glass", "glass") },
  { name: "Mango Shake", nameHi: "मैंगो शेक", tax: 1800, image: "restaurants/mango-shake", variants: one(40, "1 glass", "glass") },
  { name: "Banana Shake", nameHi: "बनाना शेक", tax: 1800, image: "restaurants/banana-shake", variants: one(40, "1 glass", "glass") },
  { name: "Pineapple Shake", nameHi: "पाइनएप्पल शेक", tax: 1800, image: "restaurants/pineapple-shake", variants: one(60, "1 glass", "glass") },
  { name: "Shake with Ice Cream", nameHi: "शेक विद आइसक्रीम", tax: 1800, image: "restaurants/ice-cream-shake", variants: one(20, "extra", "pc") },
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

    const { retireRemovedCategories } = await import("./retire-removed-categories");
    await retireRemovedCategories(db);

    const orchhaCount = await db.product.count({ where: { shopId: orchha.id, active: true, adminDisabled: false } });
    console.log(`Orchha Kitchen menu: ${orchhaCount} dishes`);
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

/**
 * Expands every grocery aisle with a fuller Niwari kirana range (illustrative demo prices).
 * Safe to re-run — upserts by shop + product name.
 *
 * Usage: npx tsx prisma/expand-all-categories.ts
 */
import { existsSync } from "fs";
import { isRemovedShop } from "../src/lib/removed-shops";
import { join } from "path";
import { PrismaClient } from "@prisma/client";

if (process.env.NODE_ENV === "production" && process.env.ALLOW_TEST_PROVIDERS !== "true") {
  console.error("expand-all-categories is disabled in production");
  process.exit(1);
}

const db = new PrismaClient();

type P = {
  name: string;
  nameHi: string;
  cat: string;
  brand?: string;
  tags?: string[];
  tax?: number;
  veg?: boolean;
  variants: [string, string, number, number | null, number][];
};

const IMAGES: Record<string, string> = {
  Chole: "chole",
  Sabudana: "sabudana",
  "Black Pepper": "black-pepper",
  "Ragi Flour": "ragi-flour",
  Oats: "oats",
  Seviyan: "seviyan",
  "Dry Coconut": "dry-coconut",
  Honey: "honey",
  "Sesame Oil": "sesame-oil",
  "Whole Red Chilli": "whole-red-chilli",
  "Bay Leaves": "tej-patta",
  Cloves: "laung",
  "Green Cardamom": "elaichi",
  "Cinnamon Sticks": "dalchini",
  "Cheese Slices": "cheese-slices",
  Chaas: "chaas",
  "Mango Yogurt": "flavoured-yogurt",
  "Tomato Ketchup": "tomato-ketchup",
  "Peanut Butter": "peanut-butter",
  Popcorn: "popcorn",
  "Roasted Peanuts": "roasted-peanuts",
  Papad: "papad",
  "Mango Pickle": "mango-pickle",
  "Coconut Water": "coconut-water",
  Buttermilk: "amul-buttermilk",
  "Orange Juice": "orange-juice",
  "Energy Drink": "energy-drink",
  Rasmalai: "rasmalai",
  "Kaju Katli": "kaju-katli",
  "Soan Papdi": "soan-papdi",
  "Motichoor Ladoo": "motichoor-ladoo",
  Deodorant: "deo-spray",
  "Hair Serum": "hair-serum",
  "Face Wash": "face-wash",
  "Scrub Sponge": "scrub-sponge",
  "Liquid Detergent": "liquid-detergent",
  "Aluminium Foil": "aluminium-foil",
  "Cling Wrap": "cling-wrap",
  "School Bag": "school-bag",
  Highlighter: "highlighter",
  "Colour Pencils": "color-pencils",
  Muffin: "muffin",
  Khari: "khari",
  Multivitamin: "multivitamin",
  "Cough Syrup": "cough-syrup",
  "Antiseptic Cream": "antiseptic-cream",
  "Idli Rava": "idli-rava",
  "Broken Wheat (Dalia)": "daliya",
  "Corn Flakes": "corn-flakes",
  "Wheat Daliya": "daliya",
  "Black Chana": "black-chana",
  "Green Moong Whole": "green-moong",
  "Bajra Flour": "bajra-flour",
  "Jowar Flour": "jowar-flour",
  "Rice Flour": "rice-flour",
  "Corn Flour": "corn-flour",
  "Rock Salt": "rock-salt",
  "Chaat Masala": "chaat-masala",
  "Sambar Masala": "sambar-masala",
  "Pav Bhaji Masala": "pav-bhaji-masala",
  "Chicken Masala": "chicken-masala",
  "Meat Masala": "meat-masala",
  "Kasuri Methi": "kasuri-methi",
  "Fennel Seeds": "saunf",
  "Fenugreek Seeds": "methi-dana",
  Ajwain: "ajwain",
  "Soya Chunks": "soya-chunks",
  Tofu: "tofu",
  "Processed Cheese": "processed-cheese",
  "Full Cream Milk": "full-cream-milk",
  "Milk Powder": "milk-powder",
  "Hide & Seek": "hide-seek",
  "Bourbon Biscuits": "bourbon",
  "Oregano Seasoning": "oregano",
  "Schezwan Chutney": "schezwan",
  "Instant Noodles Cup": "cup-noodles",
  "Yippee Noodles": "yippee",
  "Bingo Mad Angles": "bingo-chips",
  "Too Yumm Chips": "too-yumm",
  "Haldiram's Sev": "sev",
  "Navratan Mixture": "navratan",
  "Coca-Cola": "coca-cola",
  Pepsi: "pepsi",
  Maaza: "maaza",
  Appy: "appy",
  "Real Mixed Fruit Juice": "mixed-juice",
  "Tang Orange": "tang",
  Horlicks: "horlicks",
  Complan: "complan",
  "Mineral Water 500ml": "water-500",
  "Soda Water": "soda-water",
  Kalakand: "kalakand",
  "Milk Cake": "milk-cake",
  "Coconut Barfi": "coconut-barfi",
  "Boondi Ladoo": "boondi-ladoo",
  "Mysore Pak": "mysore-pak",
  Shrikhand: "shrikhand",
  "Dry Fruit Mix": "dry-fruit-mix",
  Conditioner: "conditioner",
  "Shaving Cream": "shaving-cream",
  Razor: "razor",
  "Cotton Buds": "cotton-buds",
  "Baby Powder": "baby-powder",
  "Lip Balm": "lip-balm",
  "Nail Cutter": "nail-cutter",
  "Washing Bar Soap": "washing-soap",
  "Fabric Conditioner": "fabric-conditioner",
  "Glass Cleaner": "glass-cleaner",
  "Dish Scrub Pad": "scrub-pad",
  "Dustbin Small": "dustbin",
  "Mop Refill": "mop-refill",
  "Candle Pack": "candles",
  "Battery AA": "battery-aa",
  "Marker Pen": "marker-pen",
  Stapler: "stapler",
  "Stapler Pins": "stapler-pins",
  "Sketch Pens": "sketch-pens",
  "White Board Marker": "whiteboard-marker",
  "File Folder": "file-folder",
  "Chart Paper": "chart-paper",
  "Fevi Stick Jumbo": "fevi-jumbo",
  Croissant: "croissant",
  Donut: "donut",
  "Fruit Cake": "fruit-cake",
  "Bread Stick": "bread-stick",
  "Tea Cake Slice": "tea-cake",
  Betadine: "betadine",
  "Iodex Balm": "iodex",
  "Eno Sachet": "eno",
  "Vicks Inhaler": "vicks-inhaler",
  "Dettol Soap": "dettol-soap",
  "Hot Water Bag": "hot-water-bag",
  "Elastic Bandage": "elastic-bandage",
  Watermelon: "watermelon",
  Pineapple: "pineapple",
  Chickoo: "chickoo",
  Kiwi: "kiwi",
  Muskmelon: "muskmelon",
};

const imageFor = (name: string) => {
  const stem = IMAGES[name];
  if (!stem) return undefined;
  const root = join(process.cwd(), "public", "images", "products");
  for (const ext of ["webp", "jpg", "png"]) {
    if (existsSync(join(root, `${stem}.${ext}`))) return `/images/products/${stem}.${ext}`;
  }
  // Don't invent a path — missing files would render as broken <img>s.
  return undefined;
};

/** Extra SKUs keyed by shop slug — illustrative demo catalogue only. */
export const EXTRAS: Record<string, P[]> = {
  "laxmi-supermart": [
    // Staples
    { name: "Chole", nameHi: "छोले", cat: "grocery-staples", tags: ["chole", "kabuli"], variants: [["1 kg", "kg", 12000, 14000, 25]] },
    { name: "Black Chana", nameHi: "काला चना", cat: "grocery-staples", tags: ["chana", "kala chana"], variants: [["1 kg", "kg", 9000, 10500, 25]] },
    { name: "Green Moong Whole", nameHi: "साबुत मूंग", cat: "grocery-staples", tags: ["moong", "sabut"], variants: [["1 kg", "kg", 13000, 14500, 20]] },
    { name: "Broken Wheat (Dalia)", nameHi: "दलिया", cat: "grocery-staples", tags: ["dalia", "lapsi"], variants: [["500 g", "g", 4500, 5000, 30]] },
    { name: "Idli Rava", nameHi: "इडली रवा", cat: "grocery-staples", tags: ["idli", "rava"], variants: [["1 kg", "kg", 6000, 7000, 25]] },
    { name: "Rice Flour", nameHi: "चावल का आटा", cat: "grocery-staples", tags: ["rice flour"], variants: [["500 g", "g", 4000, 4500, 25]] },
    { name: "Corn Flour", nameHi: "कॉर्न फ्लोर", cat: "grocery-staples", tags: ["cornflour"], tax: 500, variants: [["100 g", "g", 2500, 3000, 30]] },
    { name: "Ragi Flour", nameHi: "रागी आटा", cat: "grocery-staples", tags: ["ragi", "nachni"], variants: [["500 g", "g", 5500, 6500, 20]] },
    { name: "Bajra Flour", nameHi: "बाजरा आटा", cat: "grocery-staples", tags: ["bajra"], variants: [["1 kg", "kg", 5000, 6000, 20]] },
    { name: "Jowar Flour", nameHi: "ज्वार आटा", cat: "grocery-staples", tags: ["jowar"], variants: [["1 kg", "kg", 5500, 6500, 20]] },
    { name: "Oats", nameHi: "ओट्स", cat: "grocery-staples", brand: "Quaker", tags: ["oats"], tax: 500, variants: [["400 g", "g", 12000, 14000, 20]] },
    { name: "Seviyan", nameHi: "सेवई", cat: "grocery-staples", tags: ["seviyan", "vermicelli"], tax: 500, variants: [["200 g", "g", 3500, 4000, 30]] },
    { name: "Soya Chunks", nameHi: "सोया चंक्स", cat: "grocery-staples", brand: "Nutrela", tags: ["soya"], tax: 500, variants: [["200 g", "g", 5500, 6500, 25]] },
    { name: "Dry Coconut", nameHi: "सूखा नारियल", cat: "grocery-staples", tags: ["copra", "nariyal"], variants: [["200 g", "g", 6000, 7000, 20]] },
    { name: "Honey", nameHi: "शहद", cat: "grocery-staples", brand: "Dabur", tags: ["shahad", "honey"], tax: 500, variants: [["250 g", "g", 14500, 16500, 15]] },
    { name: "Corn Flakes", nameHi: "कॉर्न फ्लेक्स", cat: "grocery-staples", brand: "Kellogg's", tags: ["cereal"], tax: 1800, variants: [["475 g", "g", 18500, 21000, 15]] },
    // Oil & masala
    { name: "Sesame Oil", nameHi: "तिल का तेल", cat: "oil-masala", tags: ["til", "sesame"], tax: 500, variants: [["500 ml", "ml", 18000, 20000, 15]] },
    { name: "Whole Red Chilli", nameHi: "साबुत लाल मिर्च", cat: "oil-masala", tags: ["lal mirch"], tax: 500, variants: [["200 g", "g", 7000, 8000, 25]] },
    { name: "Bay Leaves", nameHi: "तेज पत्ता", cat: "oil-masala", tags: ["tej patta"], tax: 500, variants: [["50 g", "g", 3500, 4000, 25]] },
    { name: "Cloves", nameHi: "लौंग", cat: "oil-masala", tags: ["laung"], tax: 500, variants: [["50 g", "g", 9000, 10000, 20]] },
    { name: "Green Cardamom", nameHi: "हरी इलायची", cat: "oil-masala", tags: ["elaichi"], tax: 500, variants: [["50 g", "g", 18000, 20000, 15]] },
    { name: "Cinnamon Sticks", nameHi: "दालचीनी", cat: "oil-masala", tags: ["dalchini"], tax: 500, variants: [["50 g", "g", 7000, 8000, 20]] },
    { name: "Chaat Masala", nameHi: "चाट मसाला", cat: "oil-masala", brand: "Everest", tags: ["chaat"], tax: 500, variants: [["100 g", "g", 5500, 6500, 25]] },
    { name: "Sambar Masala", nameHi: "सांभर मसाला", cat: "oil-masala", brand: "Everest", tags: ["sambar"], tax: 500, variants: [["100 g", "g", 6000, 7000, 20]] },
    { name: "Pav Bhaji Masala", nameHi: "पाव भाजी मसाला", cat: "oil-masala", brand: "Everest", tags: ["pav bhaji"], tax: 500, variants: [["100 g", "g", 6000, 7000, 20]] },
    { name: "Kasuri Methi", nameHi: "कसूरी मेथी", cat: "oil-masala", tags: ["kasuri methi"], tax: 500, variants: [["50 g", "g", 4500, 5000, 25]] },
    { name: "Fennel Seeds", nameHi: "सौंफ", cat: "oil-masala", tags: ["saunf"], tax: 500, variants: [["100 g", "g", 5000, 5500, 25]] },
    { name: "Fenugreek Seeds", nameHi: "मेथी दाना", cat: "oil-masala", tags: ["methi dana"], tax: 500, variants: [["100 g", "g", 3500, 4000, 25]] },
    { name: "Ajwain", nameHi: "अजवाइन", cat: "oil-masala", tags: ["ajwain"], tax: 500, variants: [["100 g", "g", 4500, 5000, 25]] },
    { name: "Rock Salt", nameHi: "सेंधा नमक", cat: "oil-masala", tags: ["sendha namak"], variants: [["1 kg", "kg", 4000, 4500, 30]] },
    { name: "Mango Pickle", nameHi: "आम का अचार", cat: "oil-masala", tags: ["achar", "pickle"], tax: 1200, variants: [["400 g", "g", 12000, 14000, 20]] },
    { name: "Tomato Ketchup", nameHi: "टमाटर केचप", cat: "oil-masala", brand: "Kissan", tags: ["ketchup"], tax: 1200, variants: [["500 g", "g", 11000, 12500, 25]] },
    // Dairy
    { name: "Full Cream Milk", nameHi: "फुल क्रीम दूध", cat: "dairy-bread", brand: "Amul", tags: ["doodh"], variants: [["1 L", "L", 6400, 6400, 30]] },
    { name: "Cheese Slices", nameHi: "चीज़ स्लाइस", cat: "dairy-bread", brand: "Amul", tags: ["cheese"], tax: 1200, variants: [["Pack of 5", "pack", 8500, 9500, 20]] },
    { name: "Chaas", nameHi: "छाछ", cat: "dairy-bread", brand: "Amul", tags: ["chaas", "buttermilk"], variants: [["200 ml", "ml", 1500, 1500, 40]] },
    { name: "Mango Yogurt", nameHi: "आम दही", cat: "dairy-bread", brand: "Epigamia", tags: ["yogurt", "dahi"], tax: 500, variants: [["90 g", "g", 4000, 4500, 25]] },
    { name: "Milk Powder", nameHi: "मिल्क पाउडर", cat: "dairy-bread", brand: "Amul", tags: ["milk powder"], tax: 500, variants: [["500 g", "g", 22000, 24000, 12]] },
    { name: "Tofu", nameHi: "टोफू", cat: "dairy-bread", tags: ["tofu"], variants: [["200 g", "g", 7000, 8000, 15]] },
    // Snacks
    { name: "Papad", nameHi: "पापड़", cat: "snacks", brand: "Lijjat", tags: ["papad"], tax: 500, variants: [["200 g", "g", 6500, 7500, 30]] },
    { name: "Roasted Peanuts", nameHi: "भुनी मूंगफली", cat: "snacks", tags: ["moongphali"], tax: 500, variants: [["250 g", "g", 7000, 8000, 25]] },
    { name: "Popcorn", nameHi: "पॉपकॉर्न", cat: "snacks", tags: ["popcorn"], tax: 1200, variants: [["100 g", "g", 4500, 5000, 25]] },
    { name: "Peanut Butter", nameHi: "पीनट बटर", cat: "snacks", brand: "Pintola", tags: ["peanut butter"], tax: 1200, variants: [["350 g", "g", 22000, 25000, 15]] },
    { name: "Yippee Noodles", nameHi: "यिप्पी नूडल्स", cat: "snacks", brand: "Sunfeast", tags: ["noodles"], tax: 1800, variants: [["Pack of 4", "pack", 4800, 5600, 35]] },
    { name: "Bingo Mad Angles", nameHi: "बिंगो", cat: "snacks", brand: "Bingo", tags: ["chips"], tax: 1200, variants: [["66 g", "g", 2000, 2000, 40]] },
    { name: "Bourbon Biscuits", nameHi: "बॉर्बन", cat: "snacks", brand: "Britannia", tags: ["biscuit"], tax: 1800, variants: [["120 g", "g", 3000, 3500, 35]] },
    { name: "Hide & Seek", nameHi: "हाइड एंड सीक", cat: "snacks", brand: "Parle", tags: ["biscuit", "cookie"], tax: 1800, variants: [["120 g", "g", 3000, 3500, 35]] },
    { name: "Haldiram's Sev", nameHi: "सेव", cat: "snacks", brand: "Haldiram's", tags: ["sev", "namkeen"], tax: 1200, variants: [["400 g", "g", 10000, 11000, 20]] },
    { name: "Schezwan Chutney", nameHi: "शेजवान चटनी", cat: "snacks", brand: "Ching's", tags: ["schezwan"], tax: 1200, variants: [["250 g", "g", 8500, 9500, 20]] },
    // Beverages
    { name: "Coconut Water", nameHi: "नारियल पानी", cat: "beverages", tags: ["nariyal pani"], tax: 1200, variants: [["200 ml", "ml", 3500, 4000, 30]] },
    { name: "Buttermilk", nameHi: "बटरमिल्क", cat: "beverages", brand: "Amul", tags: ["chaas"], variants: [["1 L", "L", 5500, 5500, 20]] },
    { name: "Orange Juice", nameHi: "संतरे का जूस", cat: "beverages", brand: "Real", tags: ["juice"], tax: 1200, variants: [["1 L", "L", 11000, 12500, 20]] },
    { name: "Maaza", nameHi: "माज़ा", cat: "beverages", brand: "Coca-Cola", tags: ["mango"], tax: 1200, variants: [["1.2 L", "L", 7500, 8000, 25]] },
    { name: "Coca-Cola", nameHi: "कोका कोला", cat: "beverages", brand: "Coca-Cola", tags: ["cold drink"], tax: 2800, variants: [["750 ml", "ml", 4000, 4000, 30]] },
    { name: "Pepsi", nameHi: "पेप्सी", cat: "beverages", brand: "Pepsi", tags: ["cold drink"], tax: 2800, variants: [["750 ml", "ml", 4000, 4000, 30]] },
    { name: "Energy Drink", nameHi: "एनर्जी ड्रिंक", cat: "beverages", brand: "Monster", tags: ["energy"], tax: 2800, variants: [["350 ml", "ml", 12500, 12500, 20]] },
    { name: "Horlicks", nameHi: "हॉर्लिक्स", cat: "beverages", brand: "Horlicks", tags: ["health drink"], tax: 1800, variants: [["500 g", "g", 26500, 29000, 12]] },
    { name: "Tang Orange", nameHi: "टैंग", cat: "beverages", brand: "Tang", tags: ["tang", "juice powder"], tax: 1800, variants: [["500 g", "g", 14500, 16000, 15]] },
    { name: "Mineral Water 500ml", nameHi: "मिनरल वॉटर", cat: "beverages", brand: "Bisleri", tags: ["water"], tax: 1800, variants: [["500 ml", "ml", 1000, 1000, 60]] },
    // Household
    { name: "Liquid Detergent", nameHi: "लिक्विड डिटर्जेंट", cat: "household", brand: "Surf Excel", tags: ["detergent"], tax: 1800, variants: [["1 L", "L", 22000, 25000, 15]] },
    { name: "Aluminium Foil", nameHi: "एल्युमिनियम फॉइल", cat: "household", tags: ["foil"], tax: 1800, variants: [["1 roll", "roll", 9000, 10000, 20]] },
    { name: "Cling Wrap", nameHi: "क्लिंग रैप", cat: "household", tags: ["cling"], tax: 1800, variants: [["1 roll", "roll", 7000, 8000, 20]] },
    { name: "Scrub Sponge", nameHi: "स्क्रब स्पंज", cat: "household", tags: ["sponge"], tax: 1800, variants: [["Pack of 3", "pack", 4500, 5000, 30]] },
    { name: "Fabric Conditioner", nameHi: "फैब्रिक कंडीशनर", cat: "household", brand: "Comfort", tags: ["softener"], tax: 1800, variants: [["860 ml", "ml", 22000, 25000, 12]] },
    { name: "Glass Cleaner", nameHi: "ग्लास क्लीनर", cat: "household", brand: "Colin", tags: ["colin"], tax: 1800, variants: [["500 ml", "ml", 9500, 11000, 20]] },
    { name: "Washing Bar Soap", nameHi: "धोने का साबुन", cat: "household", brand: "Rin", tags: ["washing soap"], tax: 1800, variants: [["Pack of 4", "pack", 6000, 7000, 30]] },
    { name: "Battery AA", nameHi: "बैटरी AA", cat: "household", brand: "Duracell", tags: ["battery"], tax: 1800, variants: [["Pack of 4", "pack", 12000, 14000, 25]] },
    { name: "Candle Pack", nameHi: "मोमबत्ती", cat: "household", tags: ["candle"], tax: 1800, variants: [["Pack of 6", "pack", 4000, 4500, 30]] },
    // Bakery
    { name: "Khari", nameHi: "खारी", cat: "bakery", tags: ["khari", "puff"], tax: 500, variants: [["200 g", "g", 5000, 5500, 25]] },
    { name: "Muffin", nameHi: "मफिन", cat: "bakery", tags: ["muffin"], tax: 1800, variants: [["Pack of 2", "pack", 6000, 7000, 20]] },
    { name: "Croissant", nameHi: "क्रॉइसॉन्ट", cat: "bakery", tags: ["croissant"], tax: 1800, variants: [["1 pc", "pc", 4500, null, 20]] },
    { name: "Donut", nameHi: "डोनट", cat: "bakery", tags: ["donut"], tax: 1800, variants: [["1 pc", "pc", 5000, null, 20]] },
    // Extra produce
    { name: "Watermelon", nameHi: "तरबूज", cat: "fruits", tags: ["tarbuj"], variants: [["1 pc", "pc", 6000, null, 15]] },
    { name: "Pineapple", nameHi: "अनानास", cat: "fruits", tags: ["ananas"], variants: [["1 pc", "pc", 7000, null, 15]] },
    { name: "Chickoo", nameHi: "चीकू", cat: "fruits", tags: ["chikoo", "sapota"], variants: [["1 kg", "kg", 8000, null, 20]] },
    { name: "Muskmelon", nameHi: "खरबूजा", cat: "fruits", tags: ["kharbooja"], variants: [["1 pc", "pc", 5000, null, 15]] },
  ],
  "ramraja-super-mart": [
    { name: "Wheat Daliya", nameHi: "गेहूं दलिया", cat: "grocery-staples", tags: ["daliya"], variants: [["500 g", "g", 4000, 4500, 25]] },
    { name: "Chicken Masala", nameHi: "चिकन मसाला", cat: "oil-masala", brand: "Everest", tags: ["chicken masala"], tax: 500, variants: [["100 g", "g", 7000, 8000, 20]] },
    { name: "Meat Masala", nameHi: "मीट मसाला", cat: "oil-masala", brand: "Everest", tags: ["meat masala"], tax: 500, variants: [["100 g", "g", 7000, 8000, 20]] },
    { name: "Oregano Seasoning", nameHi: "ओरेगैनो", cat: "oil-masala", brand: "Keya", tags: ["oregano"], tax: 500, variants: [["20 g", "g", 4500, 5000, 25]] },
    { name: "Processed Cheese", nameHi: "प्रोसेस्ड चीज़", cat: "dairy-bread", brand: "Amul", tags: ["cheese"], tax: 1200, variants: [["200 g", "g", 11000, 12000, 15]] },
    { name: "Navratan Mixture", nameHi: "नवरत्न मिक्सचर", cat: "snacks", brand: "Haldiram's", tags: ["mixture"], tax: 1200, variants: [["400 g", "g", 11000, 12000, 20]] },
    { name: "Too Yumm Chips", nameHi: "टू यम", cat: "snacks", brand: "Too Yumm", tags: ["chips", "baked"], tax: 1200, variants: [["70 g", "g", 3000, 3500, 30]] },
    { name: "Instant Noodles Cup", nameHi: "कप नूडल्स", cat: "snacks", brand: "Maggi", tags: ["cup noodles"], tax: 1800, variants: [["1 cup", "cup", 5000, 5500, 30]] },
    { name: "Appy", nameHi: "ऐपी", cat: "beverages", brand: "Parle Agro", tags: ["apple drink"], tax: 1200, variants: [["1 L", "L", 7000, 7500, 25]] },
    { name: "Real Mixed Fruit Juice", nameHi: "मिक्स्ड फ्रूट जूस", cat: "beverages", brand: "Real", tags: ["juice"], tax: 1200, variants: [["1 L", "L", 11500, 13000, 20]] },
    { name: "Complan", nameHi: "कॉम्प्लान", cat: "beverages", brand: "Complan", tags: ["health drink"], tax: 1800, variants: [["500 g", "g", 28000, 31000, 12]] },
    { name: "Soda Water", nameHi: "सोडा वॉटर", cat: "beverages", brand: "Kinley", tags: ["soda"], tax: 2800, variants: [["750 ml", "ml", 2500, 2500, 30]] },
    { name: "Dustbin Small", nameHi: "छोटा डस्टबिन", cat: "household", tags: ["dustbin"], tax: 1800, variants: [["1 pc", "pc", 15000, 18000, 15]] },
    { name: "Mop Refill", nameHi: "मॉप रिफिल", cat: "household", tags: ["mop"], tax: 1800, variants: [["1 pc", "pc", 8000, 9500, 20]] },
    { name: "Dish Scrub Pad", nameHi: "बर्तन स्क्रबर", cat: "household", tags: ["scrub"], tax: 1800, variants: [["Pack of 6", "pack", 3500, 4000, 30]] },
    { name: "Fruit Cake", nameHi: "फ्रूट केक", cat: "bakery", tags: ["fruit cake"], tax: 1800, variants: [["250 g", "g", 12000, 14000, 12]] },
    { name: "Bread Stick", nameHi: "ब्रेड स्टिक", cat: "bakery", tags: ["breadstick"], tax: 500, variants: [["150 g", "g", 4500, 5000, 20]] },
    { name: "Kiwi", nameHi: "कीवी", cat: "fruits", tags: ["kiwi"], variants: [["3 pcs", "pcs", 9000, null, 15]] },
  ],
  "rimjhim-general-store": [
    // Personal care
    { name: "Deodorant", nameHi: "डियोडोरेंट", cat: "personal-care", brand: "Nivea", tags: ["deo"], tax: 1800, variants: [["150 ml", "ml", 19900, 22500, 15]] },
    { name: "Face Wash", nameHi: "फेस वॉश", cat: "personal-care", brand: "Himalaya", tags: ["face wash"], tax: 1800, variants: [["100 ml", "ml", 13500, 15000, 20]] },
    { name: "Hair Serum", nameHi: "हेयर सीरम", cat: "personal-care", brand: "Livon", tags: ["serum"], tax: 1800, variants: [["50 ml", "ml", 14500, 16500, 15]] },
    { name: "Conditioner", nameHi: "कंडीशनर", cat: "personal-care", brand: "Dove", tags: ["conditioner"], tax: 1800, variants: [["180 ml", "ml", 16500, 18500, 15]] },
    { name: "Shaving Cream", nameHi: "शेविंग क्रीम", cat: "personal-care", brand: "Old Spice", tags: ["shaving"], tax: 1800, variants: [["70 g", "g", 8500, 9500, 20]] },
    { name: "Razor", nameHi: "रेज़र", cat: "personal-care", brand: "Gillette", tags: ["razor"], tax: 1800, variants: [["1 pc", "pc", 4500, 5500, 30]] },
    { name: "Cotton Buds", nameHi: "कॉटन बड्स", cat: "personal-care", tags: ["earbuds"], tax: 1200, variants: [["Pack of 100", "pack", 4500, 5000, 30]] },
    { name: "Baby Powder", nameHi: "बेबी पाउडर", cat: "personal-care", brand: "Johnson's", tags: ["baby powder"], tax: 1800, variants: [["100 g", "g", 8500, 9500, 20]] },
    { name: "Lip Balm", nameHi: "लिप बाम", cat: "personal-care", brand: "Nivea", tags: ["lip balm"], tax: 1800, variants: [["1 pc", "pc", 15000, 17000, 20]] },
    { name: "Nail Cutter", nameHi: "नेल कटर", cat: "personal-care", tags: ["nail cutter"], tax: 1800, variants: [["1 pc", "pc", 3500, 4000, 30]] },
    // Household extras
    // Stationery
    { name: "School Bag", nameHi: "स्कूल बैग", cat: "stationery", tags: ["bag"], tax: 1200, variants: [["1 pc", "pc", 45000, 55000, 10]] },
    { name: "Highlighter", nameHi: "हाइलाइटर", cat: "stationery", brand: "Camlin", tags: ["highlighter"], tax: 1800, variants: [["Pack of 3", "pack", 6000, 7000, 25]] },
    { name: "Colour Pencils", nameHi: "रंगीन पेंसिल", cat: "stationery", brand: "Camlin", tags: ["colours"], tax: 1200, variants: [["Pack of 12", "pack", 8000, 9000, 25]] },
    { name: "Sketch Pens", nameHi: "स्केच पेन", cat: "stationery", brand: "Camel", tags: ["sketch"], tax: 1200, variants: [["Pack of 12", "pack", 7000, 8000, 25]] },
    { name: "Marker Pen", nameHi: "मार्कर", cat: "stationery", brand: "Luxor", tags: ["marker"], tax: 1800, variants: [["1 pc", "pc", 2500, 3000, 40]] },
    { name: "Stapler", nameHi: "स्टेपलर", cat: "stationery", brand: "Kangaro", tags: ["stapler"], tax: 1800, variants: [["1 pc", "pc", 7500, 9000, 20]] },
    { name: "Stapler Pins", nameHi: "स्टेपलर पिन", cat: "stationery", tags: ["pins"], tax: 1800, variants: [["1 box", "box", 2000, 2500, 40]] },
    { name: "File Folder", nameHi: "फाइल फोल्डर", cat: "stationery", tags: ["file"], tax: 1200, variants: [["1 pc", "pc", 3500, 4000, 30]] },
    { name: "Chart Paper", nameHi: "चार्ट पेपर", cat: "stationery", tags: ["chart"], tax: 1200, variants: [["Pack of 10", "pack", 5000, 6000, 25]] },
    { name: "Fevi Stick Jumbo", nameHi: "फेवी स्टिक", cat: "stationery", brand: "Pidilite", tags: ["glue"], tax: 1800, variants: [["25 g", "g", 4000, 4500, 30]] },
    { name: "White Board Marker", nameHi: "व्हाइटबोर्ड मार्कर", cat: "stationery", brand: "Camlin", tags: ["whiteboard"], tax: 1800, variants: [["Pack of 4", "pack", 9000, 10000, 20]] },
  ],
  "kaptan-mishthan-bhandar": [
    { name: "Rasmalai", nameHi: "रसमलाई", cat: "sweets", tags: ["rasmalai", "mithai"], tax: 500, veg: true, variants: [["500 g", "g", 28000, null, 15]] },
    { name: "Kaju Katli", nameHi: "काजू कतली", cat: "sweets", tags: ["kaju", "katli"], tax: 500, veg: true, variants: [["250 g", "g", 32000, null, 12]] },
    { name: "Soan Papdi", nameHi: "सोन पापड़ी", cat: "sweets", tags: ["soan papdi"], tax: 500, veg: true, variants: [["250 g", "g", 12000, null, 20]] },
    { name: "Motichoor Ladoo", nameHi: "मोतीचूर लड्डू", cat: "sweets", tags: ["motichoor", "laddu"], tax: 500, veg: true, variants: [["500 g", "g", 24000, null, 15]] },
    { name: "Kalakand", nameHi: "कलाकंद", cat: "sweets", tags: ["kalakand"], tax: 500, veg: true, variants: [["500 g", "g", 26000, null, 12]] },
    { name: "Milk Cake", nameHi: "मिल्क केक", cat: "sweets", tags: ["milk cake"], tax: 500, veg: true, variants: [["500 g", "g", 25000, null, 12]] },
    { name: "Coconut Barfi", nameHi: "नारियल बर्फी", cat: "sweets", tags: ["nariyal barfi"], tax: 500, veg: true, variants: [["500 g", "g", 22000, null, 12]] },
    { name: "Boondi Ladoo", nameHi: "बूंदी लड्डू", cat: "sweets", tags: ["boondi"], tax: 500, veg: true, variants: [["500 g", "g", 20000, null, 15]] },
    { name: "Mysore Pak", nameHi: "मैसूर पाक", cat: "sweets", tags: ["mysore pak"], tax: 500, veg: true, variants: [["250 g", "g", 18000, null, 12]] },
    { name: "Shrikhand", nameHi: "श्रीखंड", cat: "sweets", tags: ["shrikhand"], tax: 500, veg: true, variants: [["500 g", "g", 16000, null, 15]] },
    { name: "Dry Fruit Mix", nameHi: "ड्राई फ्रूट मिक्स", cat: "sweets", tags: ["dry fruit"], tax: 500, veg: true, variants: [["250 g", "g", 35000, null, 10]] },
  ],
  "modi-medical-store": [
    { name: "Multivitamin", nameHi: "मल्टीविटामिन", cat: "pharmacy-otc", brand: "Supradyn", tags: ["vitamin"], tax: 1200, variants: [["Strip of 10", "strip", 6500, 7500, 30]] },
    { name: "Cough Syrup", nameHi: "खांसी की दवा", cat: "pharmacy-otc", brand: "Benadryl", tags: ["cough"], tax: 1200, variants: [["100 ml", "ml", 11000, 12500, 20]] },
    { name: "Antiseptic Cream", nameHi: "एंटीसेप्टिक क्रीम", cat: "pharmacy-otc", brand: "Boroline", tags: ["cream"], tax: 1200, variants: [["40 g", "g", 5500, 6500, 25]] },
    { name: "Betadine", nameHi: "बेटाडीन", cat: "pharmacy-otc", brand: "Betadine", tags: ["iodine"], tax: 1200, variants: [["50 ml", "ml", 9000, 10000, 20]] },
    { name: "Iodex Balm", nameHi: "आयोडेक्स", cat: "pharmacy-otc", brand: "Iodex", tags: ["balm", "pain"], tax: 1200, variants: [["40 g", "g", 9500, 11000, 20]] },
    { name: "Eno Sachet", nameHi: "ईनो", cat: "pharmacy-otc", brand: "Eno", tags: ["acidity", "eno"], tax: 1200, variants: [["Pack of 6", "pack", 4500, 5000, 40]] },
    { name: "Vicks Inhaler", nameHi: "विक्स इनहेलर", cat: "pharmacy-otc", brand: "Vicks", tags: ["inhaler"], tax: 1200, variants: [["1 pc", "pc", 6500, 7500, 25]] },
    { name: "Dettol Soap", nameHi: "डेटॉल साबुन", cat: "personal-care", brand: "Dettol", tags: ["soap"], tax: 1800, variants: [["Pack of 3", "pack", 12000, 14000, 25]] },
    { name: "Hot Water Bag", nameHi: "हॉट वॉटर बैग", cat: "pharmacy-otc", tags: ["hot bag"], tax: 1200, variants: [["1 pc", "pc", 18000, 22000, 10]] },
    { name: "Elastic Bandage", nameHi: "इलास्टिक बैंडेज", cat: "pharmacy-otc", tags: ["bandage"], tax: 1200, variants: [["1 pc", "pc", 6500, 7500, 25]] },
  ],
};

async function upsertProduct(shopId: string, cats: Record<string, string>, p: P) {
  const existing = await db.product.findFirst({ where: { shopId, name: p.name } });
  const imageUrl = imageFor(p.name);
  if (existing) {
    await db.product.update({
      where: { id: existing.id },
      data: {
        categoryId: cats[p.cat],
        nameHi: p.nameHi,
        brand: p.brand,
        tags: p.tags ?? [],
        taxRateBps: p.tax ?? 0,
        isVeg: p.veg ?? null,
        active: true,
        ...(imageUrl ? { imageUrl } : {}),
      },
    });
    for (const [i, [label, unit, price, mrp, stock]] of p.variants.entries()) {
      const v = await db.productVariant.findFirst({ where: { productId: existing.id, label } });
      if (v) {
        await db.productVariant.update({
          where: { id: v.id },
          data: { unit, pricePaise: price, mrpPaise: mrp, stock: Math.max(v.stock, stock), sortOrder: i, active: true },
        });
      } else {
        await db.productVariant.create({
          data: { productId: existing.id, label, unit, pricePaise: price, mrpPaise: mrp, stock, sortOrder: i },
        });
      }
    }
    return;
  }
  await db.product.create({
    data: {
      shopId,
      categoryId: cats[p.cat],
      name: p.name,
      nameHi: p.nameHi,
      brand: p.brand,
      imageUrl,
      tags: p.tags ?? [],
      taxRateBps: p.tax ?? 0,
      isVeg: p.veg,
      description: "Illustrative demo product — replace with the shop's verified catalogue.",
      variants: {
        create: p.variants.map(([label, unit, price, mrp, stock], i) => ({
          label,
          unit,
          pricePaise: price,
          mrpPaise: mrp,
          stock,
          sortOrder: i,
        })),
      },
    },
  });
}

async function main() {
  const shops = await db.shop.findMany({ where: { slug: { in: Object.keys(EXTRAS) } } });
  if (shops.length === 0) throw new Error("Run npm run db:seed && npm run db:seed-demo first");
  const cats = Object.fromEntries((await db.category.findMany()).map((c) => [c.slug, c.id]));

  let n = 0;
  for (const shop of shops) {
    if (isRemovedShop(shop.slug)) continue;
    for (const p of EXTRAS[shop.slug] ?? []) {
      if (!cats[p.cat]) throw new Error(`Unknown category ${p.cat} for ${p.name}`);
      await upsertProduct(shop.id, cats, p);
      n++;
    }
    // Ensure shop is linked to every category it sells
    const used = new Set((EXTRAS[shop.slug] ?? []).map((p) => p.cat));
    for (const slug of used) {
      await db.shopCategory.upsert({
        where: { shopId_categoryId: { shopId: shop.id, categoryId: cats[slug] } },
        create: { shopId: shop.id, categoryId: cats[slug] },
        update: {},
      });
    }
  }

  const counts = await db.category.findMany({
    orderBy: { sortOrder: "asc" },
    include: { _count: { select: { products: { where: { active: true } } } } },
  });
  console.log(`Expanded catalogue (+${n} definitions). Active products by category:`);
  for (const c of counts) {
    console.log(`  ${String(c._count.products).padStart(3)}  ${c.slug}`);
  }
  const { retireRemovedCategories } = await import("./retire-removed-categories");
  await retireRemovedCategories(db);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());

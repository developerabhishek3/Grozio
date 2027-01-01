/**
 * LOCAL TESTING ONLY. Attaches test vendor logins to the lead shops, activates them with an
 * illustrative catalogue, activates zones, and creates test riders and a test customer so
 * every role can be exercised end-to-end. Prices/products are placeholders, NOT shop data.
 *
 * Refuses to run when NODE_ENV=production unless ALLOW_TEST_PROVIDERS=true (staging only).
 */
import { PrismaClient } from "@prisma/client";
import { isRemovedShop } from "../src/lib/removed-shops";

if (process.env.NODE_ENV === "production" && process.env.ALLOW_TEST_PROVIDERS !== "true") {
  console.error("seed-demo is disabled in production (set ALLOW_TEST_PROVIDERS=true for staging)");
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


const PRODUCE: P[] = [
  // Everyday staples
  { name: "Potato", nameHi: "आलू", cat: "vegetables", tags: ["aloo", "potato", "aalu"], variants: [["1 kg", "kg", 3000, null, 80]] },
  { name: "Onion", nameHi: "प्याज़", cat: "vegetables", tags: ["pyaz", "onion"], variants: [["1 kg", "kg", 6000, null, 80]] },
  { name: "Tomato", nameHi: "टमाटर", cat: "vegetables", tags: ["tamatar", "tomato"], variants: [["1 kg", "kg", 4000, null, 60]] },
  { name: "Ginger", nameHi: "अदरक", cat: "vegetables", tags: ["adrak", "ginger"], variants: [["250 g", "g", 3500, null, 40]] },
  { name: "Garlic", nameHi: "लहसुन", cat: "vegetables", tags: ["lahsun", "garlic"], variants: [["250 g", "g", 4500, null, 40]] },
  { name: "Green Chilli", nameHi: "हरी मिर्च", cat: "vegetables", tags: ["mirch", "hari mirch"], variants: [["1 kg", "kg", 10000, null, 40]] },
  { name: "Lemon", nameHi: "नींबू", cat: "vegetables", tags: ["nimbu", "lemon"], variants: [["250 g", "g", 3000, null, 40]] },
  // Leafy greens & herbs
  { name: "Coriander Leaves", nameHi: "धनिया पत्ता", cat: "vegetables", tags: ["dhania", "hara dhania", "dhaniya"], variants: [["1 kg", "kg", 6000, null, 40]] },
  { name: "Spinach", nameHi: "पालक", cat: "vegetables", tags: ["palak", "spinach"], variants: [["1 kg", "kg", 4000, null, 40]] },
  { name: "Fenugreek Leaves", nameHi: "मेथी", cat: "vegetables", tags: ["methi"], variants: [["1 bunch", "bunch", 2000, null, 30]] },
  { name: "Mint Leaves", nameHi: "पुदीना", cat: "vegetables", tags: ["pudina", "mint"], variants: [["1 bunch", "bunch", 1500, null, 30]] },
  { name: "Curry Leaves", nameHi: "करी पत्ता", cat: "vegetables", tags: ["kadi patta", "curry leaves"], variants: [["1 bunch", "bunch", 1000, null, 30]] },
  { name: "Spring Onion", nameHi: "हरा प्याज़", cat: "vegetables", tags: ["hare pyaz", "spring onion"], variants: [["1 bunch", "bunch", 2000, null, 30]] },
  // Common sabzi
  { name: "Okra (Bhindi)", nameHi: "भिंडी", cat: "vegetables", tags: ["bhindi", "okra", "lady finger"], variants: [["1 kg", "kg", 10000, null, 40]] },
  { name: "Brinjal", nameHi: "बैंगन", cat: "vegetables", tags: ["baingan", "eggplant", "baigan"], variants: [["1 kg", "kg", 6000, null, 40]] },
  { name: "Bottle Gourd", nameHi: "लौकी", cat: "vegetables", tags: ["lauki", "doodhi"], variants: [["1 kg", "kg", 6000, null, 30]] },
  { name: "Bitter Gourd", nameHi: "करेला", cat: "vegetables", tags: ["karela"], variants: [["1 kg", "kg", 10000, null, 30]] },
  { name: "Ridge Gourd", nameHi: "तोरई", cat: "vegetables", tags: ["torai", "turai"], variants: [["500 g", "g", 3500, null, 30]] },
  { name: "Pointed Gourd", nameHi: "परवल", cat: "vegetables", tags: ["parwal", "parval"], variants: [["500 g", "g", 4500, null, 25]] },
  { name: "Pumpkin", nameHi: "कद्दू", cat: "vegetables", tags: ["kaddu", "pumpkin"], variants: [["1 kg", "kg", 3000, null, 25]] },
  { name: "Capsicum", nameHi: "शिमला मिर्च", cat: "vegetables", tags: ["shimla mirch", "capsicum", "bell pepper"], variants: [["1 kg", "kg", 6000, null, 35]] },
  { name: "Carrot", nameHi: "गाजर", cat: "vegetables", tags: ["gajar", "carrot"], variants: [["1 kg", "kg", 6000, null, 40]] },
  { name: "Cauliflower", nameHi: "फूलगोभी", cat: "vegetables", tags: ["phool gobhi"], variants: [["1 kg", "kg", 5000, null, 30]] },
  { name: "Cabbage", nameHi: "पत्ता गोभी", cat: "vegetables", tags: ["patta gobhi"], variants: [["1 kg", "kg", 5000, null, 30]] },
  { name: "Cucumber", nameHi: "खीरा", cat: "vegetables", tags: ["kheera", "khira"], variants: [["1 kg", "kg", 5000, null, 30]] },
  { name: "Radish", nameHi: "मूली", cat: "vegetables", tags: ["mooli", "radish"], variants: [["5 pieces", "pcs", 2000, null, 30]] },
  { name: "Beetroot", nameHi: "चुकंदर", cat: "vegetables", tags: ["chukandar", "beetroot"], variants: [["1 kg", "kg", 7000, null, 25]] },
  { name: "Green Peas", nameHi: "मटर", cat: "vegetables", tags: ["matar", "peas"], variants: [["1 kg", "kg", 4000, null, 30]] },
  { name: "French Beans", nameHi: "फ्रेंच बीन्स", cat: "vegetables", tags: ["beans", "french beans"], variants: [["500 g", "g", 5000, null, 25]] },
  { name: "Cluster Beans", nameHi: "गवार फली", cat: "vegetables", tags: ["gawar", "guar"], variants: [["500 g", "g", 4000, null, 25]] },
  { name: "Colocasia (Arbi)", nameHi: "अरबी", cat: "vegetables", tags: ["arbi", "colocasia"], variants: [["500 g", "g", 4500, null, 25]] },
  { name: "Sweet Potato", nameHi: "शकरकंद", cat: "vegetables", tags: ["shakarkand", "sweet potato"], variants: [["1 kg", "kg", 4000, null, 25]] },
  // Fruits
  { name: "Banana", nameHi: "केला", cat: "fruits", tags: ["kela", "banana"], variants: [["1 kg", "kg", 5000, null, 30]] },
  { name: "Apple", nameHi: "सेब", cat: "fruits", tags: ["seb", "apple"], variants: [["1 kg", "kg", 14000, null, 20]] },
  { name: "Orange", nameHi: "संतरा", cat: "fruits", tags: ["santra", "orange"], variants: [["1 kg", "kg", 8000, null, 25]] },
  { name: "Mosambi", nameHi: "मौसंबी", cat: "fruits", tags: ["mosambi", "sweet lime"], variants: [["1 kg", "kg", 7000, null, 25]] },
  { name: "Pomegranate", nameHi: "अनार", cat: "fruits", tags: ["anaar", "pomegranate", "anar"], variants: [["1 kg", "kg", 13000, null, 20]] },
  { name: "Guava", nameHi: "अमरूद", cat: "fruits", tags: ["amrud", "guava", "amrood"], variants: [["1 kg", "kg", 5000, null, 25]] },
  { name: "Papaya", nameHi: "पपीता", cat: "fruits", tags: ["papeeta", "papaya", "papita"], variants: [["1 kg", "kg", 6000, null, 20]] },
  { name: "Grapes", nameHi: "अंगूर", cat: "fruits", tags: ["angoor", "grapes"], variants: [["500 g", "g", 9000, null, 20]] },
  { name: "Coconut", nameHi: "नारियल", cat: "fruits", tags: ["nariyal", "coconut"], variants: [["1 pc", "pc", 4500, null, 25]] },
];

/** Everyday Niwari kirana / mithai / pharmacy range — illustrative only. */
const CATALOGUE: Record<string, P[]> = {
  "laxmi-supermart": [
    // Atta, rice & dal
    { name: "Whole Wheat Atta", nameHi: "गेहूं का आटा", cat: "grocery-staples", brand: "Aashirvaad", tags: ["atta", "aata", "flour"], tax: 0, variants: [["5 kg", "kg", 26500, null, 40], ["10 kg", "kg", 49500, null, 15]] },
    { name: "Basmati Rice", nameHi: "बासमती चावल", cat: "grocery-staples", brand: "India Gate", tags: ["chawal", "rice"], tax: 500, variants: [["1 kg", "kg", 14000, 16500, 30]] },
    { name: "Sona Masoori Rice", nameHi: "सोना मसूरी चावल", cat: "grocery-staples", tags: ["chawal", "rice", "sona"], tax: 500, variants: [["5 kg", "kg", 32000, 36000, 25]] },
    { name: "Toor Dal", nameHi: "तूर दाल", cat: "grocery-staples", tags: ["arhar", "dal", "daal"], variants: [["1 kg", "kg", 16000, 18000, 25]] },
    { name: "Chana Dal", nameHi: "चना दाल", cat: "grocery-staples", tags: ["dal", "daal", "chana"], variants: [["1 kg", "kg", 11000, 12500, 25]] },
    { name: "Urad Dal", nameHi: "उड़द दाल", cat: "grocery-staples", tags: ["dal", "urad"], variants: [["1 kg", "kg", 14500, 16000, 20]] },
    { name: "Sugar", nameHi: "चीनी", cat: "grocery-staples", tags: ["cheeni", "chini"], tax: 500, variants: [["1 kg", "kg", 4600, 5000, 50]] },
    { name: "Poha", nameHi: "पोहा", cat: "grocery-staples", tags: ["poha", "chivda"], tax: 500, variants: [["1 kg", "kg", 6500, 7500, 30]] },
    { name: "Sooji (Rava)", nameHi: "सूजी", cat: "grocery-staples", tags: ["rava", "sooji", "semolina"], tax: 500, variants: [["1 kg", "kg", 5500, 6000, 25]] },
    { name: "Maida", nameHi: "मैदा", cat: "grocery-staples", tags: ["maida", "flour"], tax: 500, variants: [["1 kg", "kg", 4800, 5500, 25]] },
    // Oil, ghee & masala
    { name: "Mustard Oil", nameHi: "सरसों का तेल", cat: "oil-masala", brand: "Fortune", tags: ["tel", "sarson"], tax: 500, variants: [["1 L", "L", 16500, 18500, 30]] },
    { name: "Refined Sunflower Oil", nameHi: "सूरजमुखी तेल", cat: "oil-masala", brand: "Fortune", tags: ["tel", "sunflower"], tax: 500, variants: [["1 L", "L", 14500, 16000, 30]] },
    { name: "Desi Ghee", nameHi: "देसी घी", cat: "oil-masala", brand: "Amul", tags: ["ghee"], tax: 1200, variants: [["500 ml", "ml", 32000, 33500, 12]] },
    { name: "Iodised Salt", nameHi: "आयोडीन नमक", cat: "oil-masala", brand: "Tata", tags: ["namak"], variants: [["1 kg", "kg", 2800, 2800, 60]] },
    { name: "Red Chilli Powder", nameHi: "लाल मिर्च पाउडर", cat: "oil-masala", brand: "Everest", tags: ["mirch", "lal mirch"], tax: 500, variants: [["200 g", "g", 7500, 8500, 30]] },
    { name: "Coriander Powder", nameHi: "धनिया पाउडर", cat: "oil-masala", brand: "Everest", tags: ["dhania"], tax: 500, variants: [["200 g", "g", 5500, 6500, 30]] },
    { name: "Garam Masala", nameHi: "गरम मसाला", cat: "oil-masala", brand: "Everest", tags: ["masala"], tax: 500, variants: [["100 g", "g", 7000, 8000, 25]] },
    { name: "Cumin Seeds", nameHi: "जीरा", cat: "oil-masala", tags: ["jeera"], tax: 500, variants: [["200 g", "g", 9000, 10000, 20]] },
    // Dairy & bread
    { name: "Toned Milk", nameHi: "टोंड दूध", cat: "dairy-bread", brand: "Amul", tags: ["doodh", "milk"], variants: [["500 ml", "ml", 2800, 2800, 40]] },
    { name: "Paneer", nameHi: "पनीर", cat: "dairy-bread", brand: "Amul", tags: ["paneer"], variants: [["200 g", "g", 8500, 9000, 20]] },
    { name: "Butter", nameHi: "मक्खन", cat: "dairy-bread", brand: "Amul", tags: ["makkhan", "butter"], tax: 1200, variants: [["100 g", "g", 5800, 6200, 25]] },
    { name: "Eggs", nameHi: "अंडे", cat: "dairy-bread", tags: ["anda", "egg"], variants: [["6 pcs", "pcs", 4200, 4500, 40], ["12 pcs", "pcs", 8000, 8800, 25]] },
    // Beverages
    { name: "Tea", nameHi: "चाय पत्ती", cat: "beverages", brand: "Tata Tea Gold", tags: ["chai", "patti"], tax: 500, variants: [["250 g", "g", 15500, 17000, 20]] },
    { name: "Coffee Powder", nameHi: "कॉफ़ी पाउडर", cat: "beverages", brand: "Nescafe", tags: ["coffee"], tax: 1800, variants: [["50 g", "g", 14500, 16000, 15]] },
    { name: "Bournvita", nameHi: "बॉर्नविटा", cat: "beverages", brand: "Cadbury", tags: ["health drink"], tax: 1800, variants: [["500 g", "g", 24500, 27000, 12]] },
    { name: "Bisleri Water", nameHi: "बिसलेरी पानी", cat: "beverages", brand: "Bisleri", tags: ["paani", "water"], tax: 1800, variants: [["1 L", "L", 2000, 2000, 50]] },
    { name: "Thums Up", nameHi: "थम्स अप", cat: "beverages", brand: "Coca-Cola", tags: ["cold drink", "soda"], tax: 2800, variants: [["750 ml", "ml", 4000, 4000, 30]] },
    // Snacks
    { name: "Maggi Noodles", nameHi: "मैगी नूडल्स", cat: "snacks", brand: "Maggi", tags: ["maggi", "noodles"], tax: 1800, variants: [["Pack of 4", "pack", 5600, 6000, 40]] },
    { name: "Lays Classic Salted", nameHi: "लेज़ चिप्स", cat: "snacks", brand: "Lays", tags: ["chips"], tax: 1200, variants: [["52 g", "g", 2000, 2000, 50]] },
    { name: "Kurkure Masala Munch", nameHi: "कुरकुरे", cat: "snacks", brand: "Kurkure", tags: ["namkeen"], tax: 1200, variants: [["90 g", "g", 2000, 2000, 40]] },
    // Household
    { name: "Detergent Powder", nameHi: "डिटर्जेंट पाउडर", cat: "household", brand: "Surf Excel", tax: 1800, variants: [["1 kg", "kg", 14000, 15000, 20]] },
    { name: "Floor Cleaner", nameHi: "फर्श साफ़ करने का तरल", cat: "household", brand: "Lizol", tags: ["lizol", "cleaner"], tax: 1800, variants: [["500 ml", "ml", 9900, 11000, 20]] },
    { name: "Toilet Cleaner", nameHi: "टॉयलेट क्लीनर", cat: "household", brand: "Harpic", tags: ["harpic"], tax: 1800, variants: [["500 ml", "ml", 9500, 10500, 20]] },
    { name: "Phenyl", nameHi: "फिनाइल", cat: "household", tags: ["phenyl"], tax: 1800, variants: [["1 L", "L", 7000, 8000, 25]] },
    // Fruits & vegetables — full Niwari sabzi/fruit range
    ...PRODUCE,
    // Extra dairy / household / snacks for denser aisles
    { name: "Fresh Cream", nameHi: "फ्रेश क्रीम", cat: "dairy-bread", brand: "Amul", tags: ["cream", "malai"], tax: 1200, variants: [["200 ml", "ml", 6500, 7000, 20]] },
    { name: "Lassi", nameHi: "लस्सी", cat: "dairy-bread", brand: "Amul", tags: ["lassi", "buttermilk"], variants: [["200 ml", "ml", 2500, 2500, 30]] },
    { name: "Brown Bread", nameHi: "ब्राउन ब्रेड", cat: "dairy-bread", brand: "Britannia", tags: ["bread", "brown"], variants: [["400 g", "g", 5000, 5500, 15]] },
    { name: "Dahi (Homestyle)", nameHi: "घर जैसा दही", cat: "dairy-bread", brand: "Amul", tags: ["dahi", "curd"], variants: [["400 g", "g", 3200, 3500, 20]] },
    { name: "Haldiram's Bhujia", nameHi: "बुंदेलखंडी नमकीन", cat: "snacks", brand: "Haldiram's", tags: ["namkeen", "bhujia"], tax: 1200, variants: [["200 g", "g", 5500, 6000, 25]] },
    { name: "Uncle Chips", nameHi: "अंकल चिप्स", cat: "snacks", brand: "Uncle Chipps", tags: ["chips"], tax: 1200, variants: [["55 g", "g", 2000, 2000, 40]] },
    { name: "Tissue Paper", nameHi: "टिश्यू पेपर", cat: "household", tags: ["tissue"], tax: 1800, variants: [["1 pack", "pack", 4500, 5000, 25]] },
    { name: "Mosquito Coil", nameHi: "मच्छर कॉइल", cat: "household", brand: "Good Knight", tags: ["mosquito"], tax: 1800, variants: [["1 pack", "pack", 3500, 4000, 30]] },
    { name: "Room Freshener", nameHi: "रूम फ्रेशनर", cat: "household", brand: "Odonil", tags: ["freshener"], tax: 1800, variants: [["1 pc", "pc", 5500, 6500, 20]] },
    // Bakery
    { name: "Pav", nameHi: "पाव", cat: "bakery", tags: ["pav", "bun"], tax: 500, variants: [["6 pcs", "pcs", 3000, null, 40]] },
    { name: "Rusk", nameHi: "रस्क", cat: "bakery", brand: "Britannia", tags: ["rusk", "toast"], tax: 1800, variants: [["200 g", "g", 4500, 5000, 25]] },
  ],
  "ramraja-super-mart": [
    { name: "Chakki Atta", nameHi: "चक्की आटा", cat: "grocery-staples", brand: "Pillsbury", tags: ["atta", "aata"], variants: [["5 kg", "kg", 25500, 28000, 30]] },
    { name: "Moong Dal", nameHi: "मूंग दाल", cat: "grocery-staples", tags: ["dal", "daal"], variants: [["1 kg", "kg", 14000, 15500, 20]] },
    { name: "Masoor Dal", nameHi: "मसूर दाल", cat: "grocery-staples", tags: ["dal", "masoor"], variants: [["1 kg", "kg", 12000, 13500, 20]] },
    { name: "Rajma", nameHi: "राजमा", cat: "grocery-staples", tags: ["rajma", "kidney beans"], variants: [["1 kg", "kg", 15000, 17000, 15]] },
    { name: "Kabuli Chana", nameHi: "काबुली चना", cat: "grocery-staples", tags: ["chana", "chickpea"], variants: [["1 kg", "kg", 11000, 12500, 20]] },
    { name: "Besan", nameHi: "बेसन", cat: "grocery-staples", tags: ["gram flour"], variants: [["500 g", "g", 6000, 6500, 25]] },
    { name: "Jaggery", nameHi: "गुड़", cat: "grocery-staples", tags: ["gud", "gur", "jaggery"], tax: 0, variants: [["1 kg", "kg", 7000, 8000, 25]] },
    { name: "Turmeric Powder", nameHi: "हल्दी पाउडर", cat: "oil-masala", brand: "Everest", tags: ["haldi"], tax: 500, variants: [["200 g", "g", 6500, 7000, 30]] },
    { name: "Hing", nameHi: "हींग", cat: "oil-masala", brand: "Everest", tags: ["asafoetida", "hing"], tax: 500, variants: [["50 g", "g", 8500, 9500, 20]] },
    { name: "Soyabean Oil", nameHi: "सोयाबीन तेल", cat: "oil-masala", brand: "Fortune", tags: ["tel", "soy"], tax: 500, variants: [["1 L", "L", 13000, 14500, 25]] },
    { name: "Bread", nameHi: "ब्रेड", cat: "dairy-bread", brand: "Britannia", variants: [["400 g", "g", 4500, 4500, 15]] },
    { name: "Curd", nameHi: "दही", cat: "dairy-bread", brand: "Amul", tags: ["dahi"], variants: [["400 g", "g", 3500, 3500, 15]] },
    { name: "Cheese Cubes", nameHi: "चीज़", cat: "dairy-bread", brand: "Amul", tags: ["cheese"], tax: 1200, variants: [["200 g", "g", 12000, 13000, 12]] },
    { name: "Glucose Biscuits", nameHi: "ग्लूकोज़ बिस्किट", cat: "snacks", brand: "Parle-G", tags: ["biscuit"], tax: 1800, variants: [["800 g", "g", 9000, 10000, 40]] },
    { name: "Good Day Butter Cookies", nameHi: "गुड डे बिस्किट", cat: "snacks", brand: "Britannia", tags: ["biscuit", "cookie"], tax: 1800, variants: [["200 g", "g", 4000, 4500, 30]] },
    { name: "Marie Gold Biscuits", nameHi: "मैरी गोल्ड", cat: "snacks", brand: "Britannia", tags: ["biscuit", "marie"], tax: 1800, variants: [["250 g", "g", 3500, 4000, 30]] },
    { name: "Green Tea", nameHi: "ग्रीन टी", cat: "beverages", brand: "Lipton", tags: ["tea", "green tea"], tax: 500, variants: [["25 bags", "pack", 14000, 16000, 15]] },
    { name: "Frooti", nameHi: "फ्रूटी", cat: "beverages", brand: "Parle Agro", tags: ["mango drink", "juice"], tax: 1200, variants: [["1.2 L", "L", 7000, 7500, 25]] },
    { name: "Sprite", nameHi: "स्प्राइट", cat: "beverages", brand: "Coca-Cola", tags: ["cold drink"], tax: 2800, variants: [["750 ml", "ml", 4000, 4000, 30]] },
    // Produce lives on Laxmi (full range); Ramraja focuses on staples + a few kitchen extras
    { name: "Black Pepper", nameHi: "काली मिर्च", cat: "oil-masala", brand: "Everest", tags: ["kali mirch", "pepper"], tax: 500, variants: [["100 g", "g", 9500, 11000, 20]] },
    { name: "Kitchen King Masala", nameHi: "किचन किंग मसाला", cat: "oil-masala", brand: "Everest", tags: ["kitchen king"], tax: 500, variants: [["100 g", "g", 7500, 8500, 20]] },
    { name: "Mustard Seeds", nameHi: "राई", cat: "oil-masala", tags: ["rai", "sarson"], tax: 500, variants: [["200 g", "g", 4500, 5000, 25]] },
    { name: "Sattu", nameHi: "सत्तू", cat: "grocery-staples", tags: ["sattu", "chana sattu"], variants: [["500 g", "g", 7000, 8000, 20]] },
    { name: "Sabudana", nameHi: "साबूदाना", cat: "grocery-staples", tags: ["sabudana", "sago"], variants: [["500 g", "g", 6500, 7500, 20]] },
    { name: "Groundnut Oil", nameHi: "मूंगफली तेल", cat: "oil-masala", brand: "Fortune", tags: ["tel", "groundnut"], tax: 500, variants: [["1 L", "L", 17500, 19000, 20]] },
    { name: "Cupcakes", nameHi: "कपकेक", cat: "bakery", tags: ["cupcake", "cake"], tax: 1800, variants: [["Pack of 4", "pack", 8000, 9000, 15]] },
    { name: "Cookies", nameHi: "कुकीज़", cat: "bakery", brand: "Britannia", tags: ["cookie"], tax: 1800, variants: [["150 g", "g", 4500, 5000, 20]] },
  ],
  "rimjhim-general-store": [
    { name: "Bathing Soap", nameHi: "नहाने का साबुन", cat: "personal-care", brand: "Lifebuoy", tags: ["sabun", "soap"], tax: 1800, variants: [["Pack of 4", "pack", 15000, 17000, 25]] },
    { name: "Toothpaste", nameHi: "टूथपेस्ट", cat: "personal-care", brand: "Colgate", tax: 1800, variants: [["200 g", "g", 11500, 12500, 30]] },
    { name: "Toothbrush", nameHi: "टूथब्रश", cat: "personal-care", brand: "Colgate", tags: ["brush"], tax: 1800, variants: [["1 pc", "pc", 3500, 4000, 40]] },
    { name: "Shampoo", nameHi: "शैम्पू", cat: "personal-care", brand: "Clinic Plus", tax: 1800, variants: [["340 ml", "ml", 19500, 22000, 12]] },
    { name: "Hair Oil", nameHi: "बालों का तेल", cat: "personal-care", brand: "Parachute", tags: ["tel", "coconut oil"], tax: 1800, variants: [["200 ml", "ml", 9500, 10500, 25]] },
    { name: "Face Cream", nameHi: "फेस क्रीम", cat: "personal-care", brand: "Fair & Lovely", tags: ["cream"], tax: 1800, variants: [["50 g", "g", 9900, 11000, 20]] },
    { name: "Talcum Powder", nameHi: "टैलकम पाउडर", cat: "personal-care", brand: "Ponds", tags: ["powder"], tax: 1800, variants: [["100 g", "g", 7500, 8500, 20]] },
    { name: "Aloo Bhujia", nameHi: "आलू भुजिया", cat: "snacks", brand: "Haldiram's", tags: ["namkeen"], tax: 1200, variants: [["400 g", "g", 11000, 12000, 20]] },
    { name: "Mixture Namkeen", nameHi: "मिश्रण नमकीन", cat: "snacks", brand: "Haldiram's", tags: ["namkeen", "mixture"], tax: 1200, variants: [["400 g", "g", 10000, 11000, 20]] },
    { name: "Chikki", nameHi: "चिक्की", cat: "snacks", tags: ["chikki", "peanut"], tax: 500, variants: [["200 g", "g", 5000, 5500, 25]] },
    { name: "Dishwash Bar", nameHi: "बर्तन साबुन", cat: "household", brand: "Vim", tax: 1800, variants: [["Pack of 3", "pack", 6000, 6500, 30]] },
    { name: "Dishwash Liquid", nameHi: "बर्तन धोने का तरल", cat: "household", brand: "Vim", tax: 1800, variants: [["500 ml", "ml", 11000, 12500, 20]] },
    { name: "Garbage Bags", nameHi: "कचरा बैग", cat: "household", tags: ["dustbin bag"], tax: 1800, variants: [["Pack of 30", "pack", 8000, 9000, 25]] },
    { name: "Matchbox", nameHi: "माचिस", cat: "household", tags: ["machis", "matches"], tax: 1800, variants: [["Pack of 10", "pack", 1500, 1500, 50]] },
    { name: "Notebook", nameHi: "कॉपी", cat: "stationery", brand: "Classmate", tags: ["copy"], tax: 1200, variants: [["172 pages", "pc", 6000, 6500, 40]] },
    { name: "Ball Pen", nameHi: "बॉल पेन", cat: "stationery", brand: "Reynolds", tags: ["pen"], tax: 1800, variants: [["Pack of 5", "pack", 5000, 5500, 40]] },
    { name: "Pencil", nameHi: "पेंसिल", cat: "stationery", brand: "Apsara", tags: ["pencil"], tax: 1200, variants: [["Pack of 10", "pack", 4000, 4500, 40]] },
    { name: "Eraser", nameHi: "रबड़", cat: "stationery", brand: "Apsara", tags: ["eraser"], tax: 1200, variants: [["Pack of 5", "pack", 2000, 2500, 40]] },
    { name: "Geometry Box", nameHi: "ज्यामिति बॉक्स", cat: "stationery", brand: "Classmate", tags: ["compass box"], tax: 1200, variants: [["1 pc", "pc", 12000, 14000, 15]] },
    { name: "A4 Paper Pack", nameHi: "ए4 पेपर", cat: "stationery", tags: ["paper", "a4"], tax: 1200, variants: [["100 sheets", "pack", 15000, 17000, 15]] },
    { name: "Glue Stick", nameHi: "गोंद की छड़", cat: "stationery", brand: "Fevicol", tags: ["glue"], tax: 1800, variants: [["15 g", "g", 2500, 3000, 30]] },
    { name: "Sharpener", nameHi: "शार्पनर", cat: "stationery", brand: "Apsara", tags: ["sharpener"], tax: 1200, variants: [["1 pc", "pc", 1000, 1500, 40]] },
    { name: "Scale (Ruler)", nameHi: "स्केल", cat: "stationery", tags: ["ruler", "scale"], tax: 1200, variants: [["30 cm", "pc", 1500, 2000, 40]] },
    { name: "Drawing Notebook", nameHi: "ड्राइंग कॉपी", cat: "stationery", brand: "Classmate", tags: ["drawing"], tax: 1200, variants: [["40 pages", "pc", 4500, 5000, 25]] },
    { name: "Body Lotion", nameHi: "बॉडी लोशन", cat: "personal-care", brand: "Nivea", tags: ["lotion"], tax: 1800, variants: [["200 ml", "ml", 18500, 21000, 15]] },
    { name: "Hand Wash", nameHi: "हैंड वॉश", cat: "personal-care", brand: "Dettol", tags: ["handwash"], tax: 1800, variants: [["200 ml", "ml", 9900, 11000, 20]] },
    { name: "Sanitary Pads", nameHi: "सेनेटरी पैड", cat: "personal-care", brand: "Stayfree", tags: ["pads"], tax: 1200, variants: [["Pack of 8", "pack", 4500, 5000, 30]] },
    { name: "Floor Broom", nameHi: "झाड़ू", cat: "household", tags: ["jhadu", "broom"], tax: 1800, variants: [["1 pc", "pc", 8000, 9000, 20]] },
    { name: "Floor Wiper", nameHi: "पोछा", cat: "household", tags: ["pochha", "wiper"], tax: 1800, variants: [["1 pc", "pc", 12000, 14000, 15]] },
    { name: "Steel Scrubber", nameHi: "स्टील स्क्रबर", cat: "household", tags: ["scrubber"], tax: 1800, variants: [["Pack of 3", "pack", 3000, 3500, 30]] },
  ],
  "kaptan-mishthan-bhandar": [
    { name: "Samosa", nameHi: "समोसा", cat: "restaurant", tags: ["samosa"], tax: 500, veg: true, variants: [["2 pcs", "pcs", 3000, null, 100], ["4 pcs", "pcs", 5500, null, 50]] },
    { name: "Kachori", nameHi: "कचौरी", cat: "restaurant", tax: 500, veg: true, variants: [["2 pcs", "pcs", 3000, null, 60]] },
    { name: "Poha Plate", nameHi: "पोहा प्लेट", cat: "restaurant", tags: ["poha", "indori"], tax: 500, veg: true, variants: [["1 plate", "plate", 3000, null, 80]] },
    { name: "Jalebi Plate", nameHi: "जलेबी प्लेट", cat: "restaurant", tags: ["jalebi"], tax: 500, veg: true, variants: [["1 plate", "plate", 4000, null, 60]] },
    { name: "Aloo Tikki", nameHi: "आलू टिक्की", cat: "restaurant", tags: ["tikki"], tax: 500, veg: true, variants: [["2 pcs", "pcs", 3000, null, 50]] },
    { name: "Pakora Mix", nameHi: "पकोड़ा", cat: "restaurant", tags: ["pakoda", "bhajiya"], tax: 500, veg: true, variants: [["250 g", "g", 6000, null, 40]] },
    { name: "Chole Bhature", nameHi: "छोले भटूरे", cat: "restaurant", tags: ["chole", "bhature"], tax: 500, veg: true, variants: [["1 plate", "plate", 8000, null, 40]] },
    { name: "Gulab Jamun", nameHi: "गुलाब जामुन", cat: "sweets", tags: ["mithai", "sweets"], tax: 500, veg: true, variants: [["500 g", "g", 18000, null, 20]] },
    { name: "Besan Ladoo", nameHi: "बेसन लड्डू", cat: "sweets", tags: ["mithai", "laddu"], tax: 500, veg: true, variants: [["500 g", "g", 22000, null, 15]] },
    { name: "Jalebi", nameHi: "जलेबी", cat: "sweets", tags: ["mithai"], tax: 500, veg: true, variants: [["250 g", "g", 8000, null, 25]] },
    { name: "Rasgulla", nameHi: "रसगुल्ला", cat: "sweets", tags: ["mithai", "rosogolla"], tax: 500, veg: true, variants: [["500 g", "g", 16000, null, 15]] },
    { name: "Barfi", nameHi: "बर्फी", cat: "sweets", tags: ["mithai", "barfi"], tax: 500, veg: true, variants: [["500 g", "g", 24000, null, 12]] },
    { name: "Peda", nameHi: "पेड़ा", cat: "sweets", tags: ["mithai", "peda"], tax: 500, veg: true, variants: [["500 g", "g", 26000, null, 12]] },
    { name: "Imarti", nameHi: "इमरती", cat: "sweets", tags: ["mithai", "imarti"], tax: 500, veg: true, variants: [["250 g", "g", 9000, null, 20]] },
    { name: "Balushahi", nameHi: "बालूशाही", cat: "sweets", tags: ["mithai"], tax: 500, veg: true, variants: [["500 g", "g", 20000, null, 12]] },
    { name: "Mathri", nameHi: "मठरी", cat: "snacks", tags: ["mathri", "namkeen"], tax: 500, veg: true, variants: [["250 g", "g", 7000, null, 25]] },
    { name: "Shakarpara", nameHi: "शक्करपारा", cat: "snacks", tags: ["shakarpara"], tax: 500, veg: true, variants: [["250 g", "g", 6500, null, 25]] },
  ],
  "modi-medical-store": [
    { name: "Hand Sanitizer", nameHi: "हैंड सैनिटाइज़र", cat: "personal-care", brand: "Dettol", tax: 1800, variants: [["200 ml", "ml", 10000, 11000, 20]] },
    { name: "Antiseptic Liquid", nameHi: "एंटीसेप्टिक लिक्विड", cat: "pharmacy-otc", brand: "Dettol", tax: 1800, variants: [["250 ml", "ml", 15500, 16500, 15]] },
    { name: "Band-Aid", nameHi: "बैंड-एड", cat: "pharmacy-otc", brand: "Band-Aid", tags: ["bandage", "plaster"], tax: 1200, variants: [["Pack of 10", "pack", 3500, 4000, 30]] },
    { name: "Cotton Roll", nameHi: "कॉटन रोल", cat: "pharmacy-otc", tags: ["cotton"], tax: 1200, variants: [["100 g", "g", 4500, 5000, 25]] },
    { name: "ORS Sachets", nameHi: "ओआरएस", cat: "pharmacy-otc", brand: "Electral", tags: ["ors", "electral"], tax: 1200, variants: [["Pack of 5", "pack", 5000, 5500, 40]] },
    { name: "Vicks VapoRub", nameHi: "विक्स वेपोरब", cat: "pharmacy-otc", brand: "Vicks", tags: ["vicks", "cold"], tax: 1200, variants: [["25 g", "g", 7500, 8500, 25]] },
    { name: "Crocin Advance", nameHi: "क्रोसिन", cat: "pharmacy-otc", brand: "Crocin", tags: ["paracetamol", "fever"], tax: 1200, variants: [["Strip of 15", "strip", 3000, 3500, 50]] },
    { name: "Digene Gel", nameHi: "डाइजीन", cat: "pharmacy-otc", brand: "Digene", tags: ["antacid", "acidity"], tax: 1200, variants: [["200 ml", "ml", 12000, 13500, 20]] },
    { name: "Volini Spray", nameHi: "वोलिनी स्प्रे", cat: "pharmacy-otc", brand: "Volini", tags: ["pain relief"], tax: 1200, variants: [["40 g", "g", 14500, 16000, 15]] },
    { name: "Moov Cream", nameHi: "मूव क्रीम", cat: "pharmacy-otc", brand: "Moov", tags: ["pain relief"], tax: 1200, variants: [["50 g", "g", 11000, 12500, 20]] },
    { name: "Savlon Antiseptic", nameHi: "सैवलॉन", cat: "pharmacy-otc", brand: "Savlon", tags: ["antiseptic"], tax: 1800, variants: [["200 ml", "ml", 9000, 10000, 20]] },
    { name: "Thermometer Digital", nameHi: "डिजिटल थर्मामीटर", cat: "pharmacy-otc", tags: ["thermometer"], tax: 1200, variants: [["1 pc", "pc", 18000, 22000, 10]] },
    { name: "Face Masks", nameHi: "फेस मास्क", cat: "pharmacy-otc", tags: ["mask"], tax: 1200, variants: [["Pack of 50", "pack", 12000, 15000, 20]] },
    { name: "Glucose-D", nameHi: "ग्लूकोज़-डी", cat: "pharmacy-otc", brand: "Dabur", tags: ["glucose"], tax: 1200, variants: [["125 g", "g", 4500, 5000, 30]] },
  ],
};

// Product photos (sources and licences in public/images/credits.json). Products without a
// verified-accurate photo are left blank so the category icon shows instead of a wrong image.
const IMAGES: Record<string, string> = {
  "Whole Wheat Atta": "aashirvaad-atta",
  "Basmati Rice": "india-gate-basmati",
  "Toor Dal": "toor-dal",
  "Chana Dal": "chana-dal",
  "Urad Dal": "urad-dal",
  "Masoor Dal": "masoor-dal",
  "Mustard Oil": "fortune-mustard-oil",
  "Desi Ghee": "amul-ghee",
  Sugar: "sugar",
  Poha: "poha",
  "Sooji (Rava)": "sooji",
  Jaggery: "jaggery",
  "Iodised Salt": "tata-salt",
  "Toned Milk": "amul-milk",
  Paneer: "paneer",
  Butter: "butter",
  Eggs: "eggs",
  Tea: "tata-tea-gold",
  Bournvita: "bournvita",
  "Bisleri Water": "bisleri",
  "Thums Up": "thums-up",
  Frooti: "frooti",
  Sprite: "sprite",
  "Detergent Powder": "surf-excel",
  "Floor Cleaner": "lizol",
  "Toilet Cleaner": "harpic",
  "Chakki Atta": "pillsbury-atta",
  "Moong Dal": "moong-dal",
  Besan: "besan",
  "Turmeric Powder": "turmeric-powder",
  Bread: "bread",
  "Glucose Biscuits": "parle-g",
  "Lays Classic Salted": "lays",
  Toothpaste: "colgate",
  Shampoo: "clinic-plus",
  "Hair Oil": "parachute",
  "Aloo Bhujia": "haldiram-bhujia",
  "Dishwash Bar": "vim-bar",
  Notebook: "classmate-notebook",
  Samosa: "samosa",
  Kachori: "kachori",
  "Gulab Jamun": "gulab-jamun",
  "Besan Ladoo": "besan-ladoo",
  Jalebi: "jalebi",
  Rasgulla: "rasgulla",
  Barfi: "barfi",
  Peda: "peda",
  "Hand Sanitizer": "dettol-sanitizer",
  "Vicks VapoRub": "vicks",
  "Savlon Antiseptic": "savlon",
  "Moov Cream": "moov",
  "Volini Spray": "volini",
  Potato: "potato",
  Onion: "onion",
  Tomato: "tomato",
  Ginger: "ginger",
  Garlic: "garlic",
  "Green Chilli": "green-chilli",
  "Coriander Leaves": "coriander-leaves",
  Spinach: "palak",
  "Fenugreek Leaves": "methi",
  "Mint Leaves": "pudina",
  "Curry Leaves": "curry-leaves",
  "Spring Onion": "spring-onion",
  "Okra (Bhindi)": "bhindi",
  Brinjal: "brinjal",
  "Bottle Gourd": "lauki",
  "Bitter Gourd": "karela",
  "Ridge Gourd": "torai",
  "Pointed Gourd": "parwal",
  Pumpkin: "kaddu",
  Capsicum: "capsicum",
  Banana: "banana",
  Lemon: "lemon",
  Carrot: "carrot",
  Cauliflower: "cauliflower",
  Cabbage: "cabbage",
  Apple: "apple",
  Orange: "orange",
  Cucumber: "cucumber",
  Radish: "mooli",
  Beetroot: "beetroot",
  "Green Peas": "matar",
  "French Beans": "french-beans",
  "Cluster Beans": "gawar",
  "Colocasia (Arbi)": "arbi",
  "Sweet Potato": "shakarkand",
  Mosambi: "mosambi",
  Pomegranate: "anaar",
  Guava: "guava",
  Papaya: "papaya",
  Grapes: "grapes",
  Coconut: "coconut",
  Rusk: "rusk",
  "Aloo Tikki": "aloo-tikki",
  "Balushahi": "balushahi",
  "Band-Aid": "band-aid",
  "Bathing Soap": "bathing-soap",
  "Cheese Cubes": "cheese-cubes",
  "Chikki": "chikki",
  "Chole Bhature": "chole-bhature",
  "Cumin Seeds": "cumin",
  Sabudana: "sabudana",
  "Black Pepper": "black-pepper",
  "Curd": "curd",
  "Dishwash Liquid": "dishwash-liquid",
  "Face Cream": "face-cream",
  "Glue Stick": "glue-stick",
  "Imarti": "imarti",
  "Jalebi Plate": "jalebi-plate",
  "Kabuli Chana": "kabuli-chana",
  "Kurkure Masala Munch": "kurkure",
  "Maida": "maida",
  "Matchbox": "matchbox",
  "Mathri": "mathri",
  "Pakora Mix": "pakora",
  "Pencil": "pencil",
  "Phenyl": "phenyl",
  "Rajma": "rajma",
  "Red Chilli Powder": "red-chilli",
  "Shakarpara": "shakarpara",
  "Sona Masoori Rice": "sona-masoori",
  "Talcum Powder": "talcum",
  "Thermometer Digital": "thermometer",
  "Toothbrush": "toothbrush",
  "Cookies": "cookies",
  "Coriander Powder": "coriander-powder",
  "Eraser": "eraser",
  "Face Masks": "face-masks",
  "Garam Masala": "garam-masala",
  "Green Tea": "green-tea",
  "Mixture Namkeen": "mixture",
  "ORS Sachets": "ors",
  "Poha Plate": "poha-plate",
  "Ball Pen": "ball-pen",
  "A4 Paper Pack": "a4-paper",
  "Garbage Bags": "garbage-bags",
  "Coffee Powder": "nescafe",
  "Good Day Butter Cookies": "good-day",
  "Marie Gold Biscuits": "marie",
  Pav: "pav",
  Cupcakes: "cupcake",
  "Maggi Noodles": "maggi",
  "Refined Sunflower Oil": "sunflower-oil",
  "Soyabean Oil": "sunflower-oil",
  Hing: "hing",
  "Cotton Roll": "cotton-roll",
  "Glucose-D": "glucose-d",
};
const imageFor = (name: string) => (IMAGES[name] ? `/images/products/${IMAGES[name]}.webp` : undefined);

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
        create: p.variants.map(([label, unit, price, mrp, stock], i) => ({ label, unit, pricePaise: price, mrpPaise: mrp, stock, sortOrder: i })),
      },
    },
  });
}

async function main() {
  const shops = await db.shop.findMany({ where: { slug: { in: Object.keys(CATALOGUE) } } });
  if (shops.length === 0) throw new Error("Run `npm run db:seed` first");
  const cats = Object.fromEntries((await db.category.findMany()).map((c) => [c.slug, c.id]));

  {
    const { replaceNiwariZones } = await import("./seed-zones-niwari");
    const niwari = await db.town.findFirst({ where: { name: "Niwari" } });
    if (niwari) await replaceNiwariZones(db, niwari.id, { activate: true });
  }
  await db.setting.upsert({
    where: { key: "operations" },
    create: { key: "operations", value: { foodEnabled: true, autoAssignRiders: false } },
    update: { value: { foodEnabled: true, autoAssignRiders: false } },
  });

  // Pharmacy OTC stays compliance-gated until the owner verifies the drug licence. For local
  // browsing of the demo catalogue we mark Modi Medical as compliance-verified so items show.
  await db.setting.upsert({
    where: { key: "operations" },
    create: { key: "operations", value: { foodEnabled: true, pharmacyEnabled: true, autoAssignRiders: false } },
    update: { value: { foodEnabled: true, pharmacyEnabled: true, autoAssignRiders: false } },
  });

  let n = 1;
  let productCount = 0;
  for (const shop of shops) {
    const phone = `9190000000${String(n++).padStart(2, "0")}`;
    if (isRemovedShop(shop.slug)) continue;
    const user = await db.user.upsert({
      where: { phone },
      create: { phone, role: "VENDOR", name: `Test vendor — ${shop.name}` },
      update: { role: "VENDOR" },
    });
    const vp = await db.vendorProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ownerName: `Test owner (${shop.name})` },
      update: {},
    });
    await db.shop.update({
      where: { id: shop.id },
      data: {
        vendorId: vp.id,
        status: "ACTIVE",
        ownerVerified: true,
        complianceVerified: true,
        featured: shop.type === "GROCERY",
        openingHours: Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, [["00:00", "23:59"]]])),
        publicListingNote: "DEMO DATA — test vendor login attached for local testing.",
      },
    });
    for (const p of CATALOGUE[shop.slug] ?? []) {
      if (!cats[p.cat]) throw new Error(`Unknown category ${p.cat} for ${p.name}`);
      await upsertProduct(shop.id, cats, p);
      productCount++;
    }
  }

  // Full produce range is on Laxmi; hide leftover demo produce SKUs on other grocery shops.
  if (cats["vegetables"] || cats["fruits"]) {
    const produceNames = new Set(PRODUCE.map((p) => p.name));
    const otherGrocers = shops.filter((s) => s.slug !== "laxmi-supermart");
    for (const shop of otherGrocers) {
      await db.product.updateMany({
        where: {
          shopId: shop.id,
          categoryId: { in: [cats["vegetables"], cats["fruits"]].filter(Boolean) },
          name: { in: [...produceNames] },
          description: { contains: "Illustrative demo product" },
        },
        data: { active: false },
      });
    }
  }

  const town = await db.town.findFirstOrThrow({ where: { name: "Niwari" } });
  for (const [i, phone] of ["919000000011", "919000000012"].entries()) {
    const user = await db.user.upsert({ where: { phone }, create: { phone, role: "DELIVERY", name: `Test rider ${i + 1}` }, update: { role: "DELIVERY" } });
    await db.deliveryProfile.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        townId: town.id,
        fullName: `Test rider ${i + 1}`,
        address: "Niwari",
        idType: "AADHAAR",
        idNumberMasked: "XXXX-XXXX-0000",
        vehicleType: "MOTORCYCLE",
        emergencyContact: "919000000099",
        verificationStatus: "VERIFIED",
        lastLat: 25.351 + i * 0.002,
        lastLng: 78.801,
      },
      update: { verificationStatus: "VERIFIED" },
    });
  }

  const customer = await db.user.upsert({
    where: { phone: "919000000021" },
    create: { phone: "919000000021", role: "CUSTOMER", name: "Test Customer", referralCode: "TEST21" },
    update: {},
  });
  if (!(await db.address.count({ where: { userId: customer.id } }))) {
    await db.address.create({
      data: {
        userId: customer.id,
        label: "HOME",
        contactName: "Test Customer",
        contactPhone: "919000000021",
        house: "25",
        locality: "Tulsipuram",
        landmark: "Near Police Station",
        lat: 25.3528,
        lng: 78.8025,
        isDefault: true,
      },
    });
  }

  const now = new Date();
  await db.coupon.upsert({
    where: { code: "WELCOME50" },
    create: { code: "WELCOME50", description: "₹50 off your first order above ₹199", descriptionHi: "₹199 से ऊपर के पहले ऑर्डर पर ₹50 की छूट", type: "FLAT", value: 5000, minOrderPaise: 19900, firstOrderOnly: true, startsAt: now, endsAt: new Date(now.getTime() + 90 * 86400_000), perUserLimit: 1 },
    update: {},
  });
  await db.coupon.upsert({
    where: { code: "FIRST100" },
    create: {
      code: "FIRST100",
      description: "Enjoy ₹100 OFF on your first order today! Use FIRST100.",
      descriptionHi: "आज अपने पहले ऑर्डर पर ₹100 की छूट पाएँ! FIRST100 लगाएँ।",
      type: "FLAT",
      value: 10000,
      maxDiscountPaise: 10000,
      minOrderPaise: 0,
      firstOrderOnly: false,
      startsAt: new Date("2027-01-01T00:00:00+05:30"),
      endsAt: new Date("2027-01-01T23:59:59.999+05:30"),
      usageLimit: 40,
      perUserLimit: 1,
      active: false,
      autoExpired: true,
    },
    update: {},
  });
  await db.coupon.upsert({
    where: { code: "FREEDEL" },
    create: { code: "FREEDEL", description: "Free delivery on orders above ₹299", descriptionHi: "₹299 से ऊपर के ऑर्डर पर मुफ़्त डिलीवरी", type: "FREE_DELIVERY", value: 0, minOrderPaise: 29900, startsAt: now, endsAt: new Date(now.getTime() + 30 * 86400_000), perUserLimit: 5 },
    update: {},
  });
  if (!(await db.banner.count())) {
    await db.banner.createMany({
      data: [
        { title: "Niwari's shops, now at your door", titleHi: "निवाड़ी की दुकानें, अब आपके दरवाज़े पर", subtitle: "Groceries & essentials in 30–90 minutes", subtitleHi: "राशन और ज़रूरी सामान 30–90 मिनट में", bgColor: "#F8CB46", link: "/shops", sortOrder: 1 },
        { title: "₹50 off your first order", titleHi: "पहले ऑर्डर पर ₹50 की छूट", subtitle: "Use code WELCOME50", subtitleHi: "कोड WELCOME50 लगाएँ", bgColor: "#0C831F", link: "/offers", sortOrder: 2 },
      ],
    });
  }

  // Keep shop↔category links in sync with the demo catalogue.
  const shopCats: Record<string, string[]> = {
    "laxmi-supermart": ["grocery-staples", "oil-masala", "dairy-bread", "snacks", "vegetables", "fruits", "bakery"],
    "ramraja-super-mart": ["grocery-staples", "oil-masala", "dairy-bread", "snacks", "vegetables", "fruits", "bakery"],
    "rimjhim-general-store": ["snacks"],
    "modi-medical-store": [],
    "kaptan-mishthan-bhandar": ["sweets", "restaurant", "snacks"],
  };
  for (const shop of shops) {
    for (const slug of shopCats[shop.slug] ?? []) {
      if (!cats[slug]) continue;
      await db.shopCategory.upsert({
        where: { shopId_categoryId: { shopId: shop.id, categoryId: cats[slug] } },
        create: { shopId: shop.id, categoryId: cats[slug] },
        update: {},
      });
    }
  }

  const { retireRemovedCategories } = await import("./retire-removed-categories");
  await retireRemovedCategories(db);

  console.log(`Demo catalogue ready (${productCount} product definitions). Test logins (OTP shown on screen in dev):`);
  console.log("  Customer 9000000021 | Riders 9000000011, 9000000012 | Vendors 9000000001…05 | Admin: ADMIN_PHONES");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());

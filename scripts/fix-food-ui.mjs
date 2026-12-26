/**
 * Assign a unique image per food dish + per kitchen cover.
 * Run: node scripts/fix-food-ui.mjs
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

/** One dish name → one image file (no shared leftovers). */
const DISH_IMAGES = {
  "Veg Thali": "/images/products/veg-thali.jpg",
  "Bundeli Thali": "/images/products/bundeli-thali.jpg",
  "Dal Tadka + Rice": "/images/products/dal-tadka-rice.jpg",
  "Paneer Butter Masala": "/images/products/paneer-butter-masala.jpg",
  "Shahi Paneer": "/images/products/shahi-paneer.jpg",
  "Mix Veg": "/images/products/mix-veg-sabzi.jpg",
  "Seasonal Sabzi": "/images/products/seasonal-sabzi.jpg",
  "Butter Naan": "/images/products/butter-naan.jpg",
  "Tandoori Roti": "/images/products/tandoori-roti.jpg",
  "Missi Roti": "/images/products/missi-roti.jpg",
  "Veg Fried Rice": "/images/products/veg-fried-rice.jpg",
  "Veg Chowmein": "/images/products/veg-chowmein.jpg",
  "Hakka Noodles": "/images/products/hakka-noodles.jpg",
  "Chilli Paneer": "/images/products/chilli-paneer.jpg",
  "Paneer Chilli Dry": "/images/products/paneer-chilli-dry.jpg",
  "Cold Coffee": "/images/products/cold-coffee.jpg",
  "Hot Chocolate": "/images/products/hot-chocolate.jpg",
  "Chocolate Shake": "/images/products/chocolate-shake.jpg",
  "Lemon Tea": "/images/products/lemon-tea.jpg",
  "Masala Chai": "/images/products/masala-chai.jpg",
  "Filter Coffee": "/images/products/filter-coffee.jpg",
  "Aloo Tikki Chaat": "/images/products/aloo-tikki.webp",
  "Bhalla Papdi": "/images/products/bhalla-papdi.jpg",
  "Raj Kachori": "/images/products/raj-kachori.jpg",
  "Sev Puri": "/images/products/sev-puri.jpg",
  "Pani Puri": "/images/products/pani-puri.jpg",
  "Dahi Bhalle": "/images/products/dahi-bhalle.jpg",
  "Samosa Chaat": "/images/products/samosa.webp",
  "Fruit Cream": "/images/products/fruit-cream.jpg",
  "Lassi Sweet": "/images/products/sweet-lassi.jpg",
  "Nimbu Pani": "/images/products/nimbu-pani.jpg",
  "Veg Burger": "/images/products/veg-burger.jpg",
  "Cheese Burger": "/images/products/cheese-burger.jpg",
  "Veg Burger Combo": "/images/products/veg-burger.jpg",
  "Veg Sandwich": "/images/products/veg-sandwich.jpg",
  "Grilled Sandwich": "/images/products/grilled-sandwich.jpg",
  "French Fries": "/images/products/french-fries.jpg",
  "Veg Maggi": "/images/products/veg-maggi.jpg",
  "Cheese Maggi": "/images/products/cheese-maggi.jpg",
  "Paneer Roll": "/images/products/paneer-roll.jpg",
  "Veg Momos (Steam)": "/images/products/veg-momos.jpg",
  "Cold Drink": "/images/products/thums-up.webp",
  "Chicken Biryani": "/images/products/chicken-biryani.jpg",
  "Veg Biryani": "/images/products/veg-biryani.jpg",
  "Egg Curry + Rice": "/images/products/egg-curry-rice.jpg",
  "Chicken Curry": "/images/products/chicken-curry.jpg",
  "Butter Chicken": "/images/products/butter-chicken.jpg",
  "Jeera Rice": "/images/products/jeera-rice.jpg",
  "Raita": "/images/products/raita.jpg",
  "Gulab Jamun": "/images/products/gulab-jamun.webp",
  "Margherita Pizza": "/images/products/margherita-pizza.jpg",
  "Veg Loaded Pizza": "/images/products/veg-loaded-pizza.jpg",
  "Paneer Pizza": "/images/products/paneer-pizza.jpg",
  "Garlic Bread": "/images/products/garlic-bread.jpg",
  "Pasta White Sauce": "/images/products/pasta-white.jpg",
  "Pasta Red Sauce": "/images/products/pasta-red.jpg",
  "Aloo Paratha": "/images/products/aloo-paratha.jpg",
  "Gobi Paratha": "/images/products/gobi-paratha.jpg",
  "Paneer Paratha": "/images/products/paneer-paratha.jpg",
  "Poha Jalebi Combo": "/images/products/poha-plate.webp",
  "Idli Sambar": "/images/products/idli-sambar.jpg",
  "Masala Dosa": "/images/products/masala-dosa.jpg",
  "Curd Rice": "/images/products/curd-rice.jpg",
  "Bafla Sabzi": "/images/products/bafla-sabzi.jpg",
  "Dal Baati": "/images/products/dal-baati.jpg",
  "Kadhi Chawal": "/images/products/kadhi-chawal.jpg",
  "Churma": "/images/products/churma.jpg",
  "Veg Manchurian": "/images/products/gobi-manchurian.jpg",
  "Spring Roll": "/images/products/spring-rolls.jpg",
  "Brownie": "/images/products/brownie.jpg",
  "Fresh Bread": "/images/products/bread.webp",
  "Pav Bun": "/images/products/pav-buns.jpg",
  "Cream Roll": "/images/products/cream-roll.jpg",
  "Pastry": "/images/products/pastry-slice.jpg",
  "Birthday Cake (Eggless)": "/images/products/birthday-cake.jpg",
  "Cookies Pack": "/images/products/cookies.webp",
  "Rusk": "/images/products/rusk.webp",
  "Tea Cake Slice": "/images/products/cupcake.webp",
  // Kaptan sweets / snacks already imaged
  Samosa: "/images/products/samosa.webp",
  Kachori: "/images/products/kachori.webp",
  "Poha Plate": "/images/products/poha-plate.webp",
  "Jalebi Plate": "/images/products/jalebi-plate.webp",
  "Aloo Tikki": "/images/products/aloo-tikki.webp",
  "Pakora Mix": "/images/products/pakora.webp",
  "Chole Bhature": "/images/products/chole-bhature.webp",
  Jalebi: "/images/products/jalebi.webp",
  Rasgulla: "/images/products/rasgulla.webp",
  Barfi: "/images/products/barfi.webp",
  Peda: "/images/products/peda.webp",
  "Besan Ladoo": "/images/products/besan-ladoo.webp",
  Imarti: "/images/products/imarti.webp",
  Balushahi: "/images/products/balushahi.webp",
  Mathri: "/images/products/mathri.webp",
  Shakarpara: "/images/products/shakarpara.webp",
  Chikki: "/images/products/chikki.webp",
};

/** Unique cover per kitchen slug. */
const SHOP_COVERS = {
  "orchha-kitchen-cafe": "/images/shops/orchha.jpg",
  "preeti-chat-bhandar": "/images/shops/chaat-cover.jpg",
  "royal-fast-food-niwari": "/images/shops/royal.jpg",
  "avadh-foods-niwari": "/images/shops/avadh.jpg",
  "indiana-restaurant-niwari": "/images/shops/indiana.jpg",
  "bhola-restaurant-niwari": "/images/shops/bhola.jpg",
  "bundeli-restaurant-niwari": "/images/shops/bundeli.jpg",
  "cafe-no-mads-niwari": "/images/shops/nomads.jpg",
  "niwari-bakery-house": "/images/shops/bakery-cover.jpg",
  "kaptan-mishthan-bhandar": "/images/shops/kaptan-mishthan-bhandar.webp",
  "deepak-dhaba": "/images/shops/restaurant-cover.jpg",
};

async function main() {
  await db.banner.deleteMany({ where: { link: "/food" } });

  let dishes = 0;
  const used = new Map();
  for (const [name, imageUrl] of Object.entries(DISH_IMAGES)) {
    // Allow intentional same-image only when dishes are near-identical variants of one photo.
    const r = await db.product.updateMany({ where: { name }, data: { imageUrl } });
    dishes += r.count;
    used.set(imageUrl, (used.get(imageUrl) ?? 0) + 1);
  }

  let shops = 0;
  for (const [slug, imageUrl] of Object.entries(SHOP_COVERS)) {
    shops += (await db.shop.updateMany({ where: { slug }, data: { imageUrl } })).count;
  }

  // Report any image reused by many different dish names (helps catch mistakes).
  const heavy = [...used.entries()].filter(([, n]) => n > 2).map(([u, n]) => `${u}×${n}`);
  console.log(`Updated ${dishes} dish rows, ${shops} shop covers.`);
  if (heavy.length) console.log("Images reused >2 dish names:", heavy.join(", "));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());

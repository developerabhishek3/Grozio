/**
 * Assign unique product images where different SKUs were incorrectly sharing one photo.
 * Usage: node scripts/fix-shared-images.mjs
 */
import { PrismaClient } from "@prisma/client";
import { existsSync } from "fs";
import { join } from "path";

const db = new PrismaClient();

/** Exact product name → image stem under public/images/products */
const UNIQUE = {
  Kiwi: "kiwi",
  Muskmelon: "muskmelon",
  Pineapple: "pineapple",
  Watermelon: "watermelon",
  Chickoo: "chickoo",
  Potato: "potato",
  "Chaat Masala": "chaat-masala",
  "Chicken Masala": "chicken-masala",
  "Sambar Masala": "sambar-masala",
  "Oregano Seasoning": "oregano",
  "Pav Bhaji Masala": "pav-bhaji-masala",
  "Meat Masala": "meat-masala",
  Ajwain: "ajwain",
  "Fennel Seeds": "saunf",
  "Fenugreek Seeds": "methi-dana",
  "Broken Wheat (Dalia)": "daliya",
  "Wheat Daliya": "daliya",
  "Idli Rava": "idli-rava",
  "Bajra Flour": "bajra-flour",
  "Jowar Flour": "jowar-flour",
  "Corn Flakes": "corn-flakes",
  "Rice Flour": "rice-flour",
  "Corn Flour": "corn-flour",
  "Black Chana": "black-chana",
  "Green Moong Whole": "green-moong",
  "Soya Chunks": "soya-chunks",
  "Rock Salt": "rock-salt",
  "Kasuri Methi": "kasuri-methi",
  "Soyabean Oil": "soyabean-oil",
  Tofu: "tofu",
  Appy: "appy",
  Maaza: "maaza",
  "Coca-Cola": "coca-cola",
  Pepsi: "pepsi",
  "Soda Water": "soda-water",
  Horlicks: "horlicks",
  Complan: "complan",
  "Real Mixed Fruit Juice": "mixed-juice",
  "Tang Orange": "tang",
  "Mineral Water 500ml": "water-500",
  "Bourbon Biscuits": "bourbon",
  "Hide & Seek": "hide-seek",
  "Bingo Mad Angles": "bingo-chips",
  "Too Yumm Chips": "too-yumm",
  "Instant Noodles Cup": "cup-noodles",
  "Yippee Noodles": "yippee",
  "Haldiram's Sev": "sev",
  "Navratan Mixture": "navratan",
  "Schezwan Chutney": "schezwan",
  "Coconut Barfi": "coconut-barfi",
  Kalakand: "kalakand",
  "Boondi Ladoo": "boondi-ladoo",
  "Mysore Pak": "mysore-pak",
  "Milk Cake": "milk-cake",
  "Dry Fruit Mix": "dry-fruit-mix",
  Shrikhand: "shrikhand",
  Deodorant: "deo-spray",
  "Dettol Soap": "dettol-soap",
  "Shaving Cream": "shaving-cream",
  "Baby Powder": "baby-powder",
  Conditioner: "conditioner",
  "Cotton Buds": "cotton-buds",
  "Lip Balm": "lip-balm",
  "Nail Cutter": "nail-cutter",
  Razor: "razor",
  "Battery AA": "battery-aa",
  "Candle Pack": "candles",
  "Fabric Conditioner": "fabric-conditioner",
  "Glass Cleaner": "glass-cleaner",
  "Dish Scrub Pad": "scrub-pad",
  "Dustbin Small": "dustbin",
  "Mop Refill": "mop-refill",
  "Washing Bar Soap": "washing-soap",
  "Chart Paper": "chart-paper",
  "File Folder": "file-folder",
  "Marker Pen": "marker-pen",
  "Sketch Pens": "sketch-pens",
  "White Board Marker": "whiteboard-marker",
  Stapler: "stapler",
  "Stapler Pins": "stapler-pins",
  "Fevi Stick Jumbo": "fevi-jumbo",
  Croissant: "croissant",
  Donut: "donut",
  "Fruit Cake": "fruit-cake",
  "Bread Stick": "bread-stick",
  "Tea Cake Slice": "tea-cake",
  "Hot Water Bag": "hot-water-bag",
  "Elastic Bandage": "elastic-bandage",
  Betadine: "betadine",
  "Eno Sachet": "eno",
  "Iodex Balm": "iodex",
  "Vicks Inhaler": "vicks-inhaler",
  "Full Cream Milk": "full-cream-milk",
  "Milk Powder": "milk-powder",
  "Processed Cheese": "processed-cheese",
};

function resolveUrl(stem) {
  const root = join(process.cwd(), "public", "images", "products");
  for (const ext of ["webp", "jpg", "png"]) {
    if (existsSync(join(root, `${stem}.${ext}`))) return `/images/products/${stem}.${ext}`;
  }
  return null;
}

const products = await db.product.findMany({
  where: { active: true, name: { in: Object.keys(UNIQUE) } },
  select: { id: true, name: true, imageUrl: true },
});

let updated = 0;
let missing = 0;
for (const p of products) {
  const stem = UNIQUE[p.name];
  const url = resolveUrl(stem);
  if (!url) {
    console.log("missing file for", p.name, stem);
    missing++;
    continue;
  }
  if (p.imageUrl === url) continue;
  await db.product.update({ where: { id: p.id }, data: { imageUrl: url } });
  updated++;
}

// Report remaining shared images across different names
const all = await db.product.findMany({
  where: { active: true, imageUrl: { not: null } },
  select: { name: true, imageUrl: true },
});
const byImg = new Map();
for (const p of all) {
  if (!byImg.has(p.imageUrl)) byImg.set(p.imageUrl, new Set());
  byImg.get(p.imageUrl).add(p.name);
}
const shared = [...byImg.entries()].filter(([, names]) => names.size > 1);
console.log(`Updated ${updated} products. Missing files: ${missing}.`);
console.log(`Remaining shared images across different names: ${shared.length}`);
for (const [img, names] of shared.sort((a, b) => b[1].size - a[1].size).slice(0, 20)) {
  console.log(`  ${img}: ${[...names].join(" | ")}`);
}

await db.$disconnect();

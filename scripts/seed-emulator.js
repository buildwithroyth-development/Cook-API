// Fills the local Firebase emulator with the shop's catalogue, sample orders and an admin login.
//   npm run emulators        (in one terminal)
//   npm run seed:emulator    (in another)
// Products come from scripts/seed-data.js, photos from the storefront (../Cook-frontend/public/images).
// Runs again from scratch each time: it also removes customers, orders and reviews.
// It refuses to run against a real Firebase project.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error("This only runs against the emulator. Set FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST in .env.");
  process.exit(1);
}

const { auth, db } = await import("../src/config/firebase.js");
const { saveImage } = await import("../src/services/image.service.js");
const { addProducts } = await import("../src/services/product.service.js");
const { parseProduct } = await import("../src/validators/product.js");

const { default: SEED } = await import("./seed-data.js");
const FRONTEND = fileURLToPath(new URL("../../Cook-frontend/", import.meta.url));
if (!existsSync(FRONTEND + "public/images")) console.warn("Cook-frontend/public/images not found: products will have no photos.");

// The storefront's sample products: a standard pack, and a family pack at about 1.9 times the price.
const CATS = SEED.categories;
const PRODUCTS = SEED.products.map(([cat, name, price, mrp, img], i) => {
  const [desc, ingredients, shelf] = SEED.notes[cat];
  const variants = [{ w: "Standard pack", p: price, mrp: mrp || null }];
  if (cat !== "kitchenware") variants.push({ w: "Family pack (2×)", p: Math.round((price * 1.9) / 5) * 5, mrp: mrp ? Math.round((mrp * 2) / 5) * 5 : null });
  return { name, cat, desc, ingredients, shelf, img: img ? "STORE_536/products/" + img : "", variants, stock: variants.map((_, k) => 18 + ((i * 5 + k * 9) % 62)) };
});

const ADMIN_EMAIL = "admin@cook.local";
const ADMIN_PASSWORD = "cookadmin123";

// ---- start clean ----
for (const name of ["products", "categories", "images", "orders", "counters", "coupons", "combos", "customers", "checkouts", "loginCodes", "reviews", "subscribers", "messages", "settings", "meta", "passwordResets"]) {
  await db.recursiveDelete(db.collection(name));
}

// ---- photos: stored in Firestore like the panel's uploads ----
const TYPES = [
  ["image/jpeg", (b) => b[0] === 0xff && b[1] === 0xd8],
  ["image/png", (b) => b[0] === 0x89 && b[1] === 0x50],
  ["image/webp", (b) => b.toString("ascii", 8, 12) === "WEBP"],
];
const uploaded = new Map();
async function photo(path) {
  if (!path) return "";
  if (uploaded.has(path)) return uploaded.get(path);
  const file = FRONTEND + "public/images/" + path;
  if (!existsSync(file)) return "";
  const data = readFileSync(file);
  const type = TYPES.find(([, test]) => test(data))?.[0];
  const url = type ? (await saveImage(type, data)).url : "";
  uploaded.set(path, url);
  return url;
}

// ---- categories: same ids (slugs) as the storefront ----
const now = new Date().toISOString();
for (const c of CATS) {
  await db.collection("categories").doc(c.slug).create({ name: c.name, image: await photo(c.img), visible: true, createdAt: now });
}

// ---- products ----
const items = [];
for (const p of PRODUCTS) {
  items.push(
    parseProduct({
      name: p.name,
      categoryId: p.cat,
      image: await photo(p.img),
      description: p.desc,
      ingredients: p.ingredients,
      shelfLife: p.shelf,
      offer: { pct: 0 },
      sizes: p.variants.map((v, k) => ({ w: v.w, price: v.p, mrp: v.mrp, stock: p.stock[k] ?? 0 })),
    }),
  );
}
const ids = await addProducts(items);
const products = items.map((p, k) => ({ ...p, id: ids[k] }));
const idOf = new Map(products.map((p) => [p.name, p.id]));

// ---- coupons and combos ----
for (const c of SEED.coupons) await db.collection("coupons").doc(c.code).set({ ...c, used: 0, createdAt: now });
for (const c of SEED.combos) {
  const itemIds = c.items.map((n) => idOf.get(n)).filter(Boolean);
  if (itemIds.length === c.items.length) await db.collection("combos").add({ name: c.name, desc: c.desc, price: c.price, items: itemIds, active: true, createdAt: now });
}
// "New & trending" on the home page lists the newest products: mark the trending ones as newest.
for (const [k, n] of SEED.trending.entries()) {
  if (idOf.has(n)) await db.collection("products").doc(idOf.get(n)).update({ createdAt: new Date(Date.now() + 60e3 * (k + 1)).toISOString() });
}

// ---- sample orders over the last three weeks (fixed pattern, so each run looks the same) ----
const NAMES = ["Lakshmi R", "Ravi Kumar", "Divya S", "Priya M", "Karthik V", "Anitha J", "Suresh B", "Meena K", "Arun P", "Kavya N"];
const PAYS = ["UPI", "UPI", "COD", "Card"];
const SOURCES = ["Website", "Website", "WhatsApp", "Phone"];
const day = (ago) => new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10);
const batch = db.batch();
for (let n = 0; n < 36; n++) {
  const ago = Math.floor(n * 0.6);
  const lines = [0, 1, 2].slice(0, 1 + (n % 3)).map((k) => {
    const p = products[(n * 7 + k * 11) % products.length];
    const size = p.sizes[(n + k) % p.sizes.length];
    return { pid: p.id, name: `${p.name} (${size.w})`, q: 1 + ((n + k) % 3), price: size.price };
  });
  const sub = lines.reduce((a, l) => a + l.price * l.q, 0);
  const total = sub + (sub >= 499 ? 0 : 50);
  const status = n % 17 === 5 ? "Cancelled" : ago <= 1 ? "New" : ago <= 3 ? "Packed" : "Delivered";
  const pay = PAYS[n % PAYS.length];
  const paid = pay !== "COD" || status === "Delivered" ? total : 0;
  const hour = 9 + ((n * 5) % 11);
  batch.set(db.collection("orders").doc(String(10400 + 36 - n)), {
    date: day(ago),
    time: `${hour > 12 ? hour - 12 : hour}:${String((n * 13) % 60).padStart(2, "0")} ${hour >= 12 ? "pm" : "am"}`,
    status,
    name: NAMES[n % NAMES.length],
    phone: `98${String(45678901 + n * 1373).slice(0, 8)}`,
    pay,
    source: SOURCES[n % SOURCES.length],
    lines,
    total,
    paid,
    createdAt: now,
  });
}
batch.set(db.collection("counters").doc("orders"), { last: 10436 });
await batch.commit();
// Best sellers on the home page follow how many packs each product has sold.
const soldBy = new Map();
for (let n = 0; n < 36; n++) [0, 1, 2].slice(0, 1 + (n % 3)).forEach((k) => {
  const p = products[(n * 7 + k * 11) % products.length];
  soldBy.set(p.id, (soldBy.get(p.id) ?? 0) + 1 + ((n + k) % 3));
});
for (const [id, sold] of soldBy) await db.collection("products").doc(id).update({ sold });

// ---- admin login ----
const existing = await auth.getUserByEmail(ADMIN_EMAIL).catch(() => null);
const admin = existing
  ? await auth.updateUser(existing.uid, { password: ADMIN_PASSWORD })
  : await auth.createUser({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, emailVerified: true });
await auth.setCustomUserClaims(admin.uid, { admin: true });

console.log(`Loaded ${CATS.length} categories, ${products.length} products, ${uploaded.size} photos, ${SEED.coupons.length} coupons, ${SEED.combos.length} combos and 36 sample orders.`);
console.log(`Admin sign-in: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
process.exit(0);

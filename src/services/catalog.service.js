// What the storefront shows: visible categories and products with today's prices,
// combos, active coupons and the shop's delivery rules.
import { db } from "../config/firebase.js";
import { RULES } from "../config/shop.js";
import { indiaDate } from "../utils/dates.js";
import { offerActive, packPrice } from "./pricing.js";
import { paymentMode } from "./razorpay.js";
import { getAllPhoto, getContent, getSettings } from "./settings.service.js";

const asList = (snapshot) => snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));

export function publicProduct(p, today) {
  const onOffer = offerActive(p.offer, today);
  return {
    id: p.id,
    name: p.name,
    categoryId: p.categoryId,
    image: p.image || "",
    description: p.description || "",
    ingredients: p.ingredients || "",
    shelfLife: p.shelfLife || "",
    sizes: p.sizes.map((s) => ({ w: s.w, ...packPrice(s, p.offer, today), stock: s.stock })),
    offer: onOffer ? { pct: p.offer.pct, tag: p.offer.tag || "" } : null,
    rating: p.reviewCount ? Math.round((p.ratingSum / p.reviewCount) * 10) / 10 : 0,
    reviewCount: p.reviewCount || 0,
    sold: p.sold || 0,
    createdAt: p.createdAt || "",
  };
}

export async function getCatalog() {
  const today = indiaDate();
  const [[categories, products, combos, coupons], content, settings, allProducts] = await Promise.all([
    Promise.all(["categories", "products", "combos", "coupons"].map((name) => db.collection(name).get().then(asList))),
    getContent(),
    getSettings(),
    getAllPhoto(),
  ]);
  const shownCategories = categories.filter((c) => c.visible !== false);
  const open = new Set(shownCategories.map((c) => c.id));
  const shownProducts = products.filter((p) => p.visible !== false && open.has(p.categoryId)).map((p) => publicProduct(p, today));
  const sold = new Set(shownProducts.map((p) => p.id));
  return {
    categories: shownCategories.map(({ id, name, image = "" }) => ({ id, name, image })).sort((a, b) => a.name.localeCompare(b.name)),
    products: shownProducts.sort((a, b) => a.name.localeCompare(b.name)),
    combos: combos
      .filter((c) => c.active !== false && c.items.every((id) => sold.has(id)))
      .map(({ id, name, desc = "", price, items }) => ({ id, name, desc, price, items })),
    coupons: coupons
      .filter((c) => c.active)
      .map(({ id, code = id, type, value, min, max = null, desc, firstOrderOnly = false }) => ({ code, type, value, min, max, desc, firstOrderOnly })),
    content,
    settings: { ...RULES, payment: paymentMode(), cod: settings.cod, storeName: settings.storeName, gstin: settings.gstin, fssai: settings.fssai, allImage: allProducts.image },
  };
}

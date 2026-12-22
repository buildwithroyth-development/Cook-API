// Prices, offers, coupons and delivery. Pure functions: the server uses them to bill an order,
// and the catalogue sends the same numbers to the storefront.
import { RULES } from "../config/shop.js";
import { httpError } from "../utils/httpError.js";

export function offerActive(offer, today) {
  if (!offer?.pct) return false;
  return (!offer.start || offer.start <= today) && (!offer.end || offer.end >= today);
}

// The price a shopper pays for one pack today, and the higher price to show struck out (or null).
export function packPrice(size, offer, today) {
  if (offerActive(offer, today)) {
    const price = Math.max(1, Math.round((size.price * (100 - offer.pct)) / 100));
    return { price, mrp: Math.max(size.mrp ?? 0, size.price) };
  }
  return { price: size.price, mrp: size.mrp && size.mrp > size.price ? size.mrp : null };
}

// What a coupon takes off. Returns { disc, freeShip } or throws a message the shopper can act on.
export function applyCoupon(coupon, sub, { firstOrder }) {
  if (!coupon || !coupon.active) throw httpError(400, "Invalid or expired coupon");
  if (coupon.firstOrderOnly && !firstOrder) throw httpError(400, `${coupon.code} is only for your first order`);
  if (sub < coupon.min) throw httpError(400, `Add ₹${coupon.min - sub} more to use ${coupon.code}`);
  if (coupon.type === "percent") return { disc: Math.min(Math.round((sub * coupon.value) / 100), coupon.max || Infinity), freeShip: false };
  if (coupon.type === "flat") return { disc: Math.min(coupon.value, sub), freeShip: false };
  if (coupon.type === "ship") return { disc: 0, freeShip: true };
  throw httpError(400, "Invalid or expired coupon");
}

// The saving from combos. A combo is earned when the cart holds every one of its products in the
// first (standard) pack; two of each earns it twice. Each pack counts towards one combo only,
// and the biggest saving is taken first.
export function comboSavings(lines, products, combos, today) {
  const left = new Map();
  const standard = new Map();
  for (const line of lines) {
    const product = products.get(line.pid);
    if (product.sizes[0]?.w !== line.w) continue;
    left.set(line.pid, (left.get(line.pid) ?? 0) + line.q);
    standard.set(line.pid, packPrice(product.sizes[0], product.offer, today).price);
  }
  const offers = combos
    .filter((c) => c.active !== false && c.items.every((id) => left.has(id)))
    .map((c) => ({ ...c, saving: c.items.reduce((total, id) => total + standard.get(id), 0) - c.price }))
    .filter((c) => c.saving > 0)
    .sort((a, b) => b.saving - a.saving || a.name.localeCompare(b.name));

  const earned = [];
  for (const combo of offers) {
    const q = Math.min(...combo.items.map((id) => left.get(id)));
    if (q < 1) continue;
    for (const id of combo.items) left.set(id, left.get(id) - q);
    earned.push({ id: combo.id, name: combo.name, q, saving: combo.saving * q });
  }
  return earned;
}

// Bills a cart against the products as they are now. `products` maps id -> product document.
// Checks that each item is on sale and in stock. Returns the lines and totals to save on the order.
export function priceCart(items, products, { coupon = null, firstOrder = false, express = false, combos = [], today }) {
  const lines = items.map(({ id, w, q }) => {
    const product = products.get(id);
    if (!product || product.visible === false) throw httpError(409, "An item in your cart is no longer sold. Please remove it.");
    const size = product.sizes.find((s) => s.w === w);
    if (!size) throw httpError(409, `${product.name} (${w}) is no longer sold. Please remove it.`);
    if (size.stock < q) {
      throw httpError(409, size.stock > 0 ? `Only ${size.stock} of ${product.name} (${w}) left. Please lower the quantity.` : `${product.name} (${w}) is sold out. Please remove it.`);
    }
    const { price } = packPrice(size, product.offer, today);
    return { pid: id, product: product.name, w, name: `${product.name} (${w})`, q, price };
  });
  const sub = lines.reduce((total, line) => total + line.price * line.q, 0);
  const earned = comboSavings(lines, products, combos, today);
  const comboDisc = earned.reduce((total, combo) => total + combo.saving, 0);
  // Coupons and free delivery count what the items cost after the combo saving.
  const goods = sub - comboDisc;
  const { disc, freeShip } = coupon ? applyCoupon(coupon, goods, { firstOrder }) : { disc: 0, freeShip: false };
  const ship = (goods >= RULES.freeDeliveryAbove || freeShip ? 0 : RULES.deliveryFee) + (express ? RULES.expressFee : 0);
  return { lines, sub, combos: earned, comboDisc, disc, ship, total: goods - disc + ship, coupon: coupon ? coupon.code : "" };
}

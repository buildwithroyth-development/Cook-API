import { httpError } from "../utils/httpError.js";

const fail = (message) => {
  throw httpError(400, message);
};

function text(value, label, max = 120) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") fail(`${label} must be text`);
  const clean = value.trim();
  if (clean.length > max) fail(`${label} is too long (at most ${max} characters)`);
  return clean;
}

function date(value, label) {
  const clean = text(value, label, 10);
  if (!clean) return "";
  const parsed = new Date(`${clean}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== clean) fail(`${label} is not a valid date`);
  return clean;
}

const isPrice = (n) => typeof n === "number" && Number.isFinite(n) && n > 0 && n <= 1_000_000;

function size(input) {
  const w = text(input?.w, "Pack size", 40);
  const { price, mrp = null, stock = 0 } = input ?? {};
  if (!w || !isPrice(price)) fail("Enter a size and a price for each pack");
  if (mrp !== null && !isPrice(mrp)) fail("MRP must be a price");
  if (mrp !== null && mrp < price) fail("MRP cannot be lower than the selling price");
  return { w, price, mrp, stock: count(stock), batch: text(input.batch, "Batch number", 40), expiry: date(input.expiry, "Expiry") };
}

function offer(input) {
  const pct = input?.pct ?? 0;
  if (!Number.isInteger(pct) || pct < 0 || pct > 90) fail("Discount must be a whole number from 0 to 90");
  const start = date(input?.start, "Offer start");
  const end = date(input?.end, "Offer end");
  if (start && end && end < start) fail("The offer ends before it starts");
  return { pct, tag: text(input?.tag, "Offer label", 40), start, end };
}

export function image(value) {
  const url = text(value, "Photo link", 1000);
  const uploaded = /^\/api\/images\/[A-Za-z0-9]+$/.test(url);
  if (url && !uploaded && !/^https?:\/\//i.test(url)) fail("Photo link must start with http:// or https://");
  return url;
}

export function visibility(value) {
  if (typeof value !== "boolean") fail("visible must be true or false");
  return value;
}

function count(value) {
  if (!Number.isInteger(value) || value < 0) fail("Stock must be a whole number, 0 or more");
  return value;
}

export const MAX_STOCK_CHANGES = 200;

// Stock-take edits: each names a pack and carries only the fields that changed.
export function parseStockChanges(body) {
  const changes = body?.changes;
  if (!Array.isArray(changes) || !changes.length) fail("There is nothing to save");
  if (changes.length > MAX_STOCK_CHANGES) fail(`Save at most ${MAX_STOCK_CHANGES} packs at a time`);
  return changes.map((change) => {
    const productId = text(change?.productId, "Product", 80);
    const w = text(change?.w, "Pack size", 40);
    if (!/^[A-Za-z0-9_-]+$/.test(productId) || !w) fail("Each change needs a product and a pack size");
    const fields = {};
    if (change.stock !== undefined) fields.stock = count(change.stock);
    if (change.batch !== undefined) fields.batch = text(change.batch, "Batch number", 40);
    if (change.expiry !== undefined) fields.expiry = date(change.expiry, "Expiry");
    if (!Object.keys(fields).length) fail("There is nothing to save");
    return { productId, w, fields };
  });
}

// Returns only the known fields, so nothing else from the request reaches Firestore.
export function parseProduct(body) {
  const name = text(body?.name, "Product name");
  if (!name) fail("Enter a product name");

  const categoryId = text(body.categoryId, "Category", 80);
  if (!categoryId || categoryId.includes("/")) fail("Choose a category");

  if (!Array.isArray(body.sizes) || body.sizes.length < 1) fail("Add at least one pack size");
  if (body.sizes.length > 10) fail("A product can have at most 10 pack sizes");
  const sizes = body.sizes.map(size);
  if (new Set(sizes.map((s) => s.w.toLowerCase())).size < sizes.length) fail("Two packs have the same size");

  return {
    name,
    categoryId,
    image: image(body.image),
    shelfLife: text(body.shelfLife, "Shelf life", 60),
    description: text(body.description, "Description", 2000),
    ingredients: text(body.ingredients, "Ingredients", 2000),
    visible: body.visible === undefined ? true : visibility(body.visible),
    offer: offer(body.offer),
    sizes,
  };
}

import { db } from "../config/firebase.js";
import { httpError } from "../utils/httpError.js";
import { productId } from "../utils/productId.js";
import { assertCategory } from "./category.service.js";
import { discardImage } from "./image.service.js";

const products = db.collection("products");
const counter = db.collection("counters").doc("products");
const toProduct = (doc) => ({ id: doc.id, ...doc.data() });
const missing = () => httpError(404, "Product not found");

export async function listProducts() {
  const snapshot = await products.orderBy("name").get();
  return snapshot.docs.map(toProduct);
}

export async function getProduct(id) {
  const doc = await products.doc(id).get();
  if (!doc.exists) throw missing();
  return toProduct(doc);
}

// Saves new products under the next codes. The counter only goes up, so the code of
// a deleted product is never given to another. `alsoWrite` joins the same transaction.
export function addProducts(items, alsoWrite) {
  return db.runTransaction(async (transaction) => {
    const last = (await transaction.get(counter)).data()?.last ?? 0;
    const now = new Date().toISOString();
    const ids = items.map((data, i) => {
      const id = productId(last + 1 + i);
      transaction.create(products.doc(id), { ...data, createdAt: now, updatedAt: now });
      return id;
    });
    transaction.set(counter, { last: last + items.length });
    alsoWrite?.(transaction, now);
    return ids;
  });
}

export async function createProduct(data) {
  await assertCategory(data.categoryId);
  const [id] = await addProducts([data]);
  return getProduct(id);
}

// update() fails on a missing document, so it never creates one by accident.
async function change(id, fields) {
  try {
    await products.doc(id).update({ ...fields, updatedAt: new Date().toISOString() });
  } catch (err) {
    if (err.code === 5) throw missing();
    throw err;
  }
  return getProduct(id);
}

export async function updateProduct(id, data) {
  await assertCategory(data.categoryId);
  const before = await getProduct(id);
  const after = await change(id, data);
  if (before.image !== after.image) await discardImage(before.image);
  return after;
}

export const setVisibility = (id, visible) => change(id, { visible });

// A transaction, so only the edited fields change even if a product is being saved elsewhere.
export async function updateStock(changes) {
  const ids = [...new Set(changes.map((c) => c.productId))];
  const updatedAt = new Date().toISOString();
  await db.runTransaction(async (transaction) => {
    const docs = await transaction.getAll(...ids.map((id) => products.doc(id)));
    for (const doc of docs) {
      if (!doc.exists) throw missing();
      const sizes = doc.data().sizes;
      for (const { w, fields } of changes.filter((c) => c.productId === doc.id)) {
        const at = sizes.findIndex((s) => s.w === w);
        if (at < 0) throw httpError(404, `The ${w} pack no longer exists. Reload and try again.`);
        sizes[at] = { ...sizes[at], ...fields };
      }
      transaction.update(doc.ref, { sizes, updatedAt });
    }
  });
}

export async function deleteProduct(id) {
  const { image } = await getProduct(id);
  await products.doc(id).delete();
  await discardImage(image);
}

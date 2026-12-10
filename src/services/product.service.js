import { db } from "../config/firebase.js";
import { httpError } from "../utils/httpError.js";
import { assertCategory } from "./category.service.js";
import { discardImage } from "./image.service.js";

const products = db.collection("products");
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

export async function createProduct(data) {
  await assertCategory(data.categoryId);
  const now = new Date().toISOString();
  const ref = await products.add({ ...data, createdAt: now, updatedAt: now });
  return getProduct(ref.id);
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

export async function deleteProduct(id) {
  const { image } = await getProduct(id);
  await products.doc(id).delete();
  await discardImage(image);
}

import { db } from "../config/firebase.js";
import { httpError } from "../utils/httpError.js";
import { slugify } from "../utils/slugify.js";
import { discardImage } from "./image.service.js";

const categories = db.collection("categories");
const products = db.collection("products");

// Categories saved before photos and the switch existed have neither field.
const toCategory = (doc) => {
  const { name, image = "", visible = true } = doc.data();
  return { id: doc.id, name, image, visible };
};
const missing = () => httpError(404, "Category not found");
const taken = () => httpError(409, "That category already exists");

export async function listCategories() {
  const snapshot = await categories.orderBy("name").get();
  return snapshot.docs.map(toCategory);
}

async function getCategory(id) {
  const doc = await categories.doc(id).get();
  if (!doc.exists) throw missing();
  return toCategory(doc);
}

// Names are compared by their slug, so "Instant Mix" and "instant  mix" are the same.
async function assertFreeName(name, ownId) {
  const slug = slugify(name);
  const all = await listCategories();
  if (all.some((c) => c.id !== ownId && slugify(c.name) === slug)) throw taken();
  return all;
}

export async function createCategory(data) {
  const all = await assertFreeName(data.name);
  const slug = slugify(data.name);
  // A renamed category keeps its old id, so the slug may be in use under another name.
  const ref = all.some((c) => c.id === slug) ? categories.doc() : categories.doc(slug);
  try {
    await ref.create({ ...data, visible: true, createdAt: new Date().toISOString() });
  } catch (err) {
    if (err.code === 6) throw taken();
    throw err;
  }
  return getCategory(ref.id);
}

// update() fails on a missing document, so it never creates one by accident.
async function change(id, fields) {
  try {
    await categories.doc(id).update(fields);
  } catch (err) {
    if (err.code === 5) throw missing();
    throw err;
  }
  return getCategory(id);
}

// The id stays the same when the name changes, so products keep their category.
export async function updateCategory(id, data) {
  const before = await getCategory(id);
  await assertFreeName(data.name, id);
  const after = await change(id, data);
  if (before.image !== after.image) await discardImage(before.image);
  return after;
}

export const setVisibility = (id, visible) => change(id, { visible });

export async function moveProducts(id, productIds) {
  await getCategory(id);
  const updatedAt = new Date().toISOString();
  const batch = db.batch();
  for (const productId of productIds) batch.update(products.doc(productId), { categoryId: id, updatedAt });
  try {
    await batch.commit();
  } catch (err) {
    if (err.code === 5) throw httpError(404, "Product not found");
    throw err;
  }
}

export async function deleteCategory(id) {
  const { image } = await getCategory(id);
  const used = await products.where("categoryId", "==", id).limit(1).get();
  if (!used.empty) throw httpError(409, "Move or delete the products in this category first");
  await categories.doc(id).delete();
  await discardImage(image);
}

export async function assertCategory(id) {
  const doc = await categories.doc(id).get();
  if (!doc.exists) throw httpError(400, "That category does not exist");
}

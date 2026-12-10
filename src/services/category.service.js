import { db } from "../config/firebase.js";
import { httpError } from "../utils/httpError.js";
import { slugify } from "../utils/slugify.js";

const categories = db.collection("categories");

export async function listCategories() {
  const snapshot = await categories.orderBy("name").get();
  return snapshot.docs.map((doc) => ({ id: doc.id, name: doc.data().name }));
}

export async function createCategory(name) {
  const id = slugify(name);
  if (!id) throw httpError(400, "Enter a category name");
  try {
    await categories.doc(id).create({ name, createdAt: new Date().toISOString() });
  } catch (err) {
    if (err.code === 6) throw httpError(409, "That category already exists");
    throw err;
  }
  return { id, name };
}

export async function assertCategory(id) {
  const doc = await categories.doc(id).get();
  if (!doc.exists) throw httpError(400, "That category does not exist");
}

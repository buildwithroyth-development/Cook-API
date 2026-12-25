// Product reviews. Only customers who ordered a product can review it, once each (a second
// review replaces the first). The product keeps a running total so ratings cost nothing to show.
import { FieldValue } from "firebase-admin/firestore";
import { db } from "../config/firebase.js";
import { httpError } from "../utils/httpError.js";
import { getCustomer } from "./customer.service.js";

const reviews = db.collection("reviews");
const products = db.collection("products");

const shown = (r) => ({ name: r.name, rating: r.rating, text: r.text, date: r.createdAt.slice(0, 10) });

export async function listReviews(productId) {
  const snapshot = await reviews.where("productId", "==", productId).get();
  return snapshot.docs
    .map((d) => d.data())
    .filter((r) => !r.hidden)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 50)
    .map(shown);
}

export async function addReview(customerId, { productId, rating, text }) {
  const bought = await db.collection("orders").where("customerId", "==", customerId).get();
  const hasIt = bought.docs.some((d) => d.data().status !== "Cancelled" && d.data().lines.some((l) => l.pid === productId));
  if (!hasIt) throw httpError(403, "You can review products after you have ordered them.");

  const me = await getCustomer(customerId);
  const ref = reviews.doc(`${productId}_${customerId}`);
  const review = await db.runTransaction(async (t) => {
    const [old, product] = await Promise.all([t.get(ref), t.get(products.doc(productId))]);
    if (!product.exists) throw httpError(404, "Product not found");
    // A review the shop hid is not in the product's totals, so writing it again counts as a new one.
    const counted = old.exists && !old.data().hidden;
    const before = counted ? old.data().rating : 0;
    const data = { productId, customerId, name: me.name || "Customer", rating, text, createdAt: new Date().toISOString() };
    t.set(ref, data);
    t.update(product.ref, { ratingSum: FieldValue.increment(rating - before), reviewCount: FieldValue.increment(counted ? 0 : 1) });
    return data;
  });
  return shown(review);
}

// ---- the admin's side ----
export async function listAllReviews() {
  const [snapshot, productDocs] = await Promise.all([reviews.get(), products.get()]);
  const names = new Map(productDocs.docs.map((d) => [d.id, d.data().name]));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data(), hidden: d.data().hidden === true, product: names.get(d.data().productId) ?? "Deleted product" }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// Hiding or deleting a review takes it out of the product's star rating; showing it puts it back.
async function adjust(id, change) {
  const ref = reviews.doc(id);
  await db.runTransaction(async (t) => {
    const doc = await t.get(ref);
    if (!doc.exists) throw httpError(404, "Review not found");
    const review = doc.data();
    const counted = review.hidden !== true;
    const result = change(review, counted);
    const product = await t.get(products.doc(review.productId));
    if (product.exists && result.delta) t.update(product.ref, { ratingSum: FieldValue.increment(result.delta.sum), reviewCount: FieldValue.increment(result.delta.count) });
    result.write(t, ref);
  });
}

export const setReviewHidden = (id, hidden) =>
  adjust(id, (review, counted) => {
    if (hidden === !counted) return { write: () => {} }; // already in that state
    return {
      delta: hidden ? { sum: -review.rating, count: -1 } : { sum: review.rating, count: 1 },
      write: (t, ref) => t.update(ref, { hidden }),
    };
  });

export const deleteReview = (id) =>
  adjust(id, (review, counted) => ({
    delta: counted ? { sum: -review.rating, count: -1 } : null,
    write: (t, ref) => t.delete(ref),
  }));

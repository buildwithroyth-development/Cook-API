// Coupons and combos, managed by the admin. The storefront reads them through the catalogue.
import { db } from "../config/firebase.js";
import { httpError } from "../utils/httpError.js";

const coupons = db.collection("coupons");
const combos = db.collection("combos");
const now = () => new Date().toISOString();

export async function listCoupons() {
  const snapshot = await coupons.get();
  return snapshot.docs.map((d) => ({ code: d.id, used: 0, ...d.data() })).sort((a, b) => b.createdAt?.localeCompare(a.createdAt ?? "") || a.code.localeCompare(b.code));
}

export async function createCoupon(code, data) {
  try {
    await coupons.doc(code).create({ code, ...data, used: 0, createdAt: now() });
  } catch (err) {
    if (err.code === 6) throw httpError(409, `The code ${code} already exists`);
    throw err;
  }
  return { code, used: 0, ...data };
}

export async function updateCoupon(code, data) {
  const ref = coupons.doc(code);
  if (!(await ref.get()).exists) throw httpError(404, "Coupon not found");
  await ref.update({ ...data, updatedAt: now() });
  return { code, ...(await ref.get()).data() };
}

export async function setCouponActive(code, active) {
  return updateCoupon(code, { active });
}

// Old orders keep their coupon code and the amount taken off, so deleting is safe.
export async function deleteCoupon(code) {
  const ref = coupons.doc(code);
  if (!(await ref.get()).exists) throw httpError(404, "Coupon not found");
  await ref.delete();
}

export async function listCombos() {
  const snapshot = await combos.get();
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
}

async function assertProducts(ids) {
  const docs = await db.getAll(...ids.map((id) => db.collection("products").doc(id)));
  const gone = docs.filter((d) => !d.exists);
  if (gone.length) throw httpError(400, "One of the products no longer exists. Reload and try again.");
}

export async function createCombo(data) {
  await assertProducts(data.items);
  const ref = await combos.add({ ...data, createdAt: now() });
  return { id: ref.id, ...data };
}

export async function updateCombo(id, data) {
  const ref = combos.doc(id);
  if (!(await ref.get()).exists) throw httpError(404, "Combo not found");
  await assertProducts(data.items);
  await ref.update({ ...data, updatedAt: now() });
  return { id, ...(await ref.get()).data() };
}

export async function deleteCombo(id) {
  const ref = combos.doc(id);
  if (!(await ref.get()).exists) throw httpError(404, "Combo not found");
  await ref.delete();
}

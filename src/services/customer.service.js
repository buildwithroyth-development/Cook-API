// Shopper accounts, one per email address. The id is derived from the email, so the same
// person can never end up with two accounts.
import { createHash, randomUUID } from "node:crypto";
import { db } from "../config/firebase.js";
import { httpError } from "../utils/httpError.js";

const customers = db.collection("customers");
export const customerId = (email) => createHash("sha256").update(email).digest("hex").slice(0, 24);
const MAX_ADDRESSES = 10;

export function publicCustomer(id, data) {
  const { email, name = "", phone = "", addresses = [], wishlist = [] } = data;
  return { id, email, name, phone, addresses, wishlist };
}

export async function findOrCreateCustomer(email) {
  const ref = customers.doc(customerId(email));
  const now = new Date().toISOString();
  const data = await db.runTransaction(async (t) => {
    const doc = await t.get(ref);
    if (doc.exists) {
      t.update(ref, { lastLoginAt: now });
      return doc.data();
    }
    const fresh = { email, name: "", phone: "", addresses: [], wishlist: [], createdAt: now, lastLoginAt: now };
    t.create(ref, fresh);
    return fresh;
  });
  return publicCustomer(ref.id, data);
}

export async function getCustomer(id) {
  const doc = await customers.doc(id).get();
  if (!doc.exists) throw httpError(401, "Please sign in again");
  return publicCustomer(doc.id, doc.data());
}

async function change(id, fields) {
  try {
    await customers.doc(id).update({ ...fields, updatedAt: new Date().toISOString() });
  } catch (err) {
    if (err.code === 5) throw httpError(401, "Please sign in again");
    throw err;
  }
  return getCustomer(id);
}

export const updateProfile = (id, { name, phone }) => change(id, { name, phone });
export const setWishlist = (id, ids) => change(id, { wishlist: ids });

export async function addAddress(id, address) {
  const { addresses } = await getCustomer(id);
  if (addresses.length >= MAX_ADDRESSES) throw httpError(400, `You can save up to ${MAX_ADDRESSES} addresses`);
  const same = addresses.find((a) => a.line.toLowerCase() === address.line.toLowerCase() && a.pin === address.pin);
  if (same) return getCustomer(id);
  return change(id, { addresses: [...addresses, { id: randomUUID().slice(0, 8), ...address }] });
}

export async function removeAddress(id, addressId) {
  const { addresses } = await getCustomer(id);
  return change(id, { addresses: addresses.filter((a) => a.id !== addressId) });
}

import { db } from "../config/firebase.js";
import { httpError } from "../utils/httpError.js";
import { followOn } from "../validators/order.js";

const orders = db.collection("orders");

// Newest first. The dashboard and reports add these up in the panel, which is fine
// for a small shop; move the totals here if the list ever grows into the thousands.
export async function listOrders() {
  const snapshot = await orders.orderBy("date", "desc").get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

export async function updateOrder(id, change) {
  const ref = orders.doc(id);
  const snapshot = await ref.get();
  if (!snapshot.exists) throw httpError(404, "Order not found");
  const saved = { ...change, ...followOn(snapshot.data(), change) };
  await ref.update({ ...saved, updatedAt: new Date().toISOString() });
  return { id, ...snapshot.data(), ...saved };
}

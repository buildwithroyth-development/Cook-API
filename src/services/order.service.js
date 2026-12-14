import { db } from "../config/firebase.js";

const orders = db.collection("orders");

// Newest first. The dashboard and reports add these up in the panel, which is fine
// for a small shop; move the totals here if the list ever grows into the thousands.
export async function listOrders() {
  const snapshot = await orders.orderBy("date", "desc").get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

// The admin's list of customers: each one with how many orders they have placed and what they spent.
import { db } from "../config/firebase.js";

export async function listCustomers() {
  const [customers, orders] = await Promise.all([db.collection("customers").get(), db.collection("orders").get()]);
  const stats = new Map();
  for (const doc of orders.docs) {
    const o = doc.data();
    if (!o.customerId) continue;
    const s = stats.get(o.customerId) ?? { orders: 0, spent: 0, lastOrder: "" };
    s.orders += 1;
    if (o.status !== "Cancelled" && o.status !== "Refunded") s.spent += o.total;
    if (o.createdAt > s.lastOrder) s.lastOrder = o.createdAt;
    stats.set(o.customerId, s);
  }
  return customers.docs
    .map((d) => {
      const { email, name = "", phone = "", addresses = [], wishlist = [], createdAt = "", lastLoginAt = "" } = d.data();
      return { id: d.id, email, name, phone, addresses, wishlistCount: wishlist.length, createdAt, lastLoginAt, orders: 0, spent: 0, lastOrder: "", ...stats.get(d.id) };
    })
    .sort((a, b) => (b.lastOrder || b.createdAt).localeCompare(a.lastOrder || a.createdAt));
}

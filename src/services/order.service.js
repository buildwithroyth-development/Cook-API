import { FieldValue } from "firebase-admin/firestore";
import { db } from "../config/firebase.js";
import { SHOP } from "../config/shop.js";
import { loadShop } from "./settings.service.js";
import { httpError } from "../utils/httpError.js";
import { orderStatusEmail } from "./emails.js";
import { sendMail } from "./mail.service.js";

const orders = db.collection("orders");
const products = db.collection("products");

// Newest first. The dashboard and reports add these up in the panel, which is fine
// for a small shop; move the totals here if the list ever grows into the thousands.
export async function listOrders() {
  const snapshot = await orders.orderBy("date", "desc").get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

// What the admin's new-order alert asks for every few seconds. Only orders placed after `after`
// are read, so asking often costs next to nothing. Without `after`: nothing, just the time to start from.
export async function newOrdersSince(after) {
  const now = new Date().toISOString();
  if (!after) return { now, orders: [] };
  const snapshot = await orders.where("createdAt", ">", after).orderBy("createdAt").limit(50).get();
  return {
    now,
    orders: snapshot.docs.map((doc) => {
      const { name, total, pay, createdAt } = doc.data();
      return { id: doc.id, name, total, pay, createdAt };
    }),
  };
}

// Where an order may go next. Cancelled and Refunded are final.
export const NEXT = {
  New: ["Packed", "Cancelled"],
  Packed: ["Delivered", "Cancelled"],
  Delivered: ["Refunded"],
  Cancelled: [],
  Refunded: [],
};

// Moves an order to its next step in one transaction, then emails the customer.
// Cancelling puts the stock back. Delivering a cash-on-delivery order marks the cash as collected.
export async function changeStatus(id, status, { now = new Date() } = {}) {
  const ref = orders.doc(String(id));
  const { before, order } = await db.runTransaction(async (t) => {
    const doc = await t.get(ref);
    if (!doc.exists) throw httpError(404, "Order not found");
    const current = doc.data();
    if (!NEXT[current.status]?.includes(status)) {
      const allowed = NEXT[current.status] ?? [];
      throw httpError(409, allowed.length ? `This order is ${current.status}. It can only move to ${allowed.join(" or ")}.` : `This order is ${current.status} and cannot change any more.`);
    }

    const changes = { status, statusAt: now.toISOString(), history: [...(current.history ?? []), { status, at: now.toISOString() }] };
    if (status === "Delivered" && current.paid < current.total) changes.paid = current.total;

    if (status === "Cancelled" && !current.stockShort) {
      const docs = await Promise.all([...new Set(current.lines.map((l) => l.pid))].map((pid) => t.get(products.doc(pid))));
      for (const product of docs) {
        if (!product.exists) continue;
        const sizes = product.data().sizes.map((s) => ({ ...s }));
        let sold = 0;
        for (const line of current.lines.filter((l) => l.pid === product.id)) {
          const size = sizes.find((s) => s.w === line.w);
          if (size) size.stock += line.q;
          sold += line.q;
        }
        t.update(product.ref, { sizes, sold: FieldValue.increment(-sold), updatedAt: now.toISOString() });
      }
    }
    t.update(ref, changes);
    return { before: current.status, order: { id: doc.id, ...current, ...changes } };
  });

  await loadShop();
  const mail = orderStatusEmail(order);
  if (mail) await sendMail({ to: order.email, ...mail, replyTo: SHOP.email });
  return { order, from: before };
}

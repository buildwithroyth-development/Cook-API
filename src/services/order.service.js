import { FieldValue } from "firebase-admin/firestore";
import { db } from "../config/firebase.js";
import { SHOP } from "../config/shop.js";
import { loadShop } from "./settings.service.js";
import { httpError } from "../utils/httpError.js";
import { followOn } from "../validators/order.js";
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

// Where an order may go next. Refunded is final, and a cancelled order can only be refunded,
// because its stock has already gone back on the shelf.
export const NEXT = {
  New: ["Packed", "Delivered", "Cancelled", "Refunded"],
  Packed: ["Delivered", "Cancelled", "Refunded"],
  Delivered: ["Refunded"],
  Cancelled: ["Refunded"],
  Refunded: [],
};

// Saves a new status, an amount paid, or both, in one transaction. Cancelling or refunding an order
// that was never delivered puts the stock back. The customer is emailed when the status changes.
export async function updateOrder(id, change, { now = new Date() } = {}) {
  const ref = orders.doc(String(id));
  const { before, order } = await db.runTransaction(async (t) => {
    const doc = await t.get(ref);
    if (!doc.exists) throw httpError(404, "Order not found");
    const current = doc.data();
    const { status, ...rest } = change;
    const moving = status !== undefined && status !== current.status;
    if (moving && !NEXT[current.status]?.includes(status)) {
      const allowed = NEXT[current.status] ?? [];
      throw httpError(409, allowed.length ? `This order is ${current.status}. It can only move to ${allowed.join(" or ")}.` : `This order is ${current.status} and cannot change any more.`);
    }

    const changes = { ...rest, updatedAt: now.toISOString() };
    if (moving) {
      Object.assign(changes, followOn(current, change), {
        status,
        statusAt: now.toISOString(),
        history: [...(current.history ?? []), { status, at: now.toISOString() }],
      });
    }

    const notSent = ["New", "Packed"].includes(current.status);
    if (moving && notSent && ["Cancelled", "Refunded"].includes(status) && !current.stockShort) {
      const lines = current.lines ?? [];
      const docs = await Promise.all([...new Set(lines.map((l) => l.pid))].filter(Boolean).map((pid) => t.get(products.doc(pid))));
      for (const product of docs) {
        if (!product.exists) continue;
        const sizes = product.data().sizes.map((s) => ({ ...s }));
        let sold = 0;
        for (const line of lines.filter((l) => l.pid === product.id)) {
          const size = sizes.find((s) => s.w === line.w);
          if (size) size.stock += line.q;
          sold += line.q;
        }
        t.update(product.ref, { sizes, sold: FieldValue.increment(-sold), updatedAt: now.toISOString() });
      }
    }
    t.update(ref, changes);
    return { before: current, order: { id: doc.id, ...current, ...changes } };
  });

  // Orders typed in by hand have no email address, and there is nothing to say about
  // refunding an order that was never paid for.
  const nothingToRefund = order.status === "Refunded" && !(before.paid > 0);
  if (order.status !== before.status && order.email && !nothingToRefund) {
    await loadShop();
    const mail = orderStatusEmail(order);
    if (mail) await sendMail({ to: order.email, ...mail, replyTo: SHOP.email });
  }
  return order;
}

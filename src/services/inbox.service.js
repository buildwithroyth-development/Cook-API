// The newsletter list and messages sent from the website's contact form.
import { createHash } from "node:crypto";
import { db } from "../config/firebase.js";
import { httpError } from "../utils/httpError.js";
import { SHOP } from "../config/shop.js";
import { contactMessageEmail, welcomeEmail } from "./emails.js";
import { listCoupons } from "./offer.service.js";
import { sendMail } from "./mail.service.js";
import { loadShop } from "./settings.service.js";

const idOf = (email) => createHash("sha256").update(email).digest("hex").slice(0, 24);

// The code the welcome email offers: a live first-order coupon, if there is one.
async function welcomeCoupon() {
  const coupons = await listCoupons();
  return coupons.find((c) => c.active && c.firstOrderOnly) ?? null;
}

// Saying yes twice is fine: the welcome email goes out only the first time.
export async function subscribe(email) {
  const ref = db.collection("subscribers").doc(idOf(email));
  try {
    await ref.create({ email, createdAt: new Date().toISOString() });
  } catch (err) {
    if (err.code === 6) return { subscribed: true };
    throw err;
  }
  await loadShop();
  await sendMail({ to: email, ...welcomeEmail(await welcomeCoupon()), replyTo: SHOP.email });
  return { subscribed: true };
}

export async function receiveMessage(message) {
  await db.collection("messages").add({ ...message, read: false, createdAt: new Date().toISOString() });
  const replyTo = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(message.contact) ? message.contact : undefined;
  await loadShop();
  await sendMail({ to: SHOP.alertEmail, ...contactMessageEmail(message), replyTo });
  return { received: true };
}

// ---- the admin's side ----
export async function listMessages() {
  const snapshot = await db.collection("messages").get();
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data(), read: d.data().read === true })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function setMessageRead(id, read) {
  const ref = db.collection("messages").doc(id);
  if (!(await ref.get()).exists) throw httpError(404, "Message not found");
  await ref.update({ read });
  return { id, read };
}

export async function deleteMessage(id) {
  const ref = db.collection("messages").doc(id);
  if (!(await ref.get()).exists) throw httpError(404, "Message not found");
  await ref.delete();
}

export async function listSubscribers() {
  const snapshot = await db.collection("subscribers").get();
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function deleteSubscriber(id) {
  const ref = db.collection("subscribers").doc(id);
  if (!(await ref.get()).exists) throw httpError(404, "Subscriber not found");
  await ref.delete();
}

// Placing orders from the storefront.
// Cash on delivery: the order is saved at once. Online: a "checkout" holds the billed cart while the
// customer pays on Razorpay; the order is saved only when the payment is confirmed, so the admin panel
// never sees unpaid online orders. Stock goes down and the order number goes up in one transaction.
import { FieldValue } from "firebase-admin/firestore";
import { db } from "../config/firebase.js";
import { isProduction, SHOP } from "../config/shop.js";
import { indiaDate, indiaTime } from "../utils/dates.js";
import { httpError } from "../utils/httpError.js";
import { razorpayResult } from "../validators/shop.js";
import { addAddress, getCustomer, updateProfile } from "./customer.service.js";
import { newOrderAlertEmail, orderConfirmationEmail } from "./emails.js";
import { sendMail } from "./mail.service.js";
import { listCombos } from "./offer.service.js";
import { priceCart } from "./pricing.js";
import { createRazorpayOrder, paymentMethod, paymentMode, paymentSignatureValid, razorpayConfigured } from "./razorpay.js";
import { getSettings, loadShop } from "./settings.service.js";

const orders = db.collection("orders");
const checkouts = db.collection("checkouts");
const products = db.collection("products");
const coupons = db.collection("coupons");
const counter = db.collection("counters").doc("orders");
const FIRST_ORDER_NUMBER = 10001;
const PAY_WITHIN = 2 * 3600e3;

async function loadProducts(ids, read = (refs) => db.getAll(...refs)) {
  const docs = await read([...new Set(ids)].map((id) => products.doc(id)));
  return new Map(docs.filter((d) => d.exists).map((d) => [d.id, { id: d.id, ...d.data() }]));
}

async function isFirstOrder(customerId) {
  const earlier = await orders.where("customerId", "==", customerId).limit(1).get();
  return earlier.empty;
}

// Saves the order inside one transaction. `strict`: refuse when stock ran out (cash on delivery);
// otherwise (already paid) take what is left and flag the order for the shop to check.
async function commitOrder(t, bill, payment, { strict }) {
  const [count, productDocs, couponDoc] = await Promise.all([
    t.get(counter),
    loadProducts(bill.lines.map((l) => l.pid), (refs) => t.getAll(...refs)),
    bill.coupon ? t.get(coupons.doc(bill.coupon)) : null,
  ]);
  let stockShort = false;
  const changes = new Map();
  for (const line of bill.lines) {
    const product = productDocs.get(line.pid);
    const sizes = changes.get(line.pid) ?? product?.sizes.map((s) => ({ ...s }));
    const size = sizes?.find((s) => s.w === line.w);
    if (!size || size.stock < line.q) {
      if (strict) throw httpError(409, `${line.name} has just sold out. Please update your cart.`);
      stockShort = true;
    }
    if (size) size.stock = Math.max(0, size.stock - line.q);
    if (sizes) changes.set(line.pid, sizes);
  }
  const now = new Date();
  for (const [pid, sizes] of changes) {
    const sold = bill.lines.filter((l) => l.pid === pid).reduce((n, l) => n + l.q, 0);
    t.update(products.doc(pid), { sizes, sold: FieldValue.increment(sold), updatedAt: now.toISOString() });
  }
  if (couponDoc?.exists) t.update(couponDoc.ref, { used: FieldValue.increment(1) });

  const number = Math.max((count.data()?.last ?? FIRST_ORDER_NUMBER - 1) + 1, FIRST_ORDER_NUMBER);
  const id = String(number);
  const order = {
    customerId: bill.customerId,
    email: bill.email,
    name: bill.address.name,
    phone: bill.phone,
    address: bill.address,
    addr: `${bill.address.line}, ${bill.address.city}, ${bill.address.state} ${bill.address.pin}`,
    express: bill.express,
    lines: bill.lines,
    sub: bill.sub,
    combos: bill.combos ?? [],
    comboDisc: bill.comboDisc ?? 0,
    disc: bill.disc,
    ship: bill.ship,
    total: bill.total,
    coupon: bill.coupon,
    date: indiaDate(now),
    time: indiaTime(now),
    status: "New",
    source: "Website",
    ...payment,
    ...(stockShort && { stockShort: true }),
    createdAt: now.toISOString(),
  };
  t.set(counter, { last: number });
  t.create(orders.doc(id), order);
  return { id, ...order };
}

// Emails go out after the order is saved; sendMail never throws.
async function announce(order) {
  await loadShop();
  await Promise.all([
    sendMail({ to: order.email, ...orderConfirmationEmail(order), replyTo: SHOP.email }),
    sendMail({ to: SHOP.alertEmail, ...newOrderAlertEmail(order), replyTo: order.email }),
  ]);
}

// Keeps the phone number and the address on the account for next time. Best effort.
async function remember(customerId, { phone, address }) {
  try {
    const me = await getCustomer(customerId);
    if (!me.phone || !me.name) await updateProfile(customerId, { name: me.name || address.name, phone: me.phone || phone });
    await addAddress(customerId, address);
  } catch (err) {
    console.error("Could not save the address to the account:", err.message);
  }
}

async function assertCashAccepted() {
  if (!(await getSettings()).cod) throw httpError(400, "Cash on delivery is not available right now. Please pay online.");
}

export async function placeOrder(customer, input) {
  if (input.pay === "COD") await assertCashAccepted();
  const [productMap, couponDoc, firstOrder, combos] = await Promise.all([
    loadProducts(input.items.map((i) => i.id)),
    input.coupon ? coupons.doc(input.coupon).get() : null,
    isFirstOrder(customer.id),
    listCombos(),
  ]);
  const coupon = couponDoc ? (couponDoc.exists ? { code: couponDoc.id, ...couponDoc.data() } : { code: input.coupon, active: false }) : null;
  const priced = priceCart(input.items, productMap, { coupon, firstOrder, express: input.express, combos, today: indiaDate() });
  const bill = { customerId: customer.id, email: customer.email, phone: input.phone, address: input.address, express: input.express, ...priced };
  await remember(customer.id, input);

  if (input.pay === "COD") {
    const order = await db.runTransaction((t) => commitOrder(t, bill, { pay: "COD", paid: 0 }, { strict: true }));
    await announce(order);
    return { order: forCustomer(order) };
  }

  const mode = paymentMode();
  if (mode === "off") throw httpError(400, "Online payment is not available right now. Please choose cash on delivery.");
  const ref = checkouts.doc();
  if (mode === "razorpay") await loadShop();
  const razorpay = mode === "razorpay" ? await createRazorpayOrder({ amount: bill.total, receipt: ref.id, notes: { checkout: ref.id } }) : null;
  const now = Date.now();
  await ref.create({ ...bill, status: "open", razorpayOrderId: razorpay?.id ?? "", createdAt: new Date(now).toISOString(), expiresAt: now + PAY_WITHIN });
  return {
    checkout: {
      id: ref.id,
      total: bill.total,
      mode,
      ...(razorpay && {
        razorpay: { keyId: razorpay.keyId, orderId: razorpay.id, amount: razorpay.amount, currency: razorpay.currency, name: SHOP.name, email: bill.email, phone: bill.phone },
      }),
    },
  };
}

async function ownCheckout(customerId, checkoutId) {
  const doc = await checkouts.doc(checkoutId).get();
  if (!doc.exists || doc.data().customerId !== customerId) throw httpError(404, "This payment was not found. Please place the order again.");
  return { id: doc.id, ...doc.data() };
}

async function orderById(id) {
  const doc = await orders.doc(id).get();
  return { id: doc.id, ...doc.data() };
}

// Turns a paid checkout into an order. Safe to call twice (the browser and the webhook may both do it).
export async function finalizeCheckout(checkoutId, payment) {
  const ref = checkouts.doc(checkoutId);
  const { order, created } = await db.runTransaction(async (t) => {
    const doc = await t.get(ref);
    if (!doc.exists) throw httpError(404, "This payment was not found.");
    const checkout = doc.data();
    if (checkout.orderId) return { order: { id: checkout.orderId }, created: false };
    const saved = await commitOrder(t, checkout, payment, { strict: false });
    t.update(ref, { status: "paid", orderId: saved.id, paidAt: new Date().toISOString() });
    return { order: saved, created: true };
  });
  if (!created) return orderById(order.id);
  await announce(order);
  return order;
}

export async function payCheckout(customerId, checkoutId, body) {
  const checkout = await ownCheckout(customerId, checkoutId);
  if (checkout.orderId) return forCustomer(await orderById(checkout.orderId));
  if (checkout.status !== "open") throw httpError(409, "This order was already placed as cash on delivery.");
  if (checkout.expiresAt < Date.now()) throw httpError(410, "This payment has expired. Please place the order again.");

  if (!razorpayConfigured()) {
    // The pretend payment, only on your own computer.
    if (isProduction || body?.test !== true) throw httpError(400, "The payment could not be confirmed");
    return forCustomer(await finalizeCheckout(checkout.id, { pay: "UPI", paid: checkout.total, payment: { provider: "test", paymentId: `test_${Date.now()}` } }));
  }
  const result = razorpayResult(body);
  if (result.orderId !== checkout.razorpayOrderId || !paymentSignatureValid(result)) {
    throw httpError(400, "The payment could not be confirmed. If money was taken, it will be refunded automatically.");
  }
  const pay = await paymentMethod(result.paymentId);
  return forCustomer(await finalizeCheckout(checkout.id, { pay, paid: checkout.total, payment: { provider: "razorpay", orderId: result.orderId, paymentId: result.paymentId } }));
}

// After a failed payment, the same cart can be placed as cash on delivery.
export async function checkoutToCod(customerId, checkoutId) {
  const checkout = await ownCheckout(customerId, checkoutId);
  if (checkout.orderId) return forCustomer(await orderById(checkout.orderId));
  await assertCashAccepted();
  const ref = checkouts.doc(checkout.id);
  const order = await db.runTransaction(async (t) => {
    const fresh = (await t.get(ref)).data();
    if (fresh.status !== "open") throw httpError(409, "This order was already placed.");
    const saved = await commitOrder(t, fresh, { pay: "COD", paid: 0 }, { strict: true });
    t.update(ref, { status: "cod", orderId: saved.id });
    return saved;
  });
  await announce(order);
  return forCustomer(order);
}

// Razorpay webhook: confirms payments even when the customer closed the page before returning.
export async function handleRazorpayEvent(event) {
  if (!["payment.captured", "order.paid"].includes(event?.event)) return;
  const payment = event.payload?.payment?.entity;
  if (!payment?.order_id) return;
  const found = await checkouts.where("razorpayOrderId", "==", payment.order_id).limit(1).get();
  if (found.empty) return;
  const checkout = found.docs[0];
  const METHOD = { upi: "UPI", card: "Card", netbanking: "Netbanking", wallet: "Wallet" };
  await finalizeCheckout(checkout.id, {
    pay: METHOD[payment.method] ?? "Online",
    paid: checkout.data().total,
    payment: { provider: "razorpay", orderId: payment.order_id, paymentId: payment.id },
  });
}

const STATUS = { New: "Order placed", Packed: "Packed", Delivered: "Delivered", Cancelled: "Cancelled", Refunded: "Refunded" };
export const forCustomer = ({ customerId: _c, payment: _p, stockShort: _s, ...order }) => ({ ...order, statusLabel: STATUS[order.status] ?? order.status });

export async function listMyOrders(customerId) {
  const snapshot = await orders.where("customerId", "==", customerId).get();
  return snapshot.docs
    .map((doc) => forCustomer({ id: doc.id, ...doc.data() }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getMyOrder(customerId, id) {
  const doc = await orders.doc(id).get();
  if (!doc.exists || doc.data().customerId !== customerId) throw httpError(404, "Order not found");
  return forCustomer({ id: doc.id, ...doc.data() });
}

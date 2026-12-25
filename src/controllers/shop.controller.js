import { getCatalog } from "../services/catalog.service.js";
import * as checkout from "../services/checkout.service.js";
import * as customers from "../services/customer.service.js";
import { receiveMessage, subscribe as addSubscriber } from "../services/inbox.service.js";
import { sendLoginCode, verifyLoginCode } from "../services/otp.service.js";
import { addReview, listReviews } from "../services/review.service.js";
import { handleRazorpayEvent } from "../services/checkout.service.js";
import { webhookSignatureValid } from "../services/razorpay.js";
import { revision } from "../services/revision.service.js";
import * as check from "../validators/shop.js";

// ---- public ----
export async function version(_req, res) {
  res.set("Cache-Control", "public, max-age=0, s-maxage=2");
  res.json({ v: await revision() });
}

export async function catalog(_req, res) {
  res.set("Cache-Control", "public, max-age=30, s-maxage=60, stale-while-revalidate=300");
  res.json(await getCatalog());
}

export async function reviews(req, res) {
  res.json(await listReviews(check.productIdParam(req.params.id)));
}

export async function requestCode(req, res) {
  res.json({ sent: true, ...(await sendLoginCode(check.email(req.body?.email))) });
}

export async function verifyCode(req, res) {
  res.json(await verifyLoginCode(check.email(req.body?.email), check.code(req.body?.code)));
}

// Razorpay calls this; the body must stay raw for the signature check.
export async function razorpayWebhook(req, res) {
  if (!webhookSignatureValid(req.body, req.headers["x-razorpay-signature"])) return res.status(400).json({ error: "Bad signature" });
  await handleRazorpayEvent(JSON.parse(req.body.toString("utf8")));
  res.json({ ok: true });
}

export async function subscribe(req, res) {
  res.json(await addSubscriber(check.email(req.body?.email)));
}

export async function contact(req, res) {
  res.status(201).json(await receiveMessage(check.contactMessage(req.body)));
}

// ---- signed-in shopper ----
export async function me(req, res) {
  const [customer, orders] = await Promise.all([customers.getCustomer(req.customer.id), checkout.listMyOrders(req.customer.id)]);
  res.json({ ...customer, hasOrdered: orders.length > 0 });
}

export async function updateMe(req, res) {
  res.json(await customers.updateProfile(req.customer.id, check.profile(req.body)));
}

export async function addAddress(req, res) {
  res.status(201).json(await customers.addAddress(req.customer.id, check.address(req.body)));
}

export async function removeAddress(req, res) {
  res.json(await customers.removeAddress(req.customer.id, String(req.params.id)));
}

export async function setWishlist(req, res) {
  res.json(await customers.setWishlist(req.customer.id, check.wishlist(req.body)));
}

export async function myOrders(req, res) {
  res.json(await checkout.listMyOrders(req.customer.id));
}

export async function myOrder(req, res) {
  res.json(await checkout.getMyOrder(req.customer.id, String(req.params.id)));
}

export async function writeReview(req, res) {
  res.status(201).json(await addReview(req.customer.id, check.review(req.body)));
}

export async function placeOrder(req, res) {
  res.status(201).json(await checkout.placeOrder(req.customer, check.checkout(req.body)));
}

export async function pay(req, res) {
  res.json(await checkout.payCheckout(req.customer.id, String(req.params.id), req.body));
}

export async function payOnDelivery(req, res) {
  res.json(await checkout.checkoutToCod(req.customer.id, String(req.params.id)));
}

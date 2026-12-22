// Razorpay: create an order for the amount, check the signature the checkout returns,
// and check webhook calls. Uses Razorpay's REST API directly (no SDK needed).
import { createHmac, timingSafeEqual } from "node:crypto";
import { isProduction } from "../config/shop.js";
import { httpError } from "../utils/httpError.js";

const env = process.env;
const API = "https://api.razorpay.com/v1";
export const razorpayConfigured = () => Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);

// "razorpay" with keys; "test" on your own computer without keys (a pretend payment screen); "off" otherwise.
export function paymentMode() {
  if (razorpayConfigured()) return "razorpay";
  return isProduction ? "off" : "test";
}

async function call(path, init = {}) {
  const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString("base64");
  let res;
  try {
    res = await fetch(API + path, { ...init, headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json", ...init.headers } });
  } catch {
    throw httpError(502, "The payment service did not answer. Please try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("Razorpay error", res.status, data?.error?.description);
    throw httpError(502, "The payment service could not start this payment. Please try again.");
  }
  return data;
}

export async function createRazorpayOrder({ amount, receipt, notes }) {
  const order = await call("/orders", { method: "POST", body: JSON.stringify({ amount: amount * 100, currency: "INR", receipt, notes }) });
  return { id: order.id, amount: order.amount, currency: order.currency, keyId: env.RAZORPAY_KEY_ID };
}

const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function paymentSignatureValid({ orderId, paymentId, signature }, keySecret = env.RAZORPAY_KEY_SECRET) {
  const expected = createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
  return same(expected, signature);
}

export function webhookSignatureValid(rawBody, signature, webhookSecret = env.RAZORPAY_WEBHOOK_SECRET) {
  if (!webhookSecret || typeof signature !== "string") return false;
  const expected = createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
  return same(expected, signature);
}

const METHOD = { upi: "UPI", card: "Card", netbanking: "Netbanking", wallet: "Wallet" };

// How the customer paid, for the order record. Falls back to "Online" if Razorpay cannot be asked.
export async function paymentMethod(paymentId) {
  try {
    const payment = await call(`/payments/${encodeURIComponent(paymentId)}`);
    return METHOD[payment.method] ?? "Online";
  } catch {
    return "Online";
  }
}

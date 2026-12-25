// Razorpay tests. Razorpay's own servers are replaced by a fake (no keys, no internet needed).
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, test } from "node:test";

process.env.RAZORPAY_KEY_ID = "rzp_test_fakekey";
process.env.RAZORPAY_KEY_SECRET = "fake_key_secret";
process.env.RAZORPAY_WEBHOOK_SECRET = "fake_webhook_secret";
if (!process.env.FIREBASE_PROJECT_ID) process.env.FIREBASE_PROJECT_ID = "demo-cook";
delete process.env.SMTP_USER; // never send real email from a test
delete process.env.SMTP_PASS;

const { createRazorpayOrder, paymentMethod, paymentMode, paymentSignatureValid } = await import("../src/services/razorpay.js");
const { razorpayResult } = await import("../src/validators/shop.js");

// ---- a fake Razorpay ----
const realFetch = globalThis.fetch;
const run = Date.now().toString(36); // keeps the fake order ids unique
let razorpayCalls = [];
let razorpayDown = false;
let nextOrder = 1;
let paymentMethodToReturn = "upi";
globalThis.fetch = async (url, init = {}) => {
  if (!String(url).startsWith("https://api.razorpay.com/v1")) return realFetch(url, init);
  razorpayCalls.push({ url: String(url), init });
  if (razorpayDown) throw new Error("network down");
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  if (String(url).endsWith("/orders")) {
    const sent = JSON.parse(init.body);
    return json(200, { id: `order_FAKE${run}${nextOrder++}`, amount: sent.amount, currency: sent.currency });
  }
  if (String(url).includes("/payments/")) return json(200, { method: paymentMethodToReturn });
  return json(404, { error: { description: "not found" } });
};

const sign = (orderId, paymentId, secret = "fake_key_secret") => createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");

describe("Razorpay pieces", () => {
  test("keys switch the payment mode to razorpay", () => {
    assert.equal(paymentMode(), "razorpay");
  });

  test("creating an order sends the amount in paise, in INR, with the keys", async () => {
    razorpayCalls = [];
    const order = await createRazorpayOrder({ amount: 290, receipt: "chk1", notes: { checkout: "chk1" } });
    assert.equal(razorpayCalls.length, 1);
    const call = razorpayCalls[0];
    assert.equal(call.url, "https://api.razorpay.com/v1/orders");
    assert.equal(call.init.method, "POST");
    assert.equal(call.init.headers.Authorization, `Basic ${Buffer.from("rzp_test_fakekey:fake_key_secret").toString("base64")}`);
    const body = JSON.parse(call.init.body);
    assert.deepEqual([body.amount, body.currency, body.receipt], [29000, "INR", "chk1"]);
    assert.match(order.id, /^order_FAKE/);
    assert.equal(order.keyId, "rzp_test_fakekey");
    assert.equal(JSON.stringify(order).includes("fake_key_secret"), false, "the secret must never be sent to the browser");
  });

  test("when Razorpay is unreachable, the customer gets a clear 502", async () => {
    razorpayDown = true;
    try {
      await assert.rejects(createRazorpayOrder({ amount: 100, receipt: "x", notes: {} }), (e) => e.status === 502 && /try again/i.test(e.message));
    } finally {
      razorpayDown = false;
    }
  });

  test("a payment signature must match the order, the payment and the secret", () => {
    const signature = sign("order_A", "pay_A");
    assert.equal(paymentSignatureValid({ orderId: "order_A", paymentId: "pay_A", signature }), true);
    assert.equal(paymentSignatureValid({ orderId: "order_B", paymentId: "pay_A", signature }), false);
    assert.equal(paymentSignatureValid({ orderId: "order_A", paymentId: "pay_B", signature }), false);
    assert.equal(paymentSignatureValid({ orderId: "order_A", paymentId: "pay_A", signature: sign("order_A", "pay_A", "wrong") }), false);
    assert.equal(paymentSignatureValid({ orderId: "order_A", paymentId: "pay_A", signature: "short" }), false);
  });

  test("how the customer paid is read from Razorpay, and falls back to Online", async () => {
    for (const [method, label] of [["upi", "UPI"], ["card", "Card"], ["netbanking", "Netbanking"], ["wallet", "Wallet"], ["emi", "Online"]]) {
      paymentMethodToReturn = method;
      assert.equal(await paymentMethod("pay_1"), label);
    }
    razorpayDown = true;
    try {
      assert.equal(await paymentMethod("pay_1"), "Online");
    } finally {
      razorpayDown = false;
      paymentMethodToReturn = "upi";
    }
  });

  test("what the browser sends back after paying is checked before use", () => {
    const good = { razorpay_order_id: "order_A1b2C3", razorpay_payment_id: "pay_A1b2C3", razorpay_signature: "a".repeat(64) };
    assert.deepEqual(razorpayResult(good), { orderId: "order_A1b2C3", paymentId: "pay_A1b2C3", signature: "a".repeat(64) });
    for (const key of Object.keys(good)) {
      assert.throws(() => razorpayResult({ ...good, [key]: undefined }), /could not be confirmed/);
      assert.throws(() => razorpayResult({ ...good, [key]: "bad value!" }), /could not be confirmed/);
      assert.throws(() => razorpayResult({ ...good, [key]: { $ne: 1 } }), /could not be confirmed/);
    }
    assert.throws(() => razorpayResult(undefined), /could not be confirmed/);
  });
});


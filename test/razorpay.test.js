// Razorpay tests. Razorpay's own servers are replaced by a fake (no keys, no internet needed).
// The first group runs anywhere. The second group (the whole checkout, using the Firebase emulator)
// is skipped unless the emulator is running: npm run emulators, then npm run seed:emulator.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, before, describe, test } from "node:test";

process.env.RAZORPAY_KEY_ID = "rzp_test_fakekey";
process.env.RAZORPAY_KEY_SECRET = "fake_key_secret";
process.env.RAZORPAY_WEBHOOK_SECRET = "fake_webhook_secret";
const emulator = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
if (!process.env.FIREBASE_PROJECT_ID) process.env.FIREBASE_PROJECT_ID = "demo-cook";
process.env.FIRESTORE_EMULATOR_HOST = emulator;
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= "127.0.0.1:9099";
delete process.env.SMTP_USER; // never send real email from a test
delete process.env.SMTP_PASS;

const { createRazorpayOrder, paymentMethod, paymentMode, paymentSignatureValid } = await import("../src/services/razorpay.js");
const { razorpayResult } = await import("../src/validators/shop.js");

// ---- a fake Razorpay ----
const realFetch = globalThis.fetch;
let razorpayCalls = [];
let razorpayDown = false;
const run = Date.now().toString(36); // fake ids differ on every run, so old checkouts in the emulator cannot match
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

// ---- the whole checkout through the real app and the emulator ----
const emulatorUp = await realFetch(`http://${emulator}/`).then(() => true, () => false);

describe("Razorpay checkout through the API", { skip: !emulatorUp && "Firebase emulator is not running" }, () => {
  let server, base, token, product, size, customerId;

  before(async () => {
    const { default: app } = await import("../src/app.js");
    const { createSession } = await import("../src/utils/session.js");
    const { findOrCreateCustomer } = await import("../src/services/customer.service.js");
    server = app.listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    base = `http://127.0.0.1:${server.address().port}/api`;
    const customer = await findOrCreateCustomer("razorpay.test@example.com");
    customerId = customer.id;
    token = createSession(customer);
    const catalog = await (await realFetch(`${base}/shop/catalog`)).json();
    // Other test files use the same emulator at the same time, so each takes its own product.
    product = catalog.products.filter((p) => p.sizes.some((s) => s.stock >= 5))[0];
    assert.ok(product, "run npm run seed:emulator first");
    size = product.sizes.find((s) => s.stock >= 5);
  });
  after(() => server?.close());

  const api = async (method, path, body, auth = token) => {
    const res = await realFetch(base + path, { method, headers: { "content-type": "application/json", ...(auth && { authorization: `Bearer ${auth}` }) }, body: body && JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  const stockNow = async () => {
    const catalog = await (await realFetch(`${base}/shop/catalog?t=${Date.now()}`)).json();
    return catalog.products.find((p) => p.id === product.id).sizes.find((s) => s.w === size.w).stock;
  };
  const startCheckout = () =>
    api("POST", "/shop/orders", {
      items: [{ id: product.id, w: size.w, q: 1 }],
      pay: "Online",
      phone: "9876543210",
      address: { name: "Test", line: "1 Test Street", city: "Bengaluru", state: "Karnataka", pin: "560043" },
    });
  const myOrderCount = async () => (await api("GET", "/me/orders")).body.length;
  const webhook = (event, secret = "fake_webhook_secret") => {
    const raw = JSON.stringify(event);
    return realFetch(`${base}/shop/razorpay/webhook`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-razorpay-signature": createHmac("sha256", secret).update(raw).digest("hex") },
      body: raw,
    });
  };

  test("starting an online payment makes a Razorpay order but no shop order yet", async () => {
    const orders = await myOrderCount();
    const stock = await stockNow();
    const res = await startCheckout();
    assert.equal(res.status, 201);
    assert.equal(res.body.checkout.mode, "razorpay");
    assert.match(res.body.checkout.razorpay.orderId, /^order_FAKE/);
    assert.equal(res.body.checkout.razorpay.keyId, "rzp_test_fakekey");
    assert.equal(res.body.checkout.razorpay.amount, res.body.checkout.total * 100);
    assert.equal(JSON.stringify(res.body).includes("fake_key_secret"), false);
    assert.equal(await myOrderCount(), orders);
    assert.equal(await stockNow(), stock);
  });

  test("a wrong signature, or someone else's Razorpay order, does not create an order", async () => {
    const { body: { checkout } } = await startCheckout();
    const orders = await myOrderCount();
    const orderId = checkout.razorpay.orderId;
    const forged = await api("POST", `/shop/checkouts/${checkout.id}/pay`, { razorpay_order_id: orderId, razorpay_payment_id: "pay_FAKE1", razorpay_signature: sign(orderId, "pay_FAKE1", "attacker") });
    assert.equal(forged.status, 400);
    const swapped = await api("POST", `/shop/checkouts/${checkout.id}/pay`, { razorpay_order_id: "order_OTHER1", razorpay_payment_id: "pay_FAKE1", razorpay_signature: sign("order_OTHER1", "pay_FAKE1") });
    assert.equal(swapped.status, 400);
    const missing = await api("POST", `/shop/checkouts/${checkout.id}/pay`, {});
    assert.equal(missing.status, 400);
    assert.equal(await myOrderCount(), orders);
  });

  test("another customer cannot confirm my checkout", async () => {
    const { body: { checkout } } = await startCheckout();
    const { createSession } = await import("../src/utils/session.js");
    const other = createSession({ id: "someoneelse00000000000000", email: "other@example.com" });
    const orderId = checkout.razorpay.orderId;
    const res = await api("POST", `/shop/checkouts/${checkout.id}/pay`, { razorpay_order_id: orderId, razorpay_payment_id: "pay_FAKE2", razorpay_signature: sign(orderId, "pay_FAKE2") }, other);
    assert.equal(res.status, 404);
  });

  test("a correctly signed payment becomes one paid order, once, and lowers stock by one", async () => {
    const { body: { checkout } } = await startCheckout();
    const stock = await stockNow();
    const orders = await myOrderCount();
    const orderId = checkout.razorpay.orderId;
    const payment = { razorpay_order_id: orderId, razorpay_payment_id: "pay_FAKE3", razorpay_signature: sign(orderId, "pay_FAKE3") };
    paymentMethodToReturn = "card";
    const first = await api("POST", `/shop/checkouts/${checkout.id}/pay`, payment);
    assert.equal(first.status, 200);
    assert.equal(first.body.pay, "Card");
    assert.equal(first.body.paid, checkout.total);
    const again = await api("POST", `/shop/checkouts/${checkout.id}/pay`, payment);
    assert.equal(again.body.id, first.body.id);
    assert.equal(await myOrderCount(), orders + 1);
    assert.equal(await stockNow(), stock - 1);
    paymentMethodToReturn = "upi";
  });

  test("a failed payment can be placed as cash on delivery, and a late payment does not add a second order", async () => {
    const { body: { checkout } } = await startCheckout();
    const cod = await api("POST", `/shop/checkouts/${checkout.id}/cod`);
    assert.equal(cod.status, 200);
    assert.equal(cod.body.pay, "COD");
    const orderId = checkout.razorpay.orderId;
    const late = await api("POST", `/shop/checkouts/${checkout.id}/pay`, { razorpay_order_id: orderId, razorpay_payment_id: "pay_FAKE4", razorpay_signature: sign(orderId, "pay_FAKE4") });
    assert.ok(late.status === 200 ? late.body.id === cod.body.id : late.status === 409, "no second order for the same checkout");
  });

  test("the webhook creates the order when the customer closed the page", async () => {
    const { body: { checkout } } = await startCheckout();
    const orders = await myOrderCount();
    const event = { event: "payment.captured", payload: { payment: { entity: { id: "pay_HOOK1", order_id: checkout.razorpay.orderId, method: "upi" } } } };
    const res = await webhook(event);
    assert.equal(res.status, 200);
    assert.equal(await myOrderCount(), orders + 1);
    // Razorpay retries webhooks: the same event again, and the browser confirming later, must not duplicate it.
    assert.equal((await webhook(event)).status, 200);
    const orderId = checkout.razorpay.orderId;
    await api("POST", `/shop/checkouts/${checkout.id}/pay`, { razorpay_order_id: orderId, razorpay_payment_id: "pay_HOOK1", razorpay_signature: sign(orderId, "pay_HOOK1") });
    assert.equal(await myOrderCount(), orders + 1);
    const mine = (await api("GET", "/me/orders")).body;
    assert.equal(mine.filter((o) => o.pay === "UPI" && o.paid === checkout.total).length >= 1, true);
  });

  test("the webhook refuses a bad signature and ignores unknown or unrelated events", async () => {
    const { body: { checkout } } = await startCheckout();
    const orders = await myOrderCount();
    const event = { event: "payment.captured", payload: { payment: { entity: { id: "pay_HOOK2", order_id: checkout.razorpay.orderId, method: "upi" } } } };
    assert.equal((await webhook(event, "wrong_secret")).status, 400);
    const noSignature = await realFetch(`${base}/shop/razorpay/webhook`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(event) });
    assert.equal(noSignature.status, 400);
    assert.equal((await webhook({ event: "payment.failed", payload: event.payload })).status, 200);
    assert.equal((await webhook({ event: "payment.captured", payload: { payment: { entity: { id: "pay_X", order_id: "order_NOBODY" } } } })).status, 200);
    assert.equal((await webhook({ event: "order.paid", payload: {} })).status, 200);
    assert.equal(await myOrderCount(), orders);
  });
});

// The admin's coupons, combos, reviews, customers, messages and subscribers.
// The first group needs nothing. The second needs the Firebase emulator (npm run emulators, then npm run seed:emulator).
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

const emulator = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
process.env.FIRESTORE_EMULATOR_HOST = emulator;
process.env.FIREBASE_PROJECT_ID ||= "demo-cook";
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= "127.0.0.1:9099";
delete process.env.SMTP_USER; // never send real email from a test
delete process.env.SMTP_PASS;
delete process.env.AUTH_DISABLED;

const { couponCode, parseCombo, parseCoupon } = await import("../src/validators/offers.js");

const good = { type: "percent", value: 10, min: 299, max: 150, desc: "10% off", active: true, firstOrderOnly: true };

describe("coupon and combo checks", () => {
  test("a good coupon passes and is cleaned", () => {
    assert.deepEqual(parseCoupon(good), good);
    assert.equal(couponCode(" welcome10 "), "WELCOME10");
    assert.deepEqual(parseCoupon({ type: "ship", desc: "Free delivery", value: 99, max: 5 }), { type: "ship", value: 0, min: 0, max: null, desc: "Free delivery", active: true, firstOrderOnly: false });
    assert.equal(parseCoupon({ type: "flat", value: 50, desc: "₹50 off", max: 77 }).max, null, "only percent coupons have a cap");
  });

  test("bad codes are refused", () => {
    for (const bad of ["", "ab", "has space", "WAYTOOLONGCODE1234567", "a/b", undefined, "<b>x</b>"]) assert.throws(() => couponCode(bad), /code/i);
  });

  test("bad coupons are refused", () => {
    for (const change of [{ type: "bogus" }, { value: 0 }, { value: 95 }, { value: 1.5 }, { min: -1 }, { min: "5" }, { max: 0 }, { desc: "" }, { desc: "x".repeat(121) }, { active: "yes" }]) {
      assert.throws(() => parseCoupon({ ...good, ...change }), undefined, JSON.stringify(change));
    }
    assert.throws(() => parseCoupon({ ...good, type: "flat", value: 0 }));
  });

  test("combos need a name, 2 to 10 different products and a price", () => {
    const combo = { name: "Health Combo", desc: "Three mixes", price: 249, items: ["CWS-0001", "CWS-0002"] };
    assert.deepEqual(parseCombo(combo), { ...combo, active: true });
    for (const change of [{ name: "" }, { items: ["CWS-0001"] }, { items: ["CWS-0001", "CWS-0001"] }, { items: Array.from({ length: 11 }, (_, i) => `P${i}`) }, { items: ["CWS-0001", "../x"] }, { items: "CWS-0001,CWS-0002" }, { price: 0 }, { price: 99.5 }, { price: "99" }, { active: 1 }]) {
      assert.throws(() => parseCombo({ ...combo, ...change }), undefined, JSON.stringify(change));
    }
  });
});

const emulatorUp = await fetch(`http://${emulator}/`).then(() => true, () => false);

describe("admin screens through the API", { skip: !emulatorUp && "Firebase emulator is not running" }, () => {
  let server, base, admin, customer, pid, pid2, db;

  before(async () => {
    ({ db } = await import("../src/config/firebase.js"));
    const { default: app } = await import("../src/app.js");
    const { createSession } = await import("../src/utils/session.js");
    const { findOrCreateCustomer } = await import("../src/services/customer.service.js");
    server = app.listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    base = `http://127.0.0.1:${server.address().port}/api`;
    const login = await (await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "admin@cook.local", password: "cookadmin123", returnSecureToken: true }),
    })).json();
    admin = login.idToken;
    assert.ok(admin, "run npm run seed:emulator first");
    const me = await findOrCreateCustomer("admin.screens@example.com");
    customer = createSession(me);
    const catalog = await (await fetch(`${base}/shop/catalog`)).json();
    // Other test files share this emulator, so these tests use products nobody else buys from.
    [pid, pid2] = catalog.products.filter((p) => p.sizes.some((s) => s.stock >= 5)).slice(2, 4).map((p) => p.id);
  });
  after(() => server?.close());

  const call = async (method, path, body, token = admin) => {
    const res = await fetch(base + path, { method, headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  const rating = async (id) => (await (await fetch(`${base}/shop/catalog?x=${Math.random()}`)).json()).products.find((p) => p.id === id);

  test("every admin route refuses guests and customers", async () => {
    for (const path of ["/coupons", "/combos", "/customers", "/reviews", "/messages", "/subscribers"]) {
      assert.equal((await call("GET", path, null, null)).status, 401, path);
      assert.equal((await call("GET", path, null, customer)).status, 401, path);
    }
  });

  test("coupons: add, list, edit, switch off, stop being offered, delete", async () => {
    const code = `T${Date.now().toString(36).toUpperCase()}`;
    const made = await call("POST", "/coupons", { ...good, code: code.toLowerCase() });
    assert.equal(made.status, 201);
    assert.equal(made.body.code, code);
    assert.equal((await call("POST", "/coupons", { ...good, code })).status, 409, "a code cannot be added twice");
    assert.equal((await call("POST", "/coupons", { ...good, code: "ok", type: "x" })).status, 400);
    assert.ok((await call("GET", "/coupons")).body.some((c) => c.code === code && c.used === 0));
    const offered = async () => (await (await fetch(`${base}/shop/catalog?x=${Math.random()}`)).json()).coupons.some((c) => c.code === code);
    assert.equal(await offered(), true);
    const edited = await call("PUT", `/coupons/${code}`, { ...good, type: "flat", value: 75, min: 400, desc: "₹75 off" });
    assert.equal(edited.status, 200);
    assert.deepEqual([edited.body.type, edited.body.value, edited.body.max], ["flat", 75, null], "the old percent cap is cleared");
    assert.equal((await call("PATCH", `/coupons/${code}/active`, { active: false })).status, 200);
    assert.equal(await offered(), false, "an off coupon is not offered to shoppers");
    assert.equal((await call("PATCH", `/coupons/${code}/active`, { active: "no" })).status, 400);
    assert.equal((await call("PUT", "/coupons/NOSUCHONE", good)).status, 404);
    assert.equal((await call("DELETE", `/coupons/${code}`)).status, 204);
    assert.equal((await call("DELETE", `/coupons/${code}`)).status, 404);
  });

  test("a coupon the admin adds really takes money off an order", async () => {
    const code = `D${Date.now().toString(36).toUpperCase()}`;
    await call("POST", "/coupons", { code, type: "flat", value: 20, min: 0, desc: "₹20 off", active: true });
    const size = (await rating(pid)).sizes.find((s) => s.stock >= 2);
    const order = await call("POST", "/shop/orders", { items: [{ id: pid, w: size.w, q: 1 }], coupon: code, pay: "COD", phone: "9876543210", address: { name: "T", line: "1 Test Street", city: "Bengaluru", state: "Karnataka", pin: "560043" } }, customer);
    assert.equal(order.status, 201, JSON.stringify(order.body));
    assert.equal(order.body.order.disc, 20);
    assert.equal((await call("GET", "/coupons")).body.find((c) => c.code === code).used, 1, "the use is counted");
    await call("DELETE", `/coupons/${code}`);
  });

  test("combos: add, list, edit, switch off, delete; products must exist", async () => {
    const body = { name: "Test Combo", desc: "Two things", price: 199, items: [pid, pid2] };
    const made = await call("POST", "/combos", body);
    assert.equal(made.status, 201);
    const id = made.body.id;
    assert.equal((await call("POST", "/combos", { ...body, items: [pid, "NOPE-0001"] })).status, 400);
    assert.ok((await call("GET", "/combos")).body.some((c) => c.id === id));
    const shop = async () => (await (await fetch(`${base}/shop/catalog?x=${Math.random()}`)).json()).combos.find((c) => c.id === id);
    assert.equal((await shop())?.price, 199);
    assert.equal((await call("PUT", `/combos/${id}`, { ...body, price: 179 })).body.price, 179);
    assert.equal((await shop())?.price, 179);
    await call("PUT", `/combos/${id}`, { ...body, active: false });
    assert.equal(await shop(), undefined, "an off combo is not shown");
    assert.equal((await call("DELETE", `/combos/${id}`)).status, 204);
    assert.equal((await call("DELETE", `/combos/${id}`)).status, 404);
  });

  test("reviews: hiding takes the review and its stars off the site, showing puts them back, deleting removes them", async () => {
    const size = (await rating(pid)).sizes.find((s) => s.stock >= 2);
    const place = (id) => call("POST", "/shop/orders", { items: [{ id, w: size.w, q: 1 }], pay: "COD", phone: "9876543210", address: { name: "T", line: "1 Test Street", city: "Bengaluru", state: "Karnataka", pin: "560043" } }, customer);
    assert.equal((await place(pid)).status, 201);
    const before = await rating(pid);
    const posted = await call("POST", "/me/reviews", { productId: pid, rating: 4, text: "Nice and fresh" }, customer);
    assert.equal(posted.status, 201);
    const mine = (await call("GET", "/reviews")).body.find((r) => r.productId === pid && r.text === "Nice and fresh");
    assert.ok(mine && mine.hidden === false && mine.product);
    assert.equal((await rating(pid)).reviewCount, before.reviewCount + 1);

    assert.equal((await call("PATCH", `/reviews/${mine.id}/hidden`, { hidden: true })).status, 204);
    assert.equal((await call("GET", `/shop/products/${pid}/reviews`, null, null)).body.some((r) => r.text === "Nice and fresh"), false);
    assert.equal((await rating(pid)).reviewCount, before.reviewCount, "hidden review leaves the star count");
    assert.equal((await call("PATCH", `/reviews/${mine.id}/hidden`, { hidden: true })).status, 204);
    assert.equal((await rating(pid)).reviewCount, before.reviewCount, "hiding twice must not subtract twice");

    assert.equal((await call("PATCH", `/reviews/${mine.id}/hidden`, { hidden: false })).status, 204);
    assert.equal((await rating(pid)).reviewCount, before.reviewCount + 1);
    assert.equal((await call("GET", `/shop/products/${pid}/reviews`, null, null)).body.some((r) => r.text === "Nice and fresh"), true);

    // a customer writing again while the shop has it hidden counts once, not twice
    await call("PATCH", `/reviews/${mine.id}/hidden`, { hidden: true });
    await call("POST", "/me/reviews", { productId: pid, rating: 2, text: "Changed my mind" }, customer);
    assert.equal((await rating(pid)).reviewCount, before.reviewCount + 1);

    const again = (await call("GET", "/reviews")).body.find((r) => r.id === mine.id);
    assert.equal((await call("DELETE", `/reviews/${again.id}`)).status, 204);
    const after = await rating(pid);
    assert.equal(after.reviewCount, before.reviewCount);
    assert.equal(after.rating, before.rating);
    assert.equal((await call("DELETE", `/reviews/${again.id}`)).status, 404);
    assert.equal((await call("PATCH", `/reviews/${again.id}/hidden`, { hidden: true })).status, 404);
    assert.equal((await call("PATCH", `/reviews/${again.id}/hidden`, { hidden: "yes" })).status, 400);
  });

  test("customers: each with their order count and what they spent (cancelled orders do not count)", async () => {
    const size = (await rating(pid2)).sizes.find((s) => s.stock >= 3);
    const order = () => call("POST", "/shop/orders", { items: [{ id: pid2, w: size.w, q: 1 }], pay: "COD", phone: "9876543210", address: { name: "T", line: "1 Test Street", city: "Bengaluru", state: "Karnataka", pin: "560043" } }, customer);
    const before = (await call("GET", "/customers")).body.find((c) => c.email === "admin.screens@example.com");
    const a = (await order()).body.order, b = (await order()).body.order;
    await call("PATCH", `/orders/${b.id}/status`, { status: "Cancelled" });
    const after = (await call("GET", "/customers")).body.find((c) => c.email === "admin.screens@example.com");
    assert.equal(after.orders, before.orders + 2);
    assert.equal(after.spent, before.spent + a.total);
    assert.ok(after.lastOrder >= a.createdAt);
    assert.equal("hash" in after, false);
  });

  test("messages and subscribers: appear, can be marked read, can be deleted", async () => {
    const tag = `Test message ${Date.now()}`;
    assert.equal((await call("POST", "/shop/contact", { name: "Asha", contact: "asha@example.com", message: tag }, null)).status, 201);
    const email = `sub${Date.now()}@example.com`;
    assert.equal((await call("POST", "/shop/subscribe", { email }, null)).status, 200);

    const message = (await call("GET", "/messages")).body.find((m) => m.message === tag);
    assert.ok(message && message.read === false);
    assert.equal((await call("PATCH", `/messages/${message.id}/read`, { read: true })).body.read, true);
    assert.equal((await call("GET", "/messages")).body.find((m) => m.id === message.id).read, true);
    assert.equal((await call("PATCH", `/messages/${message.id}/read`, { read: "x" })).status, 400);
    assert.equal((await call("DELETE", `/messages/${message.id}`)).status, 204);
    assert.equal((await call("DELETE", `/messages/${message.id}`)).status, 404);

    const sub = (await call("GET", "/subscribers")).body.find((s) => s.email === email);
    assert.ok(sub);
    assert.equal((await call("DELETE", `/subscribers/${sub.id}`)).status, 204);
    assert.equal((await call("GET", "/subscribers")).body.some((s) => s.email === email), false);
    assert.equal((await call("DELETE", `/subscribers/${sub.id}`)).status, 404);
    assert.equal((await call("DELETE", "/subscribers/..%2Fx")).status, 404);
  });
});

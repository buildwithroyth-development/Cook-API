// Moving an order through Packed, Delivered, Cancelled and Refunded, and the emails that go with it.
// The second group needs the Firebase emulator (npm run emulators, then npm run seed:emulator) and is skipped without it.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { after, before, describe, test } from "node:test";

const emulator = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
process.env.FIRESTORE_EMULATOR_HOST = emulator;
process.env.FIREBASE_PROJECT_ID ||= "demo-cook";
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= "127.0.0.1:9099";
delete process.env.SMTP_USER; // never send real email from a test
delete process.env.SMTP_PASS;
delete process.env.AUTH_DISABLED;

const { NEXT, changeStatus } = await import("../src/services/order.service.js");
const { orderStatusEmail } = await import("../src/services/emails.js");
const { orderStatus } = await import("../src/validators/shop.js");

const order = (status, extra = {}) => ({
  id: "10999", name: "Asha Rao", email: "asha@example.com", status, pay: "COD", paid: 0, total: 290, sub: 240, disc: 0, ship: 50,
  date: "2026-12-21", express: false, lines: [{ pid: "CWS-1", product: "ABC Malt", w: "Standard pack", q: 2, price: 120 }], ...extra,
});

describe("status rules and emails", () => {
  test("an order only moves forward, and Cancelled and Refunded are final", () => {
    assert.deepEqual(NEXT.New, ["Packed", "Cancelled"]);
    assert.deepEqual(NEXT.Packed, ["Delivered", "Cancelled"]);
    assert.deepEqual(NEXT.Delivered, ["Refunded"]);
    assert.deepEqual(NEXT.Cancelled, []);
    assert.deepEqual(NEXT.Refunded, []);
  });

  test("only the four steps can be asked for", () => {
    for (const ok of ["Packed", "Delivered", "Cancelled", "Refunded"]) assert.equal(orderStatus(ok), ok);
    for (const bad of ["New", "Shipped", "", undefined, null, 5, { a: 1 }]) assert.throws(() => orderStatus(bad), /Choose/);
  });

  test("each step has a customer email, and New has none", () => {
    assert.equal(orderStatusEmail(order("New")), null);
    const subjects = ["Packed", "Delivered", "Cancelled", "Refunded"].map((s) => orderStatusEmail(order(s)).subject);
    assert.match(subjects[0], /packed/i);
    assert.match(subjects[1], /delivered/i);
    assert.match(subjects[2], /cancelled/i);
    assert.match(subjects[3], /refund/i);
    assert.ok(subjects.every((s) => s.includes("#10999")));
  });

  test("a cancelled online order promises a refund; a cancelled cash order does not", () => {
    const online = orderStatusEmail(order("Cancelled", { pay: "UPI", paid: 290 }));
    assert.match(online.text, /refunded/);
    assert.match(online.html, /₹290/);
    const cash = orderStatusEmail(order("Cancelled"));
    assert.doesNotMatch(cash.text, /refund/i);
    assert.match(cash.html, /not been charged/);
  });

  test("customer details in the email are escaped", () => {
    const mail = orderStatusEmail(order("Packed", { name: '<script>alert(1)</script> Bob' }));
    assert.doesNotMatch(mail.html, /<script>/);
  });
});

const emulatorUp = await fetch(`http://${emulator}/`).then(() => true, () => false);
const OUTBOX = fileURLToPath(new URL("../mail-outbox/", import.meta.url));
const STARTED = new Date().toISOString().replace(/[:.]/g, "-"); // order numbers restart with a fresh emulator, so old files must not count
const sentMail = async (id, word) => (await readdir(OUTBOX).catch(() => [])).filter((f) => f >= STARTED).filter((f) => f.includes(`_${id}_`) || f.includes(`order_${id}`) || f.includes(`Order_${id}`)).filter((f) => f.toLowerCase().includes(word));

describe("changing an order's status", { skip: !emulatorUp && "Firebase emulator is not running" }, () => {
  let server, base, token, adminToken, product, size;

  before(async () => {
    const { default: app } = await import("../src/app.js");
    const { createSession } = await import("../src/utils/session.js");
    const { findOrCreateCustomer } = await import("../src/services/customer.service.js");
    server = app.listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    base = `http://127.0.0.1:${server.address().port}/api`;
    token = createSession(await findOrCreateCustomer("status.test@example.com"));
    const login = await (await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "admin@cook.local", password: "cookadmin123", returnSecureToken: true }),
    })).json();
    adminToken = login.idToken;
    assert.ok(adminToken, "run npm run seed:emulator first (it creates the admin login)");
    const catalog = await (await fetch(`${base}/shop/catalog`)).json();
    // Other test files use the same emulator at the same time, so each takes its own product.
    product = catalog.products.filter((p) => p.sizes.some((s) => s.stock >= 5)).at(-1);
    size = product.sizes.find((s) => s.stock >= 5);
  });
  after(() => server?.close());

  const call = async (method, path, body, auth) => {
    const res = await fetch(base + path, { method, headers: { "content-type": "application/json", ...(auth && { authorization: `Bearer ${auth}` }) }, body: body && JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  const place = async (q = 2) =>
    (await call("POST", "/shop/orders", { items: [{ id: product.id, w: size.w, q }], pay: "COD", phone: "9876543210", address: { name: "Status Test", line: "1 Test Street", city: "Bengaluru", state: "Karnataka", pin: "560043" } }, token)).body.order;
  const stock = async () => {
    const catalog = await (await fetch(`${base}/shop/catalog?t=${Date.now()}`)).json();
    return catalog.products.find((p) => p.id === product.id).sizes.find((s) => s.w === size.w).stock;
  };
  const setStatus = (id, status, auth = adminToken) => call("PATCH", `/orders/${id}/status`, { status }, auth);

  test("only a signed-in admin may change a status", async () => {
    const o = await place(1);
    assert.equal((await setStatus(o.id, "Packed", null)).status, 401);
    assert.equal((await setStatus(o.id, "Packed", token)).status, 401);
    assert.equal((await call("GET", `/me/orders/${o.id}`, null, token)).body.status, "New");
  });

  test("New -> Packed -> Delivered: history is kept, cash is marked collected, customer is emailed each time", async () => {
    const o = await place(1);
    const packed = await setStatus(o.id, "Packed");
    assert.equal(packed.status, 200);
    assert.equal(packed.body.status, "Packed");
    assert.equal(packed.body.paid, 0);
    assert.equal((await call("GET", `/me/orders/${o.id}`, null, token)).body.statusLabel, "Packed");
    const delivered = await setStatus(o.id, "Delivered");
    assert.equal(delivered.body.status, "Delivered");
    assert.equal(delivered.body.paid, delivered.body.total, "cash on delivery is collected on delivery");
    assert.deepEqual(delivered.body.history.map((h) => h.status), ["Packed", "Delivered"]);
    assert.equal((await sentMail(o.id, "packed")).length, 1);
    assert.equal((await sentMail(o.id, "delivered")).length, 1);
    const mail = await readFile(OUTBOX + (await sentMail(o.id, "delivered"))[0], "utf8");
    assert.match(mail, /status\.test@example\.com/);
  });

  test("steps cannot be skipped, repeated or undone", async () => {
    const o = await place(1);
    assert.equal((await setStatus(o.id, "Delivered")).status, 409, "New cannot jump to Delivered");
    assert.equal((await setStatus(o.id, "Refunded")).status, 409);
    assert.equal((await setStatus(o.id, "Packed")).status, 200);
    assert.equal((await setStatus(o.id, "Packed")).status, 409, "no second Packed email");
    assert.equal((await sentMail(o.id, "packed")).length, 1);
    assert.equal((await setStatus(o.id, "Delivered")).status, 200);
    assert.equal((await setStatus(o.id, "Cancelled")).status, 409, "a delivered order is refunded, not cancelled");
    assert.equal((await setStatus(o.id, "Refunded")).status, 200);
    assert.equal((await setStatus(o.id, "Packed")).status, 409, "Refunded is final");
  });

  test("cancelling puts the stock back, once", async () => {
    const before = await stock();
    const o = await place(2);
    assert.equal(await stock(), before - 2);
    assert.equal((await setStatus(o.id, "Cancelled")).status, 200);
    assert.equal(await stock(), before);
    assert.equal((await setStatus(o.id, "Cancelled")).status, 409);
    assert.equal(await stock(), before, "a second cancel must not add stock again");
    assert.equal((await sentMail(o.id, "cancelled")).length, 1);
  });

  test("a packed order can still be cancelled, but a delivered one keeps its stock deducted", async () => {
    const before = await stock();
    const a = await place(1);
    await setStatus(a.id, "Packed");
    assert.equal((await setStatus(a.id, "Cancelled")).status, 200);
    assert.equal(await stock(), before);
    const b = await place(1);
    await setStatus(b.id, "Packed");
    await setStatus(b.id, "Delivered");
    await setStatus(b.id, "Refunded");
    assert.equal(await stock(), before - 1);
  });

  test("unknown order and bad status are refused", async () => {
    assert.equal((await setStatus("99999999", "Packed")).status, 404);
    const o = await place(1);
    assert.equal((await setStatus(o.id, "Shipped")).status, 400);
    assert.equal((await setStatus(o.id, "New")).status, 400);
    assert.equal((await call("PATCH", `/orders/${o.id}/status`, {}, adminToken)).status, 400);
  });

  test("changeStatus is safe when two admins click at the same moment", async () => {
    const before = await stock();
    const o = await place(1);
    const results = await Promise.allSettled([changeStatus(o.id, "Cancelled"), changeStatus(o.id, "Cancelled")]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(await stock(), before);
  });
});

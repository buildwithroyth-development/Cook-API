// Website content, Settings and Staff. The checks need nothing; the API tests need the Firebase
// emulator (npm run emulators, then npm run seed:emulator).
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

const emulator = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
process.env.FIRESTORE_EMULATOR_HOST = emulator;
process.env.FIREBASE_PROJECT_ID ||= "demo-cook";
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= "127.0.0.1:9099";
delete process.env.SMTP_USER;
delete process.env.SMTP_PASS;
delete process.env.AUTH_DISABLED;
delete process.env.RAZORPAY_KEY_ID;

const { parseContent, parseSettings, parseStaff } = await import("../src/validators/settings.js");
const { DEFAULT_CONTENT } = await import("../src/config/content.js");
const settings = { storeName: "Cook with Sangeetha Masala", gstin: "29BQRPS5424E1ZC", fssai: "11226333000163", alertEmail: "Shop@Example.com", cod: true };
const copy = () => structuredClone(DEFAULT_CONTENT);

describe("content and settings checks", () => {
  test("the published text passes as it is", () => assert.deepEqual(parseContent(copy()), DEFAULT_CONTENT));

  test("unsafe or incomplete content is refused", () => {
    const bad = [
      (c) => (c.slides[0].link = "javascript:alert(1)"),
      (c) => (c.slides[0].link = "https://elsewhere.example"),
      (c) => c.slides.forEach((s) => (s.on = false)),
      (c) => (c.slides = []),
      (c) => (c.faq[0].a = " "),
      (c) => (c.pages.terms = ""),
      (c) => (c.contact.email = "nope"),
      (c) => (c.contact.whatsapp = "12ab"),
      (c) => delete c.about,
    ];
    for (const change of bad) {
      const content = copy();
      change(content);
      assert.throws(() => parseContent(content), undefined, change.toString());
    }
  });

  test("settings and staff are checked and cleaned", () => {
    assert.equal(parseSettings(settings).alertEmail, "shop@example.com");
    for (const change of [{ storeName: "" }, { gstin: "123" }, { fssai: "1" }, { alertEmail: "x" }, { cod: "On" }]) {
      assert.throws(() => parseSettings({ ...settings, ...change }), undefined, JSON.stringify(change));
    }
    assert.throws(() => parseStaff({ name: "A", email: "a@b.co", password: "short" }), /8 characters/);
  });
});

const emulatorUp = await fetch(`http://${emulator}/`).then(() => true, () => false);

describe("settings through the API", { skip: !emulatorUp && "Firebase emulator is not running" }, () => {
  let server, base, admin, adminEmail;
  const call = async (method, path, body, token = admin) => {
    const res = await fetch(base + path, { method, headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  const signIn = async (email, password) =>
    (await (await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }),
    })).json()).idToken;
  const catalog = async () => (await call("GET", `/shop/catalog?x=${Math.random()}`, null, null)).body;

  before(async () => {
    const { default: app } = await import("../src/app.js");
    server = app.listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    base = `http://127.0.0.1:${server.address().port}/api`;
    adminEmail = "admin@cook.local";
    admin = await signIn(adminEmail, "cookadmin123");
    assert.ok(admin, "run npm run seed:emulator first");
  });
  after(async () => {
    await call("DELETE", "/content");
    server?.close();
  });

  test("only admins get in", async () => {
    for (const path of ["/settings", "/content", "/staff"]) assert.equal((await call("GET", path, null, null)).status, 401, path);
  });

  test("saved website text reaches the storefront, and reset brings the original back", async () => {
    const content = copy();
    content.promo = "Festive offer this week";
    content.contact.phone = "+91 98765 43210";
    assert.equal((await call("PUT", "/content", content)).status, 200);
    assert.equal((await catalog()).content.promo, "Festive offer this week");
    assert.equal((await catalog()).content.contact.phone, "+91 98765 43210");
    content.slides[0].link = "https://elsewhere.example";
    assert.equal((await call("PUT", "/content", content)).status, 400);
    assert.equal((await call("DELETE", "/content")).body.promo, DEFAULT_CONTENT.promo);
    assert.equal((await catalog()).content.promo, DEFAULT_CONTENT.promo);
  });

  test("settings are saved; cash on delivery cannot be the only way to pay and be off", async () => {
    const before = (await call("GET", "/settings")).body;
    assert.equal(before.razorpay, false);
    assert.equal((await call("PUT", "/settings", { ...settings, storeName: "New Name" })).status, 200);
    assert.equal((await catalog()).settings.storeName, "New Name");
    assert.equal((await catalog()).settings.alertEmail, undefined, "the alert address stays private");
    assert.equal((await call("PUT", "/settings", { ...settings, cod: false })).status, 400);
    await call("PUT", "/settings", { ...before, alertEmail: before.alertEmail });
  });

  test("staff: add, sign in, remove; you cannot remove yourself", async () => {
    const email = `staff${Date.now()}@example.com`;
    assert.equal((await call("POST", "/staff", { name: "Helper", email })).status, 400, "a new account needs a password");
    const made = await call("POST", "/staff", { name: "Helper", email, password: "helper-pass-1" });
    assert.equal(made.status, 201);
    assert.equal((await call("POST", "/staff", { name: "Helper", email, password: "helper-pass-1" })).status, 409);
    const theirs = await signIn(email, "helper-pass-1");
    assert.equal((await call("GET", "/settings", null, theirs)).status, 200);
    const list = (await call("GET", "/staff")).body;
    const me = list.find((s) => s.you);
    assert.equal(me.email, adminEmail);
    assert.equal((await call("DELETE", `/staff/${me.uid}`)).status, 400);
    await new Promise((r) => setTimeout(r, 1100)); // revocation is counted in whole seconds
    assert.equal((await call("DELETE", `/staff/${made.body.uid}`)).status, 204);
    assert.equal((await call("GET", "/staff")).body.some((s) => s.email === email), false);
    assert.equal((await call("PUT", "/settings", settings, theirs)).status, 401, "their old sign-in can no longer change things");
    assert.equal((await call("DELETE", `/staff/${made.body.uid}`)).status, 404);
  });
});

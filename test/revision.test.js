// The storefront reloads when this changes. Needs the Firebase emulator and a seeded database.
import assert from "node:assert/strict";
import { test } from "node:test";

const emulator = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
process.env.FIRESTORE_EMULATOR_HOST = emulator;
process.env.FIREBASE_PROJECT_ID ||= "demo-cook";
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= "127.0.0.1:9099";
delete process.env.AUTH_DISABLED;

const emulatorUp = await fetch(`http://${emulator}/`).then(() => true, () => false);

test("a successful admin change moves the storefront's version; reads and refused changes do not", { skip: !emulatorUp && "Firebase emulator is not running" }, async () => {
  const { default: app } = await import("../src/app.js");
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const login = await (await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "admin@cook.local", password: "cookadmin123", returnSecureToken: true }),
  })).json();
  const call = (method, path, body) => fetch(base + path, { method, headers: { "content-type": "application/json", authorization: `Bearer ${login.idToken}` }, body: body && JSON.stringify(body) });
  const version = async () => (await (await fetch(`${base}/shop/version`)).json()).v;
  const code = `V${Date.now().toString(36).toUpperCase()}`;
  try {
    const start = await version();
    await call("GET", "/coupons");
    assert.equal((await call("POST", "/coupons", { code: "x" })).status, 400);
    assert.equal(await version(), start);
    assert.equal((await call("POST", "/coupons", { code, type: "flat", value: 5, desc: "Five off" })).status, 201);
    const added = await version();
    assert.notEqual(added, start);
    assert.equal((await call("DELETE", `/coupons/${code}`)).status, 204);
    assert.notEqual(await version(), added, "an answer with no content still counts");
  } finally {
    server.close();
  }
});

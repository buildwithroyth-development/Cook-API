// The admin's "forgot password". Needs the Firebase emulator and a seeded database.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";

const emulator = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
process.env.FIRESTORE_EMULATOR_HOST = emulator;
process.env.FIREBASE_PROJECT_ID ||= "demo-cook";
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= "127.0.0.1:9099";
delete process.env.SMTP_USER; // saved to mail-outbox instead of sent
delete process.env.SMTP_PASS;

const emulatorUp = await fetch(`http://${emulator}/`).then(() => true, () => false);
const OUTBOX = new URL("../mail-outbox/", import.meta.url);

test("an admin is emailed a working reset link; nobody else is, and the answer is the same", { skip: !emulatorUp && "Firebase emulator is not running" }, async () => {
  const { auth } = await import("../src/config/firebase.js");
  const { default: app } = await import("../src/app.js");
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const ask = (email) => fetch(`http://127.0.0.1:${server.address().port}/api/auth/reset-password`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
  const mailTo = async (email) => (await readdir(OUTBOX).catch(() => [])).filter((f) => f.includes(`_${email}_`));
  const stamp = Date.now();
  const admin = `boss${stamp}@example.com`, shopper = `shopper${stamp}@example.com`, stranger = `nobody${stamp}@example.com`;
  try {
    const { uid } = await auth.createUser({ email: admin, password: "old-password-1" });
    await auth.setCustomUserClaims(uid, { admin: true });
    await auth.createUser({ email: shopper, password: "old-password-1" });
    for (const email of [admin, shopper, stranger]) {
      const res = await ask(email);
      assert.equal(res.status, 200, email);
      assert.deepEqual(await res.json(), { ok: true });
    }
    assert.equal((await mailTo(shopper)).length, 0);
    assert.equal((await mailTo(stranger)).length, 0);
    const [file] = await mailTo(admin);
    const html = await readFile(new URL(file, OUTBOX), "utf8");
    const link = new URL(html.match(/href="([^"]*oobCode=[^"]*)"/)[1].replaceAll("&amp;", "&"));
    const reset = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=fake`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ oobCode: link.searchParams.get("oobCode"), newPassword: "new-password-2" }),
    });
    assert.equal(reset.status, 200, "the link in the email sets a new password");
    assert.equal((await ask(admin)).status, 429, "not twice within a minute");
    assert.equal((await ask("not-an-email")).status, 400);
  } finally {
    server.close();
  }
});

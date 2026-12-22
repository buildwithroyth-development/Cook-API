// What the admin's new-order alert asks for. Needs the Firebase emulator.
import assert from "node:assert/strict";
import { test } from "node:test";

const emulator = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
process.env.FIRESTORE_EMULATOR_HOST = emulator;
process.env.FIREBASE_PROJECT_ID ||= "demo-cook";

const emulatorUp = await fetch(`http://${emulator}/`).then(() => true, () => false);

test("only orders placed after the given time come back", { skip: !emulatorUp && "Firebase emulator is not running" }, async () => {
  const { db } = await import("../src/config/firebase.js");
  const { newOrdersSince } = await import("../src/services/order.service.js");
  const first = await newOrdersSince("");
  assert.deepEqual(first.orders, []);
  const ref = db.collection("orders").doc(`ALERT${Date.now()}`);
  const createdAt = new Date(Date.parse(first.now) + 5).toISOString();
  await ref.create({ name: "Asha", total: 120, pay: "COD", createdAt, date: createdAt.slice(0, 10), customerId: "alert-test", lines: [], status: "Cancelled", paid: 0 });
  try {
    const mine = (await newOrdersSince(first.now)).orders.find((o) => o.id === ref.id);
    assert.deepEqual(mine, { id: ref.id, name: "Asha", total: 120, pay: "COD", createdAt });
    assert.equal((await newOrdersSince(createdAt)).orders.some((o) => o.id === ref.id), false);
  } finally {
    await ref.delete();
  }
});

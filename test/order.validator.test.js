import assert from "node:assert/strict";
import { test } from "node:test";
import { followOn, parseOrderChange } from "../src/validators/order.js";

test("accepts a status and an amount paid", () => {
  assert.deepEqual(parseOrderChange({ status: "Packed", paid: 120.4 }), { status: "Packed", paid: 120 });
});

test("accepts one field on its own", () => {
  assert.deepEqual(parseOrderChange({ status: "Delivered" }), { status: "Delivered" });
  assert.deepEqual(parseOrderChange({ paid: 0 }), { paid: 0 });
});

test("rejects an unknown status, a bad amount, and an empty change", () => {
  assert.throws(() => parseOrderChange({ status: "Lost" }), /Status must be one of/);
  assert.throws(() => parseOrderChange({ paid: -1 }), /Paid must be/);
  assert.throws(() => parseOrderChange({ paid: "10" }), /Paid must be/);
  assert.throws(() => parseOrderChange({}), /Nothing to change/);
  assert.throws(() => parseOrderChange(null), /JSON/);
});

test("a delivered cash order is marked as paid", () => {
  assert.deepEqual(followOn({ pay: "Cash on delivery", total: 935, paid: 0 }, { status: "Delivered" }), { paid: 935 });
  assert.deepEqual(followOn({ pay: "UPI", total: 935, paid: 0 }, { status: "Delivered" }), {});
  assert.deepEqual(followOn({ pay: "Cash on delivery", total: 935, paid: 935 }, { status: "Delivered" }), {});
});

test("a refunded order has nothing left paid", () => {
  assert.deepEqual(followOn({ pay: "UPI", total: 120, paid: 120 }, { status: "Refunded" }), { paid: 0 });
  assert.deepEqual(followOn({ pay: "UPI", total: 120, paid: 0 }, { status: "Refunded" }), {});
});

test("an amount the admin sets is left alone", () => {
  assert.deepEqual(followOn({ pay: "Cash on delivery", total: 935, paid: 0 }, { status: "Delivered", paid: 500 }), {});
});

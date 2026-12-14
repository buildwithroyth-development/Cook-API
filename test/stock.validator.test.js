import assert from "node:assert/strict";
import { test } from "node:test";
import { parseStockChanges } from "../src/validators/product.js";

const change = { productId: "abc", w: "200 g" };

test("keeps only the fields that were sent", () => {
  assert.deepEqual(parseStockChanges({ changes: [{ ...change, stock: 0, price: 1 }] }), [
    { productId: "abc", w: "200 g", fields: { stock: 0 } },
  ]);
  assert.deepEqual(parseStockChanges({ changes: [{ ...change, expiry: "" }] })[0].fields, { expiry: "" });
});

test("rejects bad counts, dates, ids and empty saves", () => {
  for (const changes of [
    undefined,
    [],
    [change],
    [{ ...change, stock: -1 }],
    [{ ...change, stock: 1.5 }],
    [{ ...change, expiry: "2026-02-30" }],
    [{ ...change, productId: "a/b", stock: 1 }],
  ]) {
    assert.throws(() => parseStockChanges({ changes }), { status: 400 });
  }
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseProduct } from "../src/validators/product.js";

const valid = { name: " Idli Podi ", categoryId: "podi", sizes: [{ w: "200 g", price: 80, stock: 5 }] };

test("fills defaults and drops unknown fields", () => {
  const product = parseProduct({ ...valid, hacked: true });
  assert.equal(product.name, "Idli Podi");
  assert.equal(product.visible, true);
  assert.equal(product.offer.pct, 0);
  assert.equal(product.sizes[0].mrp, null);
  assert.equal("hacked" in product, false);
});

const invalid = {
  "no name": { name: " " },
  "no category": { categoryId: "" },
  "no sizes": { sizes: [] },
  "zero price": { sizes: [{ w: "200 g", price: 0 }] },
  "MRP below price": { sizes: [{ w: "200 g", price: 80, mrp: 70 }] },
  "negative stock": { sizes: [{ w: "200 g", price: 80, stock: -1 }] },
  "duplicate sizes": { sizes: [{ w: "200 g", price: 80 }, { w: "200 G", price: 90 }] },
  "offer over 90%": { offer: { pct: 95 } },
  "offer ends before start": { offer: { pct: 10, start: "2026-12-10", end: "2026-12-01" } },
  "impossible date": { offer: { pct: 10, start: "2026-02-30" } },
  "script link as photo": { image: "javascript:alert(1)" },
};

for (const [label, patch] of Object.entries(invalid)) {
  test(`rejects ${label}`, () => {
    assert.throws(() => parseProduct({ ...valid, ...patch }), { status: 400 });
  });
}

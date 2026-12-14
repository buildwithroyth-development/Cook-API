import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCategory, parseProductIds } from "../src/validators/category.js";
import { planImport } from "../src/validators/import.js";

test("keeps only the name and photo", () => {
  assert.deepEqual(parseCategory({ name: "  Malt ", visible: false, extra: 1 }), { name: "Malt", image: "" });
});

test("rejects a missing or unusable name and a bad photo link", () => {
  for (const body of [{}, { name: "!!!" }, { name: "x".repeat(61) }, { name: "Malt", image: "javascript:alert(1)" }]) {
    assert.throws(() => parseCategory(body), { status: 400 });
  }
});

test("product ids are checked and repeats dropped", () => {
  assert.deepEqual(parseProductIds({ productIds: ["a1", "a1", "b2"] }), ["a1", "b2"]);
  for (const productIds of [undefined, [], ["a/b"], [1]]) {
    assert.throws(() => parseProductIds({ productIds }), { status: 400 });
  }
});

test("import finds a renamed category by its new name", () => {
  const csv = "name,category,size,price,stock\nRagi Malt,Health Drinks,200 g,90,5\nDosa Mix,Malt,200 g,80,5";
  const plan = planImport(csv, { categories: [{ id: "malt", name: "Health Drinks" }], productNames: [] });
  assert.equal(plan.products[0].categoryId, "malt");
  assert.equal(plan.products[1].categoryId, "malt-2");
  assert.deepEqual(plan.newCategories, [{ id: "malt-2", name: "Malt" }]);
});

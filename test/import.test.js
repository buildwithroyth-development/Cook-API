import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCsv } from "../src/utils/csv.js";
import { planImport } from "../src/validators/import.js";

const empty = { categories: [], productNames: [] };

test("reads quoted cells with commas, quotes and line breaks", () => {
  const rows = parseCsv('﻿a,b\r\n"Dal Idli, Rice","say ""hi""\nagain"\r\n\r\nx,y');
  assert.deepEqual(rows.map((r) => r.cells), [["a", "b"], ["Dal Idli, Rice", 'say "hi"\nagain'], ["x", "y"]]);
  assert.deepEqual(rows.map((r) => r.line), [1, 2, 5]);
});

test("groups pack sizes, hides products and lists new categories", () => {
  const csv = "Name,Category,Size,Price,Stock,MRP\nIdli Podi,Podi,200 g,80,5,90\nidli podi,podi,500 g,180,2,";
  const plan = planImport(csv, empty);
  assert.equal(plan.products.length, 1);
  assert.equal(plan.products[0].sizes.length, 2);
  assert.equal(plan.products[0].visible, false);
  assert.deepEqual(plan.newCategories, [{ id: "podi", name: "Podi" }]);
});

test("skips bad rows and says why, keeping the good ones", () => {
  const csv = [
    "name,category,size,price,stock",
    "Old,Podi,200 g,80,5",
    "No price,Podi,200 g,,5",
    "Words,Podi,200 g,cheap,5",
    "Good,Podi,200 g,80,5",
    "Good,Podi,200 G,90,5",
    "Good,Flour,1 kg,90,5",
  ].join("\n");
  const plan = planImport(csv, { categories: [{ id: "podi", name: "Podi" }], productNames: ["old"] });
  assert.deepEqual(plan.products.map((p) => p.name), ["Good"]);
  assert.equal(plan.products[0].sizes.length, 1);
  assert.deepEqual(plan.skipped.map((s) => s.line), [2, 3, 4, 6, 7]);
  assert.deepEqual(plan.newCategories, []);
});

test("rejects a file without the column names", () => {
  assert.throws(() => planImport("Idli Podi,Podi,200 g,80,5", empty), { status: 400 });
});

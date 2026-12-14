import assert from "node:assert/strict";
import { test } from "node:test";
import { productId } from "../src/utils/productId.js";

test("pads the number to four digits and grows past them", () => {
  assert.equal(productId(1), "CWS-0001");
  assert.equal(productId(93), "CWS-0093");
  assert.equal(productId(12345), "CWS-12345");
});

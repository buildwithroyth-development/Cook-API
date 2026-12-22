import assert from "node:assert/strict";
import { test } from "node:test";
import { parseNewUser } from "../src/validators/user.js";

test("accepts a good user and tidies the email", () => {
  assert.deepEqual(parseNewUser({ name: " Asha ", email: " Asha@Mail.com ", password: "longenough" }), {
    name: "Asha", email: "asha@mail.com", password: "longenough",
  });
});

test("rejects bad input", () => {
  for (const body of [null, {}, { name: "A", email: "x", password: "longenough" }, { name: "A", email: "a@b.co", password: "short" }, { name: "", email: "a@b.co", password: "longenough" }]) {
    assert.throws(() => parseNewUser(body), { status: 400 });
  }
});

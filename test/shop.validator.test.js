import assert from "node:assert/strict";
import { test } from "node:test";
import * as check from "../src/validators/shop.js";

test("email and code", () => {
  assert.equal(check.email("  Priya@Example.COM "), "priya@example.com");
  assert.throws(() => check.email("priya@"), /valid email/);
  assert.equal(check.code(" 012345 "), "012345");
  assert.throws(() => check.code("12345"), /6-digit/);
});

test("phone accepts +91 and spaces, refuses short or landline-like numbers", () => {
  assert.equal(check.phone("+91 98765 43210"), "9876543210");
  assert.throws(() => check.phone("12345"), /10-digit/);
  assert.throws(() => check.phone("1234567890"), /10-digit/);
  assert.equal(check.phone("", { required: false }), "");
});

test("cart lines are merged and limited", () => {
  const items = check.cartItems([{ id: "CWS-0001", w: "Standard pack", q: 2 }, { id: "CWS-0001", w: "Standard pack", q: 3 }]);
  assert.deepEqual(items, [{ id: "CWS-0001", w: "Standard pack", q: 5 }]);
  assert.throws(() => check.cartItems([]), /empty/);
  assert.throws(() => check.cartItems([{ id: "CWS-0001", w: "Standard pack", q: 1.5 }]), /whole numbers/);
  assert.throws(() => check.cartItems([{ id: "../x", w: "Standard pack", q: 1 }]), /Unknown product/);
  assert.throws(() => check.cartItems([{ id: "CWS-0001", w: "Standard pack", q: 51 }]), /At most 50/);
});

test("checkout needs a full address and a payment choice", () => {
  const body = {
    items: [{ id: "CWS-0001", w: "Standard pack", q: 1 }], pay: "COD", phone: "9876543210",
    address: { name: "Priya", line: "12, 4th Cross, Kalyan Nagar", city: "Bangalore", state: "Karnataka", pin: "560043" },
  };
  const parsed = check.checkout({ ...body, coupon: " welcome10 ", extra: "ignored" });
  assert.equal(parsed.coupon, "WELCOME10");
  assert.equal(parsed.express, false);
  assert.equal("extra" in parsed, false);
  assert.throws(() => check.checkout({ ...body, pay: "Bitcoin" }), /how you want to pay/);
  assert.throws(() => check.checkout({ ...body, address: { ...body.address, pin: "56004" } }), /pincode/);
});

test("reviews need 1 to 5 stars and some words", () => {
  assert.deepEqual(check.review({ productId: "CWS-0001", rating: 5, text: " Lovely " }), { productId: "CWS-0001", rating: 5, text: "Lovely" });
  assert.throws(() => check.review({ productId: "CWS-0001", rating: 6, text: "ok ok" }), /1 to 5/);
  assert.throws(() => check.review({ productId: "CWS-0001", rating: 4, text: "" }), /Enter your review/);
});

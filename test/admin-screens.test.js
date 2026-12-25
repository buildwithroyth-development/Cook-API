// The admin's coupons, combos, reviews, customers, messages and subscribers.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

process.env.FIREBASE_PROJECT_ID ||= "demo-cook";
delete process.env.SMTP_USER; // never send real email from a test
delete process.env.SMTP_PASS;
delete process.env.AUTH_DISABLED;

const { couponCode, parseCombo, parseCoupon } = await import("../src/validators/offers.js");

const good = { type: "percent", value: 10, min: 299, max: 150, desc: "10% off", active: true, firstOrderOnly: true };

describe("coupon and combo checks", () => {
  test("a good coupon passes and is cleaned", () => {
    assert.deepEqual(parseCoupon(good), good);
    assert.equal(couponCode(" welcome10 "), "WELCOME10");
    assert.deepEqual(parseCoupon({ type: "ship", desc: "Free delivery", value: 99, max: 5 }), { type: "ship", value: 0, min: 0, max: null, desc: "Free delivery", active: true, firstOrderOnly: false });
    assert.equal(parseCoupon({ type: "flat", value: 50, desc: "₹50 off", max: 77 }).max, null, "only percent coupons have a cap");
  });

  test("bad codes are refused", () => {
    for (const bad of ["", "ab", "has space", "WAYTOOLONGCODE1234567", "a/b", undefined, "<b>x</b>"]) assert.throws(() => couponCode(bad), /code/i);
  });

  test("bad coupons are refused", () => {
    for (const change of [{ type: "bogus" }, { value: 0 }, { value: 95 }, { value: 1.5 }, { min: -1 }, { min: "5" }, { max: 0 }, { desc: "" }, { desc: "x".repeat(121) }, { active: "yes" }]) {
      assert.throws(() => parseCoupon({ ...good, ...change }), undefined, JSON.stringify(change));
    }
    assert.throws(() => parseCoupon({ ...good, type: "flat", value: 0 }));
  });

  test("combos need a name, 2 to 10 different products and a price", () => {
    const combo = { name: "Health Combo", desc: "Three mixes", price: 249, items: ["CWS-0001", "CWS-0002"] };
    assert.deepEqual(parseCombo(combo), { ...combo, active: true });
    for (const change of [{ name: "" }, { items: ["CWS-0001"] }, { items: ["CWS-0001", "CWS-0001"] }, { items: Array.from({ length: 11 }, (_, i) => `P${i}`) }, { items: ["CWS-0001", "../x"] }, { items: "CWS-0001,CWS-0002" }, { price: 0 }, { price: 99.5 }, { price: "99" }, { active: 1 }]) {
      assert.throws(() => parseCombo({ ...combo, ...change }), undefined, JSON.stringify(change));
    }
  });
});

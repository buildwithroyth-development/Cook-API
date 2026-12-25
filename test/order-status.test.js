// Moving an order through Packed, Delivered, Cancelled and Refunded, and the emails that go with it.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

process.env.FIREBASE_PROJECT_ID ||= "demo-cook";
delete process.env.SMTP_USER; // never send real email from a test
delete process.env.SMTP_PASS;
delete process.env.AUTH_DISABLED;

const { NEXT } = await import("../src/services/order.service.js");
const { orderStatusEmail } = await import("../src/services/emails.js");

const order = (status, extra = {}) => ({
  id: "10999", name: "Asha Rao", email: "asha@example.com", status, pay: "COD", paid: 0, total: 290, sub: 240, disc: 0, ship: 50,
  date: "2026-12-21", express: false, lines: [{ pid: "CWS-1", product: "ABC Malt", w: "Standard pack", q: 2, price: 120 }], ...extra,
});

describe("status rules and emails", () => {
  test("an order only moves forward, and Refunded is final", () => {
    assert.deepEqual(NEXT.New, ["Packed", "Delivered", "Cancelled", "Refunded"]);
    assert.deepEqual(NEXT.Packed, ["Delivered", "Cancelled", "Refunded"]);
    assert.deepEqual(NEXT.Delivered, ["Refunded"]);
    assert.deepEqual(NEXT.Cancelled, ["Refunded"]);
    assert.deepEqual(NEXT.Refunded, []);
  });

  test("each step has a customer email, and New has none", () => {
    assert.equal(orderStatusEmail(order("New")), null);
    const subjects = ["Packed", "Delivered", "Cancelled", "Refunded"].map((s) => orderStatusEmail(order(s)).subject);
    assert.match(subjects[0], /packed/i);
    assert.match(subjects[1], /delivered/i);
    assert.match(subjects[2], /cancelled/i);
    assert.match(subjects[3], /refund/i);
    assert.ok(subjects.every((s) => s.includes("#10999")));
  });

  test("a cancelled online order promises a refund; a cancelled cash order does not", () => {
    const online = orderStatusEmail(order("Cancelled", { pay: "UPI", paid: 290 }));
    assert.match(online.text, /refunded/);
    assert.match(online.html, /₹290/);
    const cash = orderStatusEmail(order("Cancelled"));
    assert.doesNotMatch(cash.text, /refund/i);
    assert.match(cash.html, /not been charged/);
  });

  test("customer details in the email are escaped", () => {
    const mail = orderStatusEmail(order("Packed", { name: '<script>alert(1)</script> Bob' }));
    assert.doesNotMatch(mail.html, /<script>/);
  });
});

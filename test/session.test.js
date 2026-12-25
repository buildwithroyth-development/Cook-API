import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { paymentSignatureValid, webhookSignatureValid } from "../src/services/razorpay.js";
import { createSession, readSession } from "../src/utils/session.js";

test("a session reads back, and an altered or expired one does not", () => {
  const token = createSession({ id: "abc123", email: "a@b.in" }, 1000);
  assert.equal(readSession(token, 2000).sub, "abc123");
  assert.equal(readSession(token, 1000 + 61 * 864e5), null);
  const [payload, signature] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ sub: "someone-else", exp: 9e15 })).toString("base64url");
  assert.equal(readSession(`${forged}.${signature}`, 2000), null);
  assert.equal(readSession(`${payload}.x${signature.slice(1)}`, 2000), null);
  assert.equal(readSession("nonsense", 2000), null);
  assert.equal(readSession(undefined, 2000), null);
});

test("Razorpay payment and webhook signatures", () => {
  const secret = "test_secret";
  const signature = createHmac("sha256", secret).update("order_1|pay_1").digest("hex");
  assert.equal(paymentSignatureValid({ orderId: "order_1", paymentId: "pay_1", signature }, secret), true);
  assert.equal(paymentSignatureValid({ orderId: "order_2", paymentId: "pay_1", signature }, secret), false);
  const body = Buffer.from('{"event":"payment.captured"}');
  const hook = createHmac("sha256", "hook").update(body).digest("hex");
  assert.equal(webhookSignatureValid(body, hook, "hook"), true);
  assert.equal(webhookSignatureValid(body, hook, "other"), false);
  assert.equal(webhookSignatureValid(body, undefined, "hook"), false);
});

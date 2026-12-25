// Signed customer sessions: "<payload>.<signature>", like a small JWT signed with HMAC-SHA256.
// The storefront keeps the token and sends it as "Authorization: Bearer <token>".
import { createHmac, timingSafeEqual } from "node:crypto";
import { isProduction } from "../config/shop.js";

const DAYS = 60;

export function secret() {
  const value = process.env.SESSION_SECRET;
  if (value && value.length >= 32) return value;
  if (isProduction) throw new Error("SESSION_SECRET must be set to at least 32 characters");
  return "local-development-secret-do-not-use-in-production";
}

const b64 = (text) => Buffer.from(text).toString("base64url");
const sign = (data) => createHmac("sha256", secret()).update(data).digest("base64url");

export function createSession(customer, now = Date.now()) {
  const payload = b64(JSON.stringify({ sub: customer.id, email: customer.email, exp: now + DAYS * 864e5 }));
  return `${payload}.${sign(payload)}`;
}

// Returns { sub, email } or null when the token is missing, altered or expired.
export function readSession(token, now = Date.now()) {
  if (typeof token !== "string") return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof data.sub === "string" && data.exp > now ? data : null;
  } catch {
    return null;
  }
}

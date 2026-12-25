// Email login codes. Only a keyed hash of the code is stored; it expires after 10 minutes
// and allows 5 tries. Codes can be re-sent after 30 seconds, at most 5 times an hour.
import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { db } from "../config/firebase.js";
import { isProduction } from "../config/shop.js";
import { httpError } from "../utils/httpError.js";
import { createSession, secret } from "../utils/session.js";
import { findOrCreateCustomer } from "./customer.service.js";
import { loginCodeEmail } from "./emails.js";
import { mailConfigured, sendMail } from "./mail.service.js";
import { loadShop } from "./settings.service.js";

const codes = db.collection("loginCodes");
const LIFETIME = 10 * 60e3;
const RESEND_AFTER = 30e3;
const SENDS_PER_HOUR = 5;
const TRIES = 5;

const docFor = (email) => codes.doc(createHash("sha256").update(email).digest("hex").slice(0, 32));
const hashOf = (email, code) => createHmac("sha256", secret()).update(`${email}:${code}`).digest("hex");

export async function sendLoginCode(email, now = Date.now()) {
  const ref = docFor(email);
  const code = String(randomInt(0, 1e6)).padStart(6, "0");
  await db.runTransaction(async (t) => {
    const old = (await t.get(ref)).data();
    if (old && now - old.sentAt < RESEND_AFTER) {
      throw httpError(429, `Please wait ${Math.ceil((RESEND_AFTER - (now - old.sentAt)) / 1000)} seconds before asking for another code`);
    }
    const fresh = !old || now - old.windowStart > 3600e3;
    const sends = fresh ? 1 : old.sends + 1;
    if (sends > SENDS_PER_HOUR) throw httpError(429, "Too many codes asked for. Please try again in an hour.");
    t.set(ref, { hash: hashOf(email, code), expiresAt: now + LIFETIME, sentAt: now, tries: 0, sends, windowStart: fresh ? now : old.windowStart });
  });
  await loadShop();
  const mail = loginCodeEmail(code);
  const result = await sendMail({ to: email, ...mail });
  if (mailConfigured && !result.sent) throw httpError(502, "We could not send the email. Please try again.");
  // On your own computer without SMTP, the code comes back so the shop can be tried without an inbox.
  return !isProduction && !mailConfigured ? { devCode: code } : {};
}

export async function verifyLoginCode(email, code, now = Date.now()) {
  const ref = docFor(email);
  const ok = await db.runTransaction(async (t) => {
    const saved = (await t.get(ref)).data();
    if (!saved || saved.expiresAt < now) throw httpError(400, "This code has expired. Please ask for a new one.");
    if (saved.tries >= TRIES) throw httpError(429, "Too many wrong tries. Please ask for a new code.");
    const match = timingSafeEqual(Buffer.from(saved.hash), Buffer.from(hashOf(email, code)));
    if (match) t.delete(ref);
    else t.update(ref, { tries: saved.tries + 1 });
    return match;
  });
  if (!ok) throw httpError(400, "That code is not right. Please check the email and try again.");
  const customer = await findOrCreateCustomer(email);
  return { token: createSession(customer), customer };
}

// "Forgot password" for the admin. The link is made by Firebase but emailed by our own mail
// account, which arrives more reliably than Firebase's sender. Only admin accounts get one.
import { createHash } from "node:crypto";
import { auth, db } from "../config/firebase.js";
import { httpError } from "../utils/httpError.js";
import { passwordResetEmail } from "./emails.js";
import { sendMail } from "./mail.service.js";
import { loadShop } from "./settings.service.js";

const requests = db.collection("passwordResets");
const WAIT = 60e3;

export async function sendResetLink(email) {
  // counted for every address, so the answer is the same whether an account exists or not
  const ref = requests.doc(createHash("sha256").update(email).digest("hex").slice(0, 32));
  await db.runTransaction(async (t) => {
    const last = (await t.get(ref)).data()?.at ?? 0;
    if (Date.now() - last < WAIT) throw httpError(429, "A link was just asked for. Please wait a minute and try again.");
    t.set(ref, { at: Date.now() });
  });

  const user = await auth.getUserByEmail(email).catch((e) => (e.code === "auth/user-not-found" ? null : Promise.reject(e)));
  if (!user || user.disabled || user.customClaims?.admin !== true) return;
  const link = await auth.generatePasswordResetLink(email);
  await loadShop();
  const result = await sendMail({ to: email, ...passwordResetEmail(link) });
  if (result.error) throw httpError(502, "The email could not be sent. Please try again later.");
}

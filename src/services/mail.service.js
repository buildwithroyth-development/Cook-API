// Sends email through Gmail SMTP (SMTP_USER + SMTP_PASS, a Gmail "app password").
// Without them, on your own computer each email is saved to mail-outbox/ as an HTML file instead.
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import nodemailer from "nodemailer";
import { isProduction, SHOP } from "../config/shop.js";

const env = process.env;
export const mailConfigured = Boolean(env.SMTP_USER && env.SMTP_PASS);
const OUTBOX = fileURLToPath(new URL("../../mail-outbox/", import.meta.url));

let transport;
function smtp() {
  transport ??= nodemailer.createTransport({
    host: env.SMTP_HOST || "smtp.gmail.com",
    port: Number(env.SMTP_PORT || 465),
    secure: Number(env.SMTP_PORT || 465) === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
  return transport;
}

const fileName = (to, subject) =>
  `${new Date().toISOString().replace(/[:.]/g, "-")}_${to}_${subject}`.replace(/[^\w@.-]+/g, "_").slice(0, 150) + ".html";

// Never throws: a failed email must not undo an order that is already saved.
export async function sendMail({ to, subject, html, text, replyTo }) {
  try {
    if (mailConfigured) {
      await smtp().sendMail({ from: env.MAIL_FROM || `"${SHOP.name}" <${env.SMTP_USER}>`, to, subject, html, text, replyTo });
      return { sent: true };
    }
    if (isProduction) {
      console.warn(`Email not sent (SMTP_USER and SMTP_PASS are not set): "${subject}" to ${to}`);
      return { sent: false };
    }
    await mkdir(OUTBOX, { recursive: true });
    const file = OUTBOX + fileName(to, subject);
    await writeFile(file, `<!-- To: ${to} | Subject: ${subject} -->\n${html}`);
    console.log(`Email saved (not sent): ${file}`);
    return { sent: false, file };
  } catch (err) {
    console.error(`Email to ${to} failed:`, err.message);
    return { sent: false, error: err.message };
  }
}

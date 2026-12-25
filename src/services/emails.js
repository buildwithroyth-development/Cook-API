// The emails the shop sends. Plain tables and inline styles, so they look right in Gmail and Outlook.
import { DELIVERY_DAYS, SHOP } from "../config/shop.js";
import { addDays, longDate } from "../utils/dates.js";

const C = { ink: "#23302A", soft: "#55635A", green: "#56755D", deep: "#3F5A46", gold: "#E8D9B5", cream: "#FBF8F0", line: "#E5DDCB" };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const inr = (n) => "₹" + Number(n).toLocaleString("en-IN");
const PAY = { COD: "Cash on delivery", UPI: "UPI", Card: "Card", Online: "Paid online", Netbanking: "Netbanking", Wallet: "Wallet" };

function layout(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${C.cream};font-family:Segoe UI,Roboto,Arial,sans-serif;color:${C.ink}">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${C.cream}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border:1px solid ${C.line};border-radius:14px;overflow:hidden">
<tr><td style="background:${C.deep};padding:20px 28px;color:#fff;font-family:Georgia,serif;font-size:21px">${esc(SHOP.name)}</td></tr>
<tr><td style="height:5px;background:${C.gold};line-height:5px;font-size:0">&nbsp;</td></tr>
<tr><td style="padding:28px">${body}</td></tr>
<tr><td style="padding:18px 28px;background:${C.cream};border-top:1px solid ${C.line};font-size:12.5px;color:${C.soft};line-height:1.6">
${esc(SHOP.address)}<br>Call or WhatsApp ${esc(SHOP.phone)} · <a href="mailto:${esc(SHOP.email)}" style="color:${C.deep}">${esc(SHOP.email)}</a></td></tr>
</table></td></tr></table></body></html>`;
}

const button = (href, label) =>
  `<a href="${esc(href)}" style="display:inline-block;background:${C.green};color:#fff;text-decoration:none;font-weight:700;padding:12px 26px;border-radius:999px">${esc(label)}</a>`;

function itemsTable(order) {
  const rows = order.lines
    .map((l) => `<tr><td style="padding:9px 0;border-bottom:1px solid ${C.line}">${esc(l.product ?? l.name)}<br><span style="color:${C.soft};font-size:13px">${esc(l.w ?? "")} × ${l.q}</span></td>
<td align="right" style="padding:9px 0;border-bottom:1px solid ${C.line};white-space:nowrap">${inr(l.price * l.q)}</td></tr>`)
    .join("");
  const sumRow = (label, value, style = "") => `<tr><td style="padding:5px 0;${style}">${label}</td><td align="right" style="padding:5px 0;white-space:nowrap;${style}">${value}</td></tr>`;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:14.5px">${rows}
${sumRow("Subtotal", inr(order.sub))}
${(order.combos ?? []).map((c) => sumRow(`${esc(c.name)}${c.q > 1 ? ` × ${c.q}` : ""} saving`, "− " + inr(c.saving), "color:#1F6B3A")).join("")}
${order.disc ? sumRow(`Coupon ${esc(order.coupon)}`, "− " + inr(order.disc), "color:#1F6B3A") : ""}
${sumRow(order.express ? "Express delivery" : "Delivery", order.ship ? inr(order.ship) : "FREE")}
${sumRow("Total", inr(order.total), `font-weight:800;font-size:17px;border-top:2px solid ${C.deep};padding-top:10px`)}</table>`;
}

const addressBlock = (o) =>
  `<b>${esc(o.address.name)}</b><br>${esc(o.address.line)}<br>${esc(o.address.city)}, ${esc(o.address.state)} ${esc(o.address.pin)}<br>+91 ${esc(o.phone)}`;

export function loginCodeEmail(code) {
  const subject = `${code} is your ${SHOP.name} login code`;
  const html = layout(subject, `<h1 style="margin:0 0 10px;font-family:Georgia,serif;font-weight:400;font-size:24px">Your login code</h1>
<p style="margin:0 0 18px;color:${C.soft};line-height:1.6">Enter this code on the website to sign in. It works for 10 minutes.</p>
<p style="margin:0 0 18px;font-size:34px;font-weight:800;letter-spacing:.3em;color:${C.deep}">${esc(code)}</p>
<p style="margin:0;color:${C.soft};font-size:13px;line-height:1.6">If you did not ask for this code, you can ignore this email. Never share this code with anyone; we will never ask for it.</p>`);
  return { subject, html, text: `Your ${SHOP.name} login code is ${code}. It works for 10 minutes.` };
}

export function orderConfirmationEmail(order) {
  const eta = longDate(addDays(order.date, order.express ? DELIVERY_DAYS.express : DELIVERY_DAYS.standard));
  const paid = order.paid >= order.total;
  const subject = `Order #${order.id} confirmed – ${SHOP.name}`;
  const html = layout(subject, `<h1 style="margin:0 0 6px;font-family:Georgia,serif;font-weight:400;font-size:24px">Thank you, ${esc(order.name.split(" ")[0])}!</h1>
<p style="margin:0 0 20px;color:${C.soft};line-height:1.6">We have received your order <b style="color:${C.ink}">#${esc(order.id)}</b> and will start packing it soon. Expected delivery by <b style="color:${C.ink}">${esc(eta)}</b>.</p>
${itemsTable(order)}
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:22px;font-size:14px;line-height:1.6"><tr>
<td valign="top" style="padding-right:12px"><div style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:${C.green};font-weight:700;margin-bottom:4px">Delivering to</div>${addressBlock(order)}</td>
<td valign="top"><div style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:${C.green};font-weight:700;margin-bottom:4px">Payment</div>
${esc(PAY[order.pay] ?? order.pay)}<br>${paid ? `<b style="color:#1F6B3A">Paid ${inr(order.paid)}</b>` : `<b>Pay ${inr(order.total)} when it arrives</b>`}</td></tr></table>
<p style="margin:26px 0 0">${button(`${SHOP.websiteUrl}/orders`, "View my orders")}</p>
<p style="margin:18px 0 0;color:${C.soft};font-size:13px;line-height:1.6">You can download the invoice from My orders. If something arrives damaged, tell us within 48 hours with a video of opening the parcel and we will replace it.</p>`);
  const text = `Thank you! Order #${order.id} is confirmed. Total ${inr(order.total)} (${PAY[order.pay] ?? order.pay}). Expected delivery by ${eta}. ${SHOP.websiteUrl}/orders`;
  return { subject, html, text };
}

// Sent to the customer when the shop moves an order on. Returns null for steps with no email.
export function orderStatusEmail(order) {
  const first = esc(order.name.split(" ")[0]);
  const online = order.pay !== "COD";
  const STEPS = {
    Packed: {
      subject: `Order #${order.id} is packed – ${SHOP.name}`,
      title: "Your order is packed",
      message: `Good news, ${first}! Order <b style="color:${C.ink}">#${esc(order.id)}</b> is packed and will be handed to the courier soon. Expected delivery by <b style="color:${C.ink}">${esc(longDate(addDays(order.date, order.express ? DELIVERY_DAYS.express : DELIVERY_DAYS.standard)))}</b>.`,
      text: `Order #${order.id} is packed and will be on its way soon.`,
    },
    Delivered: {
      subject: `Order #${order.id} was delivered – ${SHOP.name}`,
      title: "Your order was delivered",
      message: `Order <b style="color:${C.ink}">#${esc(order.id)}</b> has been delivered. We hope you enjoy it, ${first}! If anything is not right, tell us within 48 hours with a video of opening the parcel and we will replace it. You can also leave a review from My orders.`,
      text: `Order #${order.id} was delivered. Thank you for shopping with us!`,
    },
    Cancelled: {
      subject: `Order #${order.id} was cancelled – ${SHOP.name}`,
      title: "Your order was cancelled",
      message: `Order <b style="color:${C.ink}">#${esc(order.id)}</b> has been cancelled.${online && order.paid > 0 ? ` We will refund ${inr(order.paid)} to your original payment method. Banks usually take 5 to 7 working days.` : " You have not been charged."} If you did not expect this, please call or WhatsApp us.`,
      text: `Order #${order.id} was cancelled.${online && order.paid > 0 ? ` ${inr(order.paid)} will be refunded.` : ""}`,
    },
    Refunded: {
      subject: `Refund for order #${order.id} – ${SHOP.name}`,
      title: "Your refund is on its way",
      message: `We have refunded ${inr(order.total)} for order <b style="color:${C.ink}">#${esc(order.id)}</b> to your original payment method. Banks usually take 5 to 7 working days to show it.`,
      text: `We refunded ${inr(order.total)} for order #${order.id}. It can take 5 to 7 working days to show.`,
    },
  };
  const step = STEPS[order.status];
  if (!step) return null;
  const html = layout(step.subject, `<h1 style="margin:0 0 10px;font-family:Georgia,serif;font-weight:400;font-size:24px">${step.title}</h1>
<p style="margin:0 0 20px;color:${C.soft};line-height:1.6">${step.message}</p>
${itemsTable(order)}
<p style="margin:26px 0 0">${button(`${SHOP.websiteUrl}/orders`, "View my orders")}</p>`);
  return { subject: step.subject, html, text: `${step.text} ${SHOP.websiteUrl}/orders` };
}

export function newOrderAlertEmail(order) {
  const subject = `New order #${order.id} · ${inr(order.total)} · ${order.pay === "COD" ? "Cash on delivery" : "Paid online"}`;
  const html = layout(subject, `<h1 style="margin:0 0 6px;font-family:Georgia,serif;font-weight:400;font-size:24px">New order #${esc(order.id)}</h1>
<p style="margin:0 0 18px;color:${C.soft}">${esc(longDate(order.date))}, ${esc(order.time)} · ${order.express ? "<b style=\"color:#A8231A\">Express delivery</b>" : "Standard delivery"}</p>
${order.stockShort ? `<p style="margin:0 0 16px;padding:10px 14px;background:#FBE9E7;color:#A8231A;border-radius:8px"><b>Stock ran short</b> for an item in this paid order. Check stock before packing.</p>` : ""}
${itemsTable(order)}
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:22px;font-size:14px;line-height:1.6"><tr>
<td valign="top" style="padding-right:12px"><div style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:${C.green};font-weight:700;margin-bottom:4px">Customer</div>${addressBlock(order)}<br>${esc(order.email)}</td>
<td valign="top"><div style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:${C.green};font-weight:700;margin-bottom:4px">Payment</div>
${esc(PAY[order.pay] ?? order.pay)}<br>${order.paid >= order.total ? `<b style="color:#1F6B3A">Paid ${inr(order.paid)}</b>` : `<b>Collect ${inr(order.total)}</b>`}</td></tr></table>
<p style="margin:26px 0 0">${button(SHOP.adminUrl, "Open the admin panel")}</p>`);
  return { subject, html, text: `New order #${order.id}: ${inr(order.total)} from ${order.name} (+91 ${order.phone}).` };
}

export function welcomeEmail(coupon = null) {
  const offer = coupon ? (coupon.type === "percent" ? `${coupon.value}% off` : coupon.type === "flat" ? `${inr(coupon.value)} off` : "free delivery") : "";
  const subject = `Welcome to ${SHOP.name}`;
  const html = layout(subject, `<h1 style="margin:0 0 10px;font-family:Georgia,serif;font-weight:400;font-size:24px">Thank you for joining us</h1>
<p style="margin:0 0 16px;color:${C.soft};line-height:1.6">You will hear from us when there are new mixes, festive specials and offers. Nothing more.</p>
${coupon ? `<p style="margin:0 0 8px;color:${C.soft}">For your first order, use this code for ${esc(offer)}:</p>
<p style="margin:0 0 22px;display:inline-block;padding:10px 18px;border:2px dashed ${C.green};border-radius:10px;font-size:22px;font-weight:800;letter-spacing:.12em;color:${C.deep}">${esc(coupon.code)}</p>` : ""}
<p style="margin:0">${button(`${SHOP.websiteUrl}/shop?c=all`, "Start shopping")}</p>
<p style="margin:18px 0 0;color:${C.soft};font-size:12.5px">To stop these emails, reply with "unsubscribe".</p>`);
  return { subject, html, text: `Thank you for joining ${SHOP.name}. ${coupon ? `Use ${coupon.code} for ${offer} on your first order. ` : ""}${SHOP.websiteUrl}` };
}

export function contactMessageEmail({ name, contact, message }) {
  const subject = `Website message from ${name}`;
  const html = layout(subject, `<h1 style="margin:0 0 12px;font-family:Georgia,serif;font-weight:400;font-size:22px">New message from the website</h1>
<p style="margin:0 0 4px"><b>${esc(name)}</b>${contact ? ` · ${esc(contact)}` : ""}</p>
<p style="margin:12px 0 0;padding:14px 16px;background:${C.cream};border-radius:10px;line-height:1.6;white-space:pre-wrap">${esc(message)}</p>`);
  return { subject, html, text: `${name} (${contact || "no contact given"}): ${message}` };
}

export function passwordResetEmail(link) {
  const subject = `Choose a new password – ${SHOP.name} admin`;
  const html = layout(subject, `<h1 style="margin:0 0 10px;font-family:Georgia,serif;font-weight:400;font-size:24px">Choose a new password</h1>
<p style="margin:0 0 22px;color:${C.soft};line-height:1.6">Someone asked to reset the password of your store admin account. The link works for one hour.</p>
<p style="margin:0 0 22px">${button(link, "Choose a new password")}</p>
<p style="margin:0;color:${C.soft};font-size:13px;line-height:1.6">If you did not ask for this, ignore this email. Your password stays the same.</p>`);
  return { subject, html, text: `Choose a new password for your ${SHOP.name} admin account: ${link}` };
}

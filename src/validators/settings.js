// Checks for the Website content, Settings and Staff screens.
import { httpError } from "../utils/httpError.js";

const fail = (message) => {
  throw httpError(400, message);
};

const object = (value, label) => (value && typeof value === "object" && !Array.isArray(value) ? value : fail(`${label} is missing`));
const flag = (value, label) => (typeof value === "boolean" ? value : fail(`${label} must be on or off`));

// One line of text.
function line(value, label, max, { required = true } = {}) {
  if (typeof value !== "string") fail(`${label} must be text`);
  const clean = value.trim().replace(/\s+/g, " ");
  if (required && !clean) fail(`Fill in ${label.toLowerCase()}`);
  if (clean.length > max) fail(`${label} is too long (at most ${max} characters)`);
  return clean;
}

// Several lines: line breaks are kept.
function lines(value, label, max) {
  if (typeof value !== "string") fail(`${label} must be text`);
  const clean = value.replace(/\r/g, "").trim();
  if (!clean) fail(`Fill in ${label.toLowerCase()}`);
  if (clean.length > max) fail(`${label} is too long (at most ${max} characters)`);
  return clean;
}

export function emailAddress(value, label = "Email") {
  const clean = line(value, label, 254).toLowerCase();
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/.test(clean)) fail(`${label} is not a valid email address`);
  return clean;
}

// Banners may only open pages of this website.
const LINK = /^(\/shop\?c=[a-z0-9-]{1,60}|\/offers|\/about#about|#combos)$/;

export function parseContent(body) {
  const data = object(body, "Content");
  if (!Array.isArray(data.slides) || data.slides.length !== 3) fail("There are three home banners");
  const slides = data.slides.map((s, i) => {
    const name = `Banner ${i + 1}`;
    object(s, name);
    if (!LINK.test(s.link)) fail(`${name}: choose where the button goes`);
    return {
      on: flag(s.on, `${name} shown`),
      eyebrow: line(s.eyebrow, `${name} small heading`, 80, { required: false }),
      h: line(s.h, `${name} headline`, 120),
      p: line(s.p, `${name} description`, 260),
      btn: line(s.btn, `${name} button text`, 30),
      link: s.link,
    };
  });
  if (!slides.some((s) => s.on)) fail("Keep at least one home banner shown");

  const about = object(data.about, "About");
  if (!Array.isArray(data.faq) || data.faq.length > 20) fail("Keep the questions to 20 or fewer");
  const pages = object(data.pages, "Policies");
  const contact = object(data.contact, "Contact");
  const whatsapp = String(contact.whatsapp ?? "").replace(/[\s+-]/g, "");
  if (!/^\d{10,15}$/.test(whatsapp)) fail("WhatsApp needs the country code and number, digits only");
  const phone = line(contact.phone, "Phone", 20);
  if (!/^\+?[\d\s-]{10,20}$/.test(phone)) fail("Enter a valid phone number");

  const promoOn = flag(data.promoOn, "Show the top strip");
  return {
    promoOn,
    promo: line(data.promo, "Announcement", 120, { required: promoOn }),
    slides,
    about: { sub: line(about.sub, "Tagline", 100), p1: lines(about.p1, "Opening paragraph", 800), p2: lines(about.p2, "Second paragraph", 800) },
    faq: data.faq.map((f, i) => ({ q: line(f?.q, `Question ${i + 1}`, 160), a: line(f?.a, `Answer ${i + 1}`, 600) })),
    pages: {
      terms: lines(pages.terms, "Terms & conditions", 8000),
      privacy: lines(pages.privacy, "Privacy policy", 8000),
      returns: lines(pages.returns, "Returns & refunds", 8000),
    },
    contact: { phone, whatsapp, email: emailAddress(contact.email), address: lines(contact.address, "Address", 250) },
  };
}

export function parseSettings(body) {
  const data = object(body, "Settings");
  const gstin = line(data.gstin, "GST number", 15, { required: false }).toUpperCase();
  if (gstin && !/^\d{2}[A-Z0-9]{13}$/.test(gstin)) fail("A GST number is 15 characters and starts with the state code");
  const fssai = line(data.fssai, "FSSAI licence", 14, { required: false });
  if (fssai && !/^\d{14}$/.test(fssai)) fail("An FSSAI licence number is 14 digits");
  return {
    storeName: line(data.storeName, "Store name", 60).replace(/["<>]/g, ""),
    gstin,
    fssai,
    alertEmail: emailAddress(data.alertEmail, "Order alert email"),
    cod: flag(data.cod, "Cash on delivery"),
  };
}

export function parseStaff(body) {
  const password = body?.password ?? "";
  if (typeof password !== "string" || (password && (password.length < 8 || password.length > 100))) fail("The password needs at least 8 characters");
  return { name: line(body?.name, "Name", 80), email: emailAddress(body?.email), password };
}

// Checks for everything a shopper sends. Each returns only known, cleaned fields.
import { RULES } from "../config/shop.js";
import { httpError } from "../utils/httpError.js";

const fail = (message) => {
  throw httpError(400, message);
};

function text(value, label, { min = 0, max = 120 } = {}) {
  if (value === undefined || value === null) value = "";
  if (typeof value !== "string") fail(`${label} must be text`);
  const clean = value.trim().replace(/\s+/g, " ");
  if (min && !clean) fail(`Enter your ${label.toLowerCase()}`);
  if (clean.length < min) fail(`${label} is too short`);
  if (clean.length > max) fail(`${label} is too long (at most ${max} characters)`);
  return clean;
}

export function email(value) {
  const clean = text(value, "Email", { max: 254 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(clean)) fail("Enter a valid email address");
  return clean;
}

export function code(value) {
  const clean = String(value ?? "").trim();
  if (!/^\d{6}$/.test(clean)) fail("Enter the 6-digit code from the email");
  return clean;
}

export function phone(value, { required = true } = {}) {
  const digits = String(value ?? "").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  if (!digits && !required) return "";
  if (!/^[6-9]\d{9}$/.test(digits)) fail("Enter a valid 10-digit mobile number");
  return digits;
}

export function profile(body) {
  return { name: text(body?.name, "Name", { min: 1, max: 80 }), phone: phone(body?.phone, { required: false }) };
}

export function address(body) {
  const pin = String(body?.pin ?? "").trim();
  if (!/^[1-9]\d{5}$/.test(pin)) fail("Enter a valid 6-digit pincode");
  return {
    name: text(body?.name, "Name", { min: 1, max: 80 }),
    line: text(body?.line, "Address", { min: 5, max: 200 }),
    city: text(body?.city, "City", { min: 2, max: 60 }),
    state: text(body?.state, "State", { min: 2, max: 60 }),
    pin,
  };
}

const ID = /^[A-Za-z0-9_-]{1,40}$/;

export function productIdParam(value) {
  if (!ID.test(String(value ?? ""))) fail("Unknown product");
  return value;
}

export function wishlist(body) {
  const ids = body?.ids;
  if (!Array.isArray(ids) || ids.length > 200 || !ids.every((id) => typeof id === "string" && ID.test(id))) fail("Invalid wishlist");
  return [...new Set(ids)];
}

// Cart lines: [{ id, w, q }]. The same pack twice is added together.
export function cartItems(value) {
  if (!Array.isArray(value) || !value.length) fail("Your cart is empty");
  if (value.length > RULES.maxLines) fail(`At most ${RULES.maxLines} different items in one order`);
  const merged = new Map();
  for (const item of value) {
    const id = String(item?.id ?? "");
    const w = text(item?.w, "Pack size", { min: 1, max: 40 });
    const q = item?.q;
    if (!ID.test(id)) fail("Unknown product in your cart");
    if (!Number.isInteger(q) || q < 1) fail("Quantities must be whole numbers");
    const key = `${id}\u0000${w}`;
    const total = (merged.get(key)?.q ?? 0) + q;
    if (total > RULES.maxQtyPerLine) fail(`At most ${RULES.maxQtyPerLine} of one item per order`);
    merged.set(key, { id, w, q: total });
  }
  return [...merged.values()];
}

export function couponCode(value) {
  if (value === undefined || value === null || value === "") return "";
  const clean = String(value).trim().toUpperCase();
  if (!/^[A-Z0-9]{3,20}$/.test(clean)) fail("Invalid or expired coupon");
  return clean;
}

export function checkout(body) {
  if (!["COD", "Online"].includes(body?.pay)) fail("Choose how you want to pay");
  if (body.express !== undefined && typeof body.express !== "boolean") fail("Choose a delivery option");
  return {
    items: cartItems(body.items),
    coupon: couponCode(body.coupon),
    express: body.express === true,
    pay: body.pay,
    address: address(body.address),
    phone: phone(body.phone),
  };
}

export function review(body) {
  const rating = body?.rating;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) fail("Choose a rating from 1 to 5 stars");
  return {
    productId: productIdParam(body.productId),
    rating,
    text: text(body.text, "Review", { min: 3, max: 1000 }),
  };
}

// What Razorpay's checkout hands back after a payment.
export function razorpayResult(body) {
  const pick = (key) => {
    const value = body?.[key];
    if (typeof value !== "string" || !/^[A-Za-z0-9_]{6,80}$/.test(value)) fail("The payment could not be confirmed");
    return value;
  };
  return { orderId: pick("razorpay_order_id"), paymentId: pick("razorpay_payment_id"), signature: pick("razorpay_signature") };
}

export function contactMessage(body) {
  return {
    name: text(body?.name, "Name", { min: 1, max: 80 }),
    contact: text(body?.contact, "Phone or email", { max: 120 }),
    message: text(body?.message, "Message", { min: 1, max: 2000 }),
  };
}

export function orderStatus(value) {
  if (!["Packed", "Delivered", "Cancelled", "Refunded"].includes(value)) fail("Choose Packed, Delivered, Cancelled or Refunded");
  return value;
}

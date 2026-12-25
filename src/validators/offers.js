// Checks for what the admin types when adding coupons and combos.
import { httpError } from "../utils/httpError.js";

const fail = (message) => {
  throw httpError(400, message);
};

function words(value, label, max) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") fail(`${label} must be text`);
  const clean = value.trim().replace(/\s+/g, " ");
  if (clean.length > max) fail(`${label} is too long (at most ${max} characters)`);
  return clean;
}

const money = (value, label, { min = 0, max = 1_000_000 } = {}) => {
  if (!Number.isInteger(value) || value < min || value > max) fail(`${label} must be a whole number of rupees`);
  return value;
};

export function couponCode(value) {
  const code = String(value ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9]{3,20}$/.test(code)) fail("The code needs 3 to 20 letters or numbers, with no spaces");
  return code;
}

// `code` comes from the URL when editing, and from the body when adding.
export function parseCoupon(body) {
  const type = body?.type;
  if (!["percent", "flat", "ship"].includes(type)) fail("Choose percent off, flat amount off, or free delivery");
  let value = 0;
  let max = null;
  if (type === "percent") {
    if (!Number.isInteger(body.value) || body.value < 1 || body.value > 90) fail("Percent off must be a whole number from 1 to 90");
    value = body.value;
    if (body.max !== null && body.max !== undefined && body.max !== "") max = money(body.max, "The most it can take off", { min: 1 });
  } else if (type === "flat") {
    value = money(body.value, "Amount off", { min: 1 });
  }
  const desc = words(body.desc, "Description", 120);
  if (!desc) fail("Write a short description shoppers will see");
  for (const key of ["active", "firstOrderOnly"]) if (body[key] !== undefined && typeof body[key] !== "boolean") fail(`${key} must be true or false`);
  return {
    type,
    value,
    min: money(body.min ?? 0, "Minimum order"),
    max,
    desc,
    active: body.active !== false,
    firstOrderOnly: body.firstOrderOnly === true,
  };
}

export function parseCombo(body) {
  const name = words(body?.name, "Name", 60);
  if (!name) fail("Enter a name for the combo");
  const items = body?.items;
  if (!Array.isArray(items) || items.length < 2 || items.length > 10) fail("Choose 2 to 10 products");
  const ids = items.map((id) => {
    if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(id)) fail("Choose products from the list");
    return id;
  });
  if (new Set(ids).size !== ids.length) fail("A product can only be in a combo once");
  if (body.active !== undefined && typeof body.active !== "boolean") fail("active must be true or false");
  return { name, desc: words(body.desc, "Description", 160), price: money(body.price, "Combo price", { min: 1 }), items: ids, active: body.active !== false };
}

export function flag(value, name) {
  if (typeof value !== "boolean") fail(`${name} must be true or false`);
  return value;
}

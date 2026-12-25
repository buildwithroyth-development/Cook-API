// Store settings and website text, edited in the admin and read by the storefront and the emails.
// Both are single documents; anything never saved falls back to the defaults.
import { db } from "../config/firebase.js";
import { DEFAULT_CONTENT } from "../config/content.js";
import { discardImage } from "./image.service.js";
import { SHOP } from "../config/shop.js";

const settings = db.collection("settings");

export const defaultSettings = () => ({
  storeName: SHOP.name,
  gstin: "29BQRPS5424E1ZC",
  fssai: "11226333000163",
  alertEmail: SHOP.defaultAlertEmail, // receives new-order alerts and contact-form messages
  cod: true,
});

export async function getSettings() {
  const doc = await settings.doc("shop").get();
  return { ...defaultSettings(), ...doc.data() };
}

export async function saveSettings(data) {
  await settings.doc("shop").set({ ...data, updatedAt: new Date().toISOString() });
  return data;
}

export async function getContent() {
  const saved = (await settings.doc("content").get()).data() ?? {};
  return Object.fromEntries(Object.entries(DEFAULT_CONTENT).map(([key, value]) => [key, saved[key] ?? value]));
}

export async function saveContent(data) {
  await settings.doc("content").set({ ...data, updatedAt: new Date().toISOString() });
  return data;
}

export async function resetContent() {
  await settings.doc("content").delete();
  return getContent();
}

// The photo in the "All" circle on the Shop all page. It is not a category, so it is kept here.
export async function getAllPhoto() {
  return { image: (await settings.doc("allProducts").get()).data()?.image ?? "" };
}

export async function saveAllPhoto(image) {
  const before = (await getAllPhoto()).image;
  await settings.doc("allProducts").set({ image, updatedAt: new Date().toISOString() });
  if (before && before !== image) await discardImage(before);
  return { image };
}

// Brings the shop details the emails print up to date. Never throws: an email with the
// previous details is better than no email.
export async function loadShop() {
  try {
    const [saved, { contact }] = await Promise.all([getSettings(), getContent()]);
    Object.assign(SHOP, {
      name: saved.storeName,
      alertEmail: saved.alertEmail,
      email: contact.email,
      phone: contact.phone,
      address: contact.address.replace(/\s*\n\s*/g, " "),
    });
  } catch (err) {
    console.error("Could not read the store settings:", err.message);
  }
  return SHOP;
}

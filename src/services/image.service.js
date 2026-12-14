import { db } from "../config/firebase.js";
import { httpError } from "../utils/httpError.js";

// Photos live in Firestore for now, because Firebase Storage needs the paid plan.
// A document holds at most 1 MiB, so the panel shrinks photos before uploading.
const images = db.collection("images");
const PREFIX = "/api/images/";

const SIGNATURES = {
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png": (b) => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
  "image/webp": (b) => b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP",
};

export const IMAGE_TYPES = Object.keys(SIGNATURES);

export async function saveImage(type, data) {
  if (!Buffer.isBuffer(data) || !data.length || !SIGNATURES[type]?.(data)) {
    throw httpError(400, "Choose a JPG, PNG or WebP photo");
  }
  const ref = await images.add({ type, data, createdAt: new Date().toISOString() });
  return { url: PREFIX + ref.id };
}

export async function getImage(id) {
  const doc = await images.doc(id).get();
  if (!doc.exists) throw httpError(404, "Photo not found");
  return doc.data();
}

// Removes an uploaded photo that no product or category uses any more. Outside links are left alone.
export async function discardImage(url) {
  if (!url?.startsWith(PREFIX)) return;
  const uses = await Promise.all(
    ["products", "categories"].map((name) => db.collection(name).where("image", "==", url).limit(1).get()),
  );
  if (uses.every((snapshot) => snapshot.empty)) await images.doc(url.slice(PREFIX.length)).delete();
}

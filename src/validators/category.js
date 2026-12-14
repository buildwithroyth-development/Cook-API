import { httpError } from "../utils/httpError.js";
import { slugify } from "../utils/slugify.js";
import { image } from "./product.js";

export const MAX_MOVE = 400;

export function parseCategory(body) {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 60 || !slugify(name)) {
    throw httpError(400, "Enter a category name (at most 60 characters)");
  }
  return { name, image: image(body.image) };
}

export function parseProductIds(body) {
  const ids = body?.productIds;
  const valid = (id) => typeof id === "string" && /^[A-Za-z0-9_-]+$/.test(id);
  if (!Array.isArray(ids) || !ids.length || !ids.every(valid)) throw httpError(400, "Choose at least one product");
  if (ids.length > MAX_MOVE) throw httpError(400, `Move at most ${MAX_MOVE} products at a time`);
  return [...new Set(ids)];
}

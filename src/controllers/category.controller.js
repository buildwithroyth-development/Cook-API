import * as service from "../services/category.service.js";
import { httpError } from "../utils/httpError.js";

export async function list(_req, res) {
  res.json(await service.listCategories());
}

export async function create(req, res) {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name || name.length > 60) throw httpError(400, "Enter a category name (at most 60 characters)");
  res.status(201).json(await service.createCategory(name));
}

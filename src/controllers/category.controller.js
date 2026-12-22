import * as service from "../services/category.service.js";
import { parseCategory, parseProductIds } from "../validators/category.js";
import { getAllPhoto, saveAllPhoto } from "../services/settings.service.js";
import { image, visibility } from "../validators/product.js";

export async function list(_req, res) {
  res.json(await service.listCategories());
}

export async function allPhoto(_req, res) {
  res.json(await getAllPhoto());
}

export async function setAllPhoto(req, res) {
  res.json(await saveAllPhoto(image(req.body?.image)));
}

export async function create(req, res) {
  res.status(201).json(await service.createCategory(parseCategory(req.body)));
}

export async function update(req, res) {
  res.json(await service.updateCategory(req.params.id, parseCategory(req.body)));
}

export async function setVisibility(req, res) {
  res.json(await service.setVisibility(req.params.id, visibility(req.body?.visible)));
}

export async function moveProducts(req, res) {
  await service.moveProducts(req.params.id, parseProductIds(req.body));
  res.status(204).end();
}

export async function remove(req, res) {
  await service.deleteCategory(req.params.id);
  res.status(204).end();
}

import { importProducts } from "../services/import.service.js";
import * as service from "../services/product.service.js";
import { httpError } from "../utils/httpError.js";
import { parseProduct, parseStockChanges, visibility } from "../validators/product.js";

export async function list(_req, res) {
  res.json(await service.listProducts());
}

export async function get(req, res) {
  res.json(await service.getProduct(req.params.id));
}

export async function create(req, res) {
  res.status(201).json(await service.createProduct(parseProduct(req.body)));
}

export async function update(req, res) {
  res.json(await service.updateProduct(req.params.id, parseProduct(req.body)));
}

export async function updateStock(req, res) {
  await service.updateStock(parseStockChanges(req.body));
  res.status(204).end();
}

export async function setVisibility(req, res) {
  res.json(await service.setVisibility(req.params.id, visibility(req.body?.visible)));
}

export async function remove(req, res) {
  await service.deleteProduct(req.params.id);
  res.status(204).end();
}

export async function importCsv(req, res) {
  if (typeof req.body !== "string") throw httpError(400, "Choose a CSV file");
  res.json(await importProducts(req.body, { dryRun: req.query.dryRun === "true" }));
}

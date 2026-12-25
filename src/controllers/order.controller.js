import * as service from "../services/order.service.js";
import { parseOrderChange } from "../validators/order.js";
import { httpError } from "../utils/httpError.js";

export async function list(_req, res) {
  res.json(await service.listOrders());
}

export async function update(req, res) {
  res.json(await service.updateOrder(req.params.id, parseOrderChange(req.body)));
}

export async function newSince(req, res) {
  const after = String(req.query.after ?? "");
  if (after && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(after)) throw httpError(400, "after must be a date and time");
  res.json(await service.newOrdersSince(after));
}

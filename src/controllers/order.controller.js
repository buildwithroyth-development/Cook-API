import * as service from "../services/order.service.js";
import { httpError } from "../utils/httpError.js";
import { orderStatus } from "../validators/shop.js";

export async function list(_req, res) {
  res.json(await service.listOrders());
}

export async function newSince(req, res) {
  const after = String(req.query.after ?? "");
  if (after && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(after)) throw httpError(400, "after must be a date and time");
  res.json(await service.newOrdersSince(after));
}

export async function setStatus(req, res) {
  res.json((await service.changeStatus(String(req.params.id), orderStatus(req.body?.status))).order);
}

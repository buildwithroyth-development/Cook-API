import * as service from "../services/order.service.js";
import { parseOrderChange } from "../validators/order.js";

export async function list(_req, res) {
  res.json(await service.listOrders());
}

export async function update(req, res) {
  res.json(await service.updateOrder(req.params.id, parseOrderChange(req.body)));
}

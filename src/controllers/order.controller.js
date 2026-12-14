import * as service from "../services/order.service.js";

export async function list(_req, res) {
  res.json(await service.listOrders());
}

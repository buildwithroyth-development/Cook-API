import * as service from "../services/user.service.js";
import { parseNewUser } from "../validators/user.js";

export async function list(_req, res) {
  res.json(await service.listAdmins());
}

export async function create(req, res) {
  res.status(201).json(await service.createAdmin(parseNewUser(req.body)));
}

export async function remove(req, res) {
  await service.deleteAdmin(req.params.uid, req.user?.uid);
  res.status(204).end();
}

export async function register(req, res) {
  await service.register(parseNewUser(req.body));
  res.status(201).json({ ok: true });
}

export async function approve(req, res) {
  res.json(await service.approve(req.params.uid));
}

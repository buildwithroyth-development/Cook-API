import { razorpayConfigured } from "../services/razorpay.js";
import * as service from "../services/settings.service.js";
import * as staff from "../services/staff.service.js";
import { httpError } from "../utils/httpError.js";
import { parseContent, parseSettings, parseStaff } from "../validators/settings.js";

const withPayment = (data) => ({ ...data, razorpay: razorpayConfigured() });

export const getSettings = async (_req, res) => res.json(withPayment(await service.getSettings()));
export const saveSettings = async (req, res) => {
  const data = parseSettings(req.body);
  // Without online payment, turning cash off would leave shoppers no way to pay.
  if (!data.cod && !razorpayConfigured()) throw httpError(400, "Cash on delivery has to stay on until online payment (Razorpay) is set up");
  res.json(withPayment(await service.saveSettings(data)));
};

export const getContent = async (_req, res) => res.json(await service.getContent());
export const saveContent = async (req, res) => res.json(await service.saveContent(parseContent(req.body)));
export const resetContent = async (_req, res) => res.json(await service.resetContent());

export const listStaff = async (req, res) => res.json((await staff.listStaff()).map((s) => ({ ...s, you: s.uid === req.user?.uid })));
export const addStaff = async (req, res) => res.status(201).json(await staff.addStaff(parseStaff(req.body)));
export const removeStaff = async (req, res) => {
  await staff.removeStaff(String(req.params.uid), req.user?.uid);
  res.status(204).end();
};

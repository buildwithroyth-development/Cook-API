import { razorpayConfigured } from "../services/razorpay.js";
import * as service from "../services/settings.service.js";
import { httpError } from "../utils/httpError.js";
import { parseContent, parseSettings } from "../validators/settings.js";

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

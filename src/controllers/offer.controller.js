import * as service from "../services/offer.service.js";
import { couponCode, flag, parseCombo, parseCoupon } from "../validators/offers.js";

export const listCoupons = async (_req, res) => res.json(await service.listCoupons());
export const createCoupon = async (req, res) => res.status(201).json(await service.createCoupon(couponCode(req.body?.code), parseCoupon(req.body)));
export const updateCoupon = async (req, res) => res.json(await service.updateCoupon(couponCode(req.params.code), parseCoupon(req.body)));
export const setCouponActive = async (req, res) => res.json(await service.setCouponActive(couponCode(req.params.code), flag(req.body?.active, "active")));
export const deleteCoupon = async (req, res) => {
  await service.deleteCoupon(couponCode(req.params.code));
  res.status(204).end();
};

export const listCombos = async (_req, res) => res.json(await service.listCombos());
export const createCombo = async (req, res) => res.status(201).json(await service.createCombo(parseCombo(req.body)));
export const updateCombo = async (req, res) => res.json(await service.updateCombo(String(req.params.id), parseCombo(req.body)));
export const deleteCombo = async (req, res) => {
  await service.deleteCombo(String(req.params.id));
  res.status(204).end();
};

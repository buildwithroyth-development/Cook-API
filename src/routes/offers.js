import { Router } from "express";
import * as offers from "../controllers/offer.controller.js";

export const couponRoutes = Router();
couponRoutes.get("/", offers.listCoupons);
couponRoutes.post("/", offers.createCoupon);
couponRoutes.put("/:code", offers.updateCoupon);
couponRoutes.patch("/:code/active", offers.setCouponActive);
couponRoutes.delete("/:code", offers.deleteCoupon);

export const comboRoutes = Router();
comboRoutes.get("/", offers.listCombos);
comboRoutes.post("/", offers.createCombo);
comboRoutes.put("/:id", offers.updateCombo);
comboRoutes.delete("/:id", offers.deleteCombo);

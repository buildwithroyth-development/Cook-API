// The storefront's API: /api/shop/... (public) and /api/me/... (signed-in shopper).
import { Router } from "express";
import * as shop from "../controllers/shop.controller.js";
import { limit } from "../middlewares/limit.js";
import { requireCustomer } from "../middlewares/customer.js";
import { marksChange } from "../middlewares/revision.js";

export const shopRoutes = Router();
shopRoutes.get("/version", shop.version);
shopRoutes.get("/catalog", shop.catalog);
shopRoutes.get("/products/:id/reviews", shop.reviews);
// Each code is an email, and the mail account has a daily limit.
shopRoutes.post("/auth/code", limit(10, 60 * 60 * 1000), shop.requestCode);
shopRoutes.post("/auth/verify", shop.verifyCode);
shopRoutes.post("/subscribe", shop.subscribe);
shopRoutes.post("/contact", shop.contact);
shopRoutes.post("/orders", requireCustomer, marksChange, shop.placeOrder);
shopRoutes.post("/checkouts/:id/pay", requireCustomer, marksChange, shop.pay);
shopRoutes.post("/checkouts/:id/cod", requireCustomer, marksChange, shop.payOnDelivery);

export const meRoutes = Router();
meRoutes.use(requireCustomer);
meRoutes.get("/", shop.me);
meRoutes.put("/", shop.updateMe);
meRoutes.post("/addresses", shop.addAddress);
meRoutes.delete("/addresses/:id", shop.removeAddress);
meRoutes.put("/wishlist", shop.setWishlist);
meRoutes.get("/orders", shop.myOrders);
meRoutes.get("/orders/:id", shop.myOrder);
meRoutes.post("/reviews", marksChange, shop.writeReview);

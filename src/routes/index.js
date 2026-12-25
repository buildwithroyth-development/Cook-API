import { Router } from "express";
import { requireAdmin } from "../middlewares/auth.js";
import { marksChange } from "../middlewares/revision.js";
import { customerRoutes, messageRoutes, reviewRoutes, subscriberRoutes } from "./admin.js";
import authRoutes from "./auth.js";
import categories from "./categories.js";
import images from "./images.js";
import { comboRoutes, couponRoutes } from "./offers.js";
import orders from "./orders.js";
import products from "./products.js";
import users from "./users.js";
import { contentRoutes, settingsRoutes } from "./settings.js";
import { meRoutes, shopRoutes } from "./shop.js";

const router = Router();

router.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

router.use("/auth", authRoutes);
router.use("/images", images);
router.use("/categories", requireAdmin, marksChange, categories);
router.use("/products", requireAdmin, marksChange, products);
router.use("/orders", requireAdmin, marksChange, orders);
router.use("/coupons", requireAdmin, marksChange, couponRoutes);
router.use("/combos", requireAdmin, marksChange, comboRoutes);
router.use("/customers", requireAdmin, customerRoutes);
router.use("/reviews", requireAdmin, marksChange, reviewRoutes);
router.use("/messages", requireAdmin, messageRoutes);
router.use("/subscribers", requireAdmin, subscriberRoutes);
router.use("/settings", requireAdmin, marksChange, settingsRoutes);
router.use("/content", requireAdmin, marksChange, contentRoutes);
router.use("/users", requireAdmin, users);

// Storefront
router.use("/shop", shopRoutes);
router.use("/me", meRoutes);

export default router;

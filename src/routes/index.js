import { Router } from "express";
import { requireAdmin } from "../middlewares/auth.js";
import auth from "./auth.js";
import categories from "./categories.js";
import images from "./images.js";
import orders from "./orders.js";
import products from "./products.js";
import users from "./users.js";

const router = Router();

router.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

router.use("/auth", auth);
router.use("/images", images);
router.use("/categories", requireAdmin, categories);
router.use("/products", requireAdmin, products);
router.use("/orders", requireAdmin, orders);
router.use("/users", requireAdmin, users);

export default router;

import { Router } from "express";
import { requireAdmin } from "../middlewares/auth.js";
import categories from "./categories.js";
import images from "./images.js";
import products from "./products.js";

const router = Router();

router.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

router.use("/images", images);
router.use("/categories", requireAdmin, categories);
router.use("/products", requireAdmin, products);

export default router;

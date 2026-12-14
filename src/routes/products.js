import express, { Router } from "express";
import * as products from "../controllers/product.controller.js";

const router = Router();

router.get("/", products.list);
router.post("/", products.create);
router.post("/import", express.text({ type: "text/csv", limit: "500kb" }), products.importCsv);
router.patch("/stock", products.updateStock);
router.get("/:id", products.get);
router.put("/:id", products.update);
router.patch("/:id/visibility", products.setVisibility);
router.delete("/:id", products.remove);

export default router;

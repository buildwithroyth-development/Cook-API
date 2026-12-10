import express, { Router } from "express";
import * as images from "../controllers/image.controller.js";
import { requireAdmin } from "../middlewares/auth.js";
import { IMAGE_TYPES } from "../services/image.service.js";

const router = Router();

// Viewing is public: shoppers see these photos, and <img> tags cannot send a token.
router.get("/:id", images.show);
router.post("/", requireAdmin, express.raw({ type: IMAGE_TYPES, limit: "700kb" }), images.upload);

export default router;

import { Router } from "express";
import * as categories from "../controllers/category.controller.js";

const router = Router();

router.get("/", categories.list);
router.post("/", categories.create);

export default router;

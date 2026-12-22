import { Router } from "express";
import * as categories from "../controllers/category.controller.js";

const router = Router();

router.get("/", categories.list);
router.post("/", categories.create);
router.get("/all-photo", categories.allPhoto);
router.put("/all-photo", categories.setAllPhoto);
router.put("/:id", categories.update);
router.patch("/:id/visibility", categories.setVisibility);
router.put("/:id/products", categories.moveProducts);
router.delete("/:id", categories.remove);

export default router;

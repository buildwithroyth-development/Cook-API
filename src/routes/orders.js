import { Router } from "express";
import * as orders from "../controllers/order.controller.js";

const router = Router();

router.get("/", orders.list);
router.get("/new", orders.newSince);
router.patch("/:id", orders.update);

export default router;

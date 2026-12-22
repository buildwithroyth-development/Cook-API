import { Router } from "express";
import * as users from "../controllers/user.controller.js";

const router = Router();

router.get("/", users.list);
router.post("/", users.create);
router.post("/:uid/approve", users.approve);
router.delete("/:uid", users.remove);

export default router;

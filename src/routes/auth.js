import { Router } from "express";
import * as users from "../controllers/user.controller.js";
import { limit } from "../middlewares/limit.js";

const router = Router();

// Public. Creates an account that an admin has to approve.
router.post("/register", limit(5, 60 * 60 * 1000), users.register);

export default router;

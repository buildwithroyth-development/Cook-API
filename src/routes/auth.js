import { Router } from "express";
import * as users from "../controllers/user.controller.js";
import { limit } from "../middlewares/limit.js";
import { sendResetLink } from "../services/password.service.js";
import { email } from "../validators/shop.js";

const router = Router();

// Public. Creates an account that an admin has to approve.
router.post("/register", limit(5, 60 * 60 * 1000), users.register);

// Open to everyone: someone who has forgotten their password cannot be signed in.
router.post("/reset-password", async (req, res) => {
  await sendResetLink(email(req.body?.email));
  res.json({ ok: true });
});

export default router;

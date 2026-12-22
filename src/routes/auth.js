// Open to everyone: someone who has forgotten their password cannot be signed in.
import { Router } from "express";
import { sendResetLink } from "../services/password.service.js";
import { email } from "../validators/shop.js";

const router = Router();

router.post("/reset-password", async (req, res) => {
  await sendResetLink(email(req.body?.email));
  res.json({ ok: true });
});

export default router;

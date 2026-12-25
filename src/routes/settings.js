import { Router } from "express";
import * as c from "../controllers/settings.controller.js";

export const settingsRoutes = Router();
settingsRoutes.get("/", c.getSettings);
settingsRoutes.put("/", c.saveSettings);

export const contentRoutes = Router();
contentRoutes.get("/", c.getContent);
contentRoutes.put("/", c.saveContent);
contentRoutes.delete("/", c.resetContent);

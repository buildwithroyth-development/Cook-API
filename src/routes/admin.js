import { Router } from "express";
import * as admin from "../controllers/admin.controller.js";

export const customerRoutes = Router();
customerRoutes.get("/", admin.customers);

export const reviewRoutes = Router();
reviewRoutes.get("/", admin.allReviews);
reviewRoutes.patch("/:id/hidden", admin.hideReview);
reviewRoutes.delete("/:id", admin.removeReview);

export const messageRoutes = Router();
messageRoutes.get("/", admin.messages);
messageRoutes.patch("/:id/read", admin.readMessage);
messageRoutes.delete("/:id", admin.removeMessage);

export const subscriberRoutes = Router();
subscriberRoutes.get("/", admin.subscribers);
subscriberRoutes.delete("/:id", admin.removeSubscriber);

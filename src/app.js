import express from "express";
import { cors } from "./middlewares/cors.js";
import { marksChange } from "./middlewares/revision.js";
import { errorHandler, notFound } from "./middlewares/errors.js";
import routes from "./routes/index.js";
import { razorpayWebhook } from "./controllers/shop.controller.js";

const app = express();

// Vercel puts the visitor's address in X-Forwarded-For. Without this, limit() would count everyone as one.
if (process.env.VERCEL) app.set("trust proxy", 1);

app.use(cors);
// Before express.json(): Razorpay signs the raw body.
app.post("/api/shop/razorpay/webhook", marksChange, express.raw({ type: "application/json", limit: "200kb" }), razorpayWebhook);
app.use(express.json({ limit: "100kb" }));
app.use("/api", routes);
app.use(notFound);
app.use(errorHandler);

export default app;

import express from "express";
import { errorHandler, notFound } from "./middlewares/errors.js";
import routes from "./routes/index.js";

const app = express();

app.use(express.json());
app.use("/api", routes);
app.use(notFound);
app.use(errorHandler);

export default app;

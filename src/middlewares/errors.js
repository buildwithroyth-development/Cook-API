export function notFound(_req, res) {
  res.status(404).json({ error: "Not found" });
}

export function errorHandler(err, _req, res, _next) {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  const message =
    err.type === "entity.too.large"
      ? "That file is too large"
      : err.expose && err.type === undefined
        ? err.message
        : status < 500
          ? "Bad request"
          : "Internal server error";
  res.status(status).json({ error: message });
}

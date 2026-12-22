import { readSession } from "../utils/session.js";
import { httpError } from "../utils/httpError.js";

// A signed-in shopper: sets req.customer = { id, email }.
export function requireCustomer(req, _res, next) {
  const [scheme, token] = (req.headers.authorization ?? "").split(" ");
  const session = scheme === "Bearer" ? readSession(token) : null;
  if (!session) throw httpError(401, "Please sign in again");
  req.customer = { id: session.sub, email: session.email };
  next();
}

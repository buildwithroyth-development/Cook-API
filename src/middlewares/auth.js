import { authDisabled } from "../config/auth.js";
import { auth } from "../config/firebase.js";
import { httpError } from "../utils/httpError.js";

// Needs a Firebase ID token belonging to a user with the custom claim { admin: true }.
export async function requireAdmin(req, _res, next) {
  if (authDisabled) return next();

  const [scheme, token] = (req.headers.authorization ?? "").split(" ");
  if (scheme !== "Bearer" || !token) throw httpError(401, "Sign in to continue");

  // The revocation check is a network round trip to Firebase, so only changes pay for it.
  const isRead = req.method === "GET" || req.method === "HEAD";
  const user = await auth.verifyIdToken(token, !isRead).catch(() => {
    throw httpError(401, "Sign in again");
  });
  if (user.admin !== true) throw httpError(403, "Admins only");

  req.user = user;
  next();
}

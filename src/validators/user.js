import { httpError } from "../utils/httpError.js";

export function parseNewUser(body) {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!name || name.length > 60) throw httpError(400, "Enter a name (at most 60 characters)");
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 120) throw httpError(400, "Enter a valid email");
  if (password.length < 8 || password.length > 100) throw httpError(400, "The password needs at least 8 characters");
  return { name, email, password };
}

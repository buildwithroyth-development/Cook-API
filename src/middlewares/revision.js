import { bumpRevision } from "../services/revision.service.js";

// After a successful change, moves the storefront's revision on before answering. (Before, not
// after: a serverless host may stop the function once the answer has gone.)
export function marksChange(req, res, next) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();
  const end = res.end;
  res.end = function (...args) {
    res.end = end;
    if (res.statusCode >= 400) return end.apply(res, args);
    bumpRevision()
      .catch((err) => console.error("Could not mark the change:", err.message))
      .finally(() => end.apply(res, args));
    return res;
  };
  next();
}

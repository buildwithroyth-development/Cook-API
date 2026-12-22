import { httpError } from "../utils/httpError.js";

// At most `max` requests per address in `windowMs`. Kept in memory, so it is per server instance:
// it slows down spam but is not a hard guarantee.
export function limit(max, windowMs) {
  const hits = new Map();
  return (req, _res, next) => {
    const now = Date.now();
    for (const [ip, list] of hits) {
      const recent = list.filter((t) => now - t < windowMs);
      recent.length ? hits.set(ip, recent) : hits.delete(ip);
    }
    const mine = hits.get(req.ip) ?? [];
    if (mine.length >= max) throw httpError(429, "Too many tries. Wait a while and try again");
    hits.set(req.ip, [...mine, now]);
    next();
  };
}

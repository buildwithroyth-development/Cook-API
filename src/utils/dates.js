// The shop works in Indian time, so order dates follow Asia/Kolkata, not the server's clock.
const TZ = "Asia/Kolkata";

export function indiaDate(at = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

// "9:05 am", the format the admin panel shows next to the date.
export function indiaTime(at = new Date()) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true })
    .format(at)
    .replace(/\s?([AP]M)$/i, (_, m) => " " + m.toLowerCase());
}

export function longDate(isoDate) {
  return new Date(`${isoDate}T00:00:00+05:30`).toLocaleDateString("en-IN", { timeZone: TZ, day: "numeric", month: "long", year: "numeric" });
}

export function addDays(isoDate, days) {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10);
}

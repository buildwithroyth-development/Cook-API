import { httpError } from "../utils/httpError.js";

export const STATUSES = ["New", "Packed", "Delivered", "Cancelled", "Refunded"];

const fail = (message) => {
  throw httpError(400, message);
};

// What the panel may change on an order: where it is in the pack-and-deliver steps, and how much has been paid.
export function parseOrderChange(body) {
  if (!body || typeof body !== "object") fail("Send the change as JSON");
  const change = {};
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) fail(`Status must be one of ${STATUSES.join(", ")}`);
    change.status = body.status;
  }
  if (body.paid !== undefined) {
    if (typeof body.paid !== "number" || !Number.isFinite(body.paid) || body.paid < 0) fail("Paid must be a number, 0 or more");
    change.paid = Math.round(body.paid);
  }
  if (!Object.keys(change).length) fail("Nothing to change");
  return change;
}

// Changes that follow from the one asked for, so the admin does not have to do them by hand:
// a cash order that is delivered has had its cash collected, and a refunded order has nothing left paid.
// An amount the admin sets themselves always wins.
export function followOn(order, change) {
  if (change.paid !== undefined) return {};
  const paid = Number(order.paid) || 0;
  const total = Number(order.total) || 0;
  if (change.status === "Delivered" && /cash|cod/i.test(order.pay ?? "") && paid < total) return { paid: total };
  if (change.status === "Refunded" && paid > 0) return { paid: 0 };
  return {};
}

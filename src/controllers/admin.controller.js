// Reviews, customers, messages and subscribers, for the admin panel.
import { listCustomers } from "../services/customerAdmin.service.js";
import * as inbox from "../services/inbox.service.js";
import * as reviews from "../services/review.service.js";
import { httpError } from "../utils/httpError.js";
import { flag } from "../validators/offers.js";

const id = (req) => {
  const value = String(req.params.id ?? "");
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(value)) throw httpError(404, "Not found");
  return value;
};
const gone = (res) => res.status(204).end();

export const customers = async (_req, res) => res.json(await listCustomers());

export const allReviews = async (_req, res) => res.json(await reviews.listAllReviews());
export const hideReview = async (req, res) => {
  await reviews.setReviewHidden(id(req), flag(req.body?.hidden, "hidden"));
  gone(res);
};
export const removeReview = async (req, res) => {
  await reviews.deleteReview(id(req));
  gone(res);
};

export const messages = async (_req, res) => res.json(await inbox.listMessages());
export const readMessage = async (req, res) => res.json(await inbox.setMessageRead(id(req), flag(req.body?.read, "read")));
export const removeMessage = async (req, res) => {
  await inbox.deleteMessage(id(req));
  gone(res);
};
export const subscribers = async (_req, res) => res.json(await inbox.listSubscribers());
export const removeSubscriber = async (req, res) => {
  await inbox.deleteSubscriber(id(req));
  gone(res);
};

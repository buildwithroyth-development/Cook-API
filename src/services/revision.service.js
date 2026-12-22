// One number that moves whenever something shoppers can see changes. The storefront asks for it
// every few seconds and reloads only when it is different, so asking has to be cheap.
import { db } from "../config/firebase.js";
import { indiaDate } from "../utils/dates.js";

const doc = db.collection("meta").doc("site");
const KEEP = 2000; // however many shoppers ask, the database is read at most once in this time
let cache = { rev: 0, at: 0 };

export async function bumpRevision() {
  const rev = Date.now();
  await doc.set({ rev });
  cache = { rev, at: rev };
}

export async function revision() {
  if (Date.now() - cache.at >= KEEP) cache = { rev: (await doc.get()).data()?.rev ?? 0, at: Date.now() };
  // the date is part of it because offers start and end by date
  return `${cache.rev}-${indiaDate()}`;
}

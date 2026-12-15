import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

// On a host such as Vercel there is no key file, so the key can be given as text
// in FIREBASE_SERVICE_ACCOUNT. On your own computer the key file is used.
const key = process.env.FIREBASE_SERVICE_ACCOUNT;

const app =
  getApps()[0] ??
  initializeApp({
    credential: key ? cert(JSON.parse(key)) : applicationDefault(),
    projectId: process.env.FIREBASE_PROJECT_ID,
  });

export const auth = getAuth(app);
export const db = getFirestore(app);

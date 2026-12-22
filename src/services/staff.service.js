// Who can sign in to the admin: Firebase accounts carrying the claim { admin: true }.
import { auth } from "../config/firebase.js";
import { httpError } from "../utils/httpError.js";

const shown = (u) => ({ uid: u.uid, email: u.email ?? "", name: u.displayName ?? "", lastSignIn: u.metadata?.lastSignInTime ?? "" });
const isAdmin = (u) => u.customClaims?.admin === true && !u.disabled;

async function admins() {
  const found = [];
  let pageToken;
  do {
    const page = await auth.listUsers(1000, pageToken);
    found.push(...page.users.filter(isAdmin));
    pageToken = page.pageToken;
  } while (pageToken);
  return found;
}

export async function listStaff() {
  return (await admins()).map(shown).sort((a, b) => a.email.localeCompare(b.email));
}

// An existing account keeps its password; only a new one needs it.
export async function addStaff({ name, email, password }) {
  let user = await auth.getUserByEmail(email).catch((e) => (e.code === "auth/user-not-found" ? null : Promise.reject(e)));
  if (user && isAdmin(user)) throw httpError(409, "That email can already sign in");
  if (!user) {
    if (!password) throw httpError(400, "Give a password of at least 8 characters for this new account");
    user = await auth.createUser({ email, password, displayName: name, emailVerified: true });
  }
  await auth.setCustomUserClaims(user.uid, { ...user.customClaims, admin: true });
  return { ...shown(user), name: user.displayName || name };
}

export async function removeStaff(uid, ownUid) {
  if (uid === ownUid) throw httpError(400, "You cannot remove your own access");
  const list = await admins();
  const user = list.find((u) => u.uid === uid);
  if (!user) throw httpError(404, "That person is not on the staff list");
  if (list.length === 1) throw httpError(400, "Keep at least one admin");
  const { admin: _admin, ...claims } = user.customClaims;
  await auth.setCustomUserClaims(uid, claims);
  await auth.revokeRefreshTokens(uid);
}

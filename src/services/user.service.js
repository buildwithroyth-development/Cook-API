import { auth } from "../config/firebase.js";
import { httpError } from "../utils/httpError.js";

const view = (u) => ({
  uid: u.uid,
  name: u.displayName ?? "",
  email: u.email ?? "",
  disabled: u.disabled,
  pending: u.customClaims?.pending === true,
});

export async function listAdmins() {
  const admins = [];
  let pageToken;
  do {
    const page = await auth.listUsers(1000, pageToken);
    admins.push(...page.users.filter((u) => u.customClaims?.admin === true || u.customClaims?.pending === true));
    pageToken = page.pageToken;
  } while (pageToken);
  return admins.map(view).sort((a, b) => a.email.localeCompare(b.email));
}

// Anyone can ask for an account from the login page. It cannot get in until an admin approves it.
export async function register(input) {
  return createAdmin(input, { pending: true });
}

export async function approve(uid) {
  const user = await auth.getUser(uid).catch((e) => {
    if (e.code === "auth/user-not-found") throw httpError(404, "Not found");
    throw e;
  });
  if (user.customClaims?.pending !== true) throw httpError(404, "Not found");
  const { pending: _pending, ...claims } = user.customClaims;
  await auth.setCustomUserClaims(uid, { ...claims, admin: true });
  return view(await auth.getUser(uid));
}

export async function createAdmin({ name, email, password }, { pending = false } = {}) {
  let user;
  try {
    user = await auth.createUser({ email, password, displayName: name, emailVerified: true });
  } catch (e) {
    if (e.code === "auth/email-already-exists") throw httpError(409, "Someone with this email already has an account");
    if (e.code === "auth/invalid-password" || e.code === "auth/invalid-email") throw httpError(400, "Check the email and password");
    throw e;
  }
  await auth.setCustomUserClaims(user.uid, pending ? { pending: true } : { admin: true });
  return view(await auth.getUser(user.uid));
}

export async function deleteAdmin(uid, actingUid) {
  if (uid === actingUid) throw httpError(400, "You cannot remove your own account");
  const user = await auth.getUser(uid).catch((e) => {
    if (e.code === "auth/user-not-found") throw httpError(404, "Not found");
    throw e;
  });
  if (user.customClaims?.admin !== true && user.customClaims?.pending !== true) throw httpError(404, "Not found");
  await auth.deleteUser(uid);
}

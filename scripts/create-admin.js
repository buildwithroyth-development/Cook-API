// Creates the admin account, or makes an existing account an admin.
//   npm run create-admin -- you@example.com "a long password"
// The password is only needed when the account does not exist yet.
import { auth } from "../src/config/firebase.js";

const [email, password] = process.argv.slice(2);
if (!email) {
  console.error('Usage: npm run create-admin -- you@example.com "a long password"');
  process.exit(1);
}

let user = await auth.getUserByEmail(email).catch((e) => (e.code === "auth/user-not-found" ? null : Promise.reject(e)));
if (!user) {
  if (!password || password.length < 8) {
    console.error("This account does not exist yet. Give a password of at least 8 characters.");
    process.exit(1);
  }
  user = await auth.createUser({ email, password, emailVerified: true });
  console.log(`Created ${email}`);
} else if (password) {
  await auth.updateUser(user.uid, { password });
  console.log(`Changed the password of ${email}`);
}

const { pending: _pending, ...claims } = user.customClaims ?? {};
await auth.setCustomUserClaims(user.uid, { ...claims, admin: true });
console.log(`${email} is now an admin. Sign out and in again if you were signed in.`);

import app from "./app.js";
import { authDisabled } from "./config/auth.js";

const port = process.env.PORT || 3000;
const host = authDisabled ? "127.0.0.1" : undefined;

app.listen(port, host, () => {
  console.log(`Cook API listening on port ${port}`);
  if (authDisabled) console.warn("AUTH_DISABLED is on: no sign-in is checked. Local connections only.");
});

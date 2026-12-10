// Local development only: lets the panel call the API before it has a login.
// The server then listens on this computer only (see server.js).
export const authDisabled = process.env.AUTH_DISABLED === "true" && process.env.NODE_ENV !== "production";

// An error whose message is safe to send to the client.
export function httpError(status, message) {
  return Object.assign(new Error(message), { status, expose: true });
}

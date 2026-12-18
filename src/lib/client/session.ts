/**
 * Called by background requests (live progress polling, progress sync) that get 401: the session cookie is no
 * longer valid (expired, signed out elsewhere, or SESSION_SECRET was rotated). Stop polling and send the user
 * to sign in once, returning to the same page afterwards. Nothing is lost: progress is kept in this browser
 * and on the server, and generation jobs keep running on the server.
 */
let redirecting = false;
export function isSessionExpired() {
  return redirecting;
}
export function sessionExpired() {
  if (redirecting || typeof window === "undefined") return;
  redirecting = true;
  const back = window.location.pathname + window.location.search;
  window.location.assign(`/login?expired=1&next=${encodeURIComponent(back)}`);
}

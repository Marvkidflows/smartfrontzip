// LOCATION: src/utils/sessionNotice.js
// R9: when the server ends a STAFF session because the account is no longer active (403 code=account_restricted; the token is revoked), the client
// must end the session too and tell the person why — otherwise they sit in a half-logged-in UI where every call errors.
const KEY = 'auth_notice';

export const isAccountRestricted = (err) => err?.response?.status === 403 && err?.response?.data?.code === 'account_restricted';

export function stashAuthNotice(message, storage = (typeof sessionStorage !== 'undefined' ? sessionStorage : null)) {
  try { storage?.setItem(KEY, String(message || 'Your account is restricted. Please contact your administrator.')); } catch { /* storage unavailable: the redirect still happens */ }
}

/** Returns the pending notice once, then forgets it. */
export function consumeAuthNotice(storage = (typeof sessionStorage !== 'undefined' ? sessionStorage : null)) {
  try { const m = storage?.getItem(KEY) || null; if (m) storage.removeItem(KEY); return m; } catch { return null; }
}

// D-02: tokens now expire, and the server revokes them on password reset/change. A 401 on an authenticated page therefore means "your session ended",
// and the person should be told, not silently dropped on the login page.
export const SESSION_EXPIRED_MESSAGE = 'Your session has ended. Please sign in again.';

/** True for a 401 on a request that is not itself a sign-in / registration call (a wrong password is also a 401 and is not an expired session). */
export function isSessionExpired(err) {
  if (err?.response?.status !== 401) return false;
  const url = String(err?.config?.url || '');
  return !/^\/?(login|register|forgot-password|reset-password)/.test(url);
}

/** Forgets every client-side trace of the session: the bearer token and the persisted user. */
export function clearClientSession(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  try { storage?.removeItem('auth_token'); storage?.removeItem('ssi-auth'); } catch { /* storage unavailable */ }
}

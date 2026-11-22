// LOCATION: src/utils/depositTelegram.js
//
// Decision logic for "after a deposit is saved, open the investor's own Telegram agent". Dependency-free so it can be unit
// tested. Nothing here invents a contact: if the server did not return a valid t.me link, the result is 'unavailable'.

export const TELEGRAM_OUTCOME = Object.freeze({ OPENED: 'opened', BLOCKED: 'blocked', UNAVAILABLE: 'unavailable' });

const USERNAME_RE = /^\/[A-Za-z][A-Za-z0-9_]{4,31}\/?$/;

/** One random key per submit attempt; the server uses it to turn retries / double clicks into the SAME deposit. */
export function makeIdempotencyKey(cryptoObj = (typeof crypto !== 'undefined' ? crypto : undefined)) {
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') return cryptoObj.randomUUID();           // 36 chars, [0-9a-f-]
  let s = '';
  for (let i = 0; i < 32; i += 1) {
    const r = cryptoObj && cryptoObj.getRandomValues ? cryptoObj.getRandomValues(new Uint8Array(1))[0] : Math.floor(Math.random() * 256);
    s += (r % 16).toString(16);
  }
  return s;
}

/** Returns the link only if it is a plain https://t.me/<username> URL (the server is trusted, but a link is never opened blindly). */
export function safeTelegramLink(agent) {
  const link = agent && typeof agent.link === 'string' ? agent.link : '';
  try {
    const u = new URL(link);
    if (u.protocol !== 'https:' || u.hostname !== 't.me' || u.username || u.password || u.port) return null;
    if (!USERNAME_RE.test(u.pathname)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/**
 * MUST be called synchronously inside the click handler (a user gesture). Browsers only allow window.open during a gesture,
 * and the deposit request is asynchronous, so the tab is reserved first and pointed at Telegram once the deposit is saved.
 * Returns the window handle, or null if the browser refused (popup blocker).
 */
export function reserveTelegramWindow(win = typeof window !== 'undefined' ? window : undefined) {
  try {
    const w = win && win.open ? win.open('', '_blank') : null;
    if (w) { try { w.opener = null; } catch { /* cross-origin guard; ignore */ } }
    return w || null;
  } catch {
    return null;
  }
}

export function closeReservedWindow(handle) {
  try { if (handle && !handle.closed) handle.close(); } catch { /* ignore */ }
}

/**
 * Called after the server confirmed the deposit is saved.
 * Never claims more than it knows: 'opened' means a browser window was actually navigated to the t.me link;
 * 'blocked' means the browser refused; 'unavailable' means there was no valid agent link to open.
 */
export function connectToTelegram(agent, reserved, win = typeof window !== 'undefined' ? window : undefined) {
  const link = safeTelegramLink(agent);
  if (!link) {
    closeReservedWindow(reserved);
    return { outcome: TELEGRAM_OUTCOME.UNAVAILABLE, link: null };
  }
  try {
    if (reserved && !reserved.closed) {
      reserved.location.href = link;
      return { outcome: TELEGRAM_OUTCOME.OPENED, link };
    }
    const w = win && win.open ? win.open(link, '_blank') : null;     // second chance (works where the gesture is still valid)
    if (w) { try { w.opener = null; } catch { /* ignore */ } return { outcome: TELEGRAM_OUTCOME.OPENED, link }; }
  } catch { /* fall through */ }
  return { outcome: TELEGRAM_OUTCOME.BLOCKED, link };
}

/** Message for a failed submit. A missing response means the request may or may not have arrived; retrying is safe (same key). */
export function submitErrorMessage(err) {
  const msg = err && err.response && err.response.data && err.response.data.message;
  if (msg) return msg;
  if (err && err.response && err.response.status === 429) return 'Too many attempts. Please wait a moment and try again.';
  if (!err || !err.response) return 'We could not reach the server. Your request may not have been received. Please check your connection and press Submit again - it will not create a duplicate.';
  return 'Failed to submit your deposit request. Please try again.';
}

// LOCATION: src/utils/messaging.js
//
// Dependency-free helpers for the in-dashboard investor <-> Financial Team conversation (investor chat, deposit page chat and the
// Financial Team inbox). Kept pure so they can be unit tested without a browser.

import { makeIdempotencyKey } from './depositTelegram';

/** One random key per send attempt (36 chars, [0-9a-f-]). The server turns a retry / double click into the SAME message. */
export const makeClientToken = makeIdempotencyKey;

/**
 * Which team a reply in the open conversation should go to. A quick reply continues the conversation the investor is looking at:
 * if the most recent staff/own message belongs to the Financial Team, the reply goes there - never silently to Support.
 */
export function replyDepartment(thread, fallback = 'admin') {
  const rows = Array.isArray(thread) ? thread : [];
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const d = rows[i] && rows[i].department;
    if (d === 'financial' || d === 'admin') return d;
  }
  return fallback;
}

/** Add a message once: a message with the same id is replaced, never duplicated (send response + the next poll can both carry it). */
export function upsertMessage(thread, msg) {
  const rows = Array.isArray(thread) ? thread : [];
  if (!msg) return rows;
  if (msg.id == null) return [...rows, msg];
  const i = rows.findIndex((m) => m.id === msg.id);
  if (i === -1) return [...rows, msg];
  const next = rows.slice();
  next[i] = { ...rows[i], ...msg };
  return next;
}

/** Only the Financial Team's side of a thread (the deposit page shows nothing from Support). */
export function financialOnly(thread) {
  return (Array.isArray(thread) ? thread : []).filter((m) => m && m.department === 'financial');
}

/** Short label for the conversation state shown to both sides. */
export function conversationStatusLabel(status, audience = 'staff') {
  if (status === 'awaiting_reply') return audience === 'investor' ? 'Waiting for the Financial Team' : 'Awaiting reply';
  if (status === 'answered') return audience === 'investor' ? 'Replied' : 'Answered';
  return '';
}

/** Receipt text under a message the viewer sent. `status` is the server's: 'delivered' | 'read'. */
export function receiptLabel(msg) {
  if (!msg || msg.from !== 'investor') return '';
  return msg.status === 'read' ? 'Read' : 'Delivered';
}

/** True when two arrays of rows are the same messages (used so a quiet poll does not re-render or re-scroll for nothing). */
export function sameThread(a, b) {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  return a.every((m, i) => m.id === b[i].id && m.status === b[i].status);
}

/** Server error text for a failed send. A missing response means the request may or may not have arrived; retrying is safe (same token). */
export function sendErrorMessage(err) {
  const d = err && err.response && err.response.data;
  if (d && d.message) return d.message;
  if (err && err.response && err.response.status === 429) return 'You are sending messages too quickly. Please wait a moment.';
  if (!err || !err.response) return 'We could not reach the server. Your message may not have been sent - press Send again; it will not be duplicated.';
  return 'Failed to send your message. Please try again.';
}

/** A notification's `link` is server data; only ever follow a same-app path under the expected prefix (no protocol-relative or external URLs). */
export function safeInternalLink(link, prefix) {
  if (typeof link !== 'string' || !link.startsWith(prefix)) return null;
  if (link.startsWith('//') || link.includes('\\') || /^[a-z][a-z0-9+.-]*:/i.test(link)) return null;
  return link;
}

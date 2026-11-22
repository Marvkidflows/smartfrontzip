import { describe, it, expect } from 'vitest';
import { isAccountRestricted, stashAuthNotice, consumeAuthNotice, isSessionExpired, clearClientSession, SESSION_EXPIRED_MESSAGE } from './sessionNotice';

const memory = () => { const m = new Map(); return { setItem: (k, v) => m.set(k, v), getItem: (k) => (m.has(k) ? m.get(k) : null), removeItem: (k) => m.delete(k) }; };

describe('session notice (R9)', () => {
  it('recognises only a 403 with code account_restricted', () => {
    expect(isAccountRestricted({ response: { status: 403, data: { code: 'account_restricted' } } })).toBe(true);
    expect(isAccountRestricted({ response: { status: 403, data: { message: 'x' } } })).toBe(false);
    expect(isAccountRestricted({ response: { status: 401, data: { code: 'account_restricted' } } })).toBe(false);
    expect(isAccountRestricted({})).toBe(false);
  });
  it('stores a notice and returns it exactly once', () => {
    const s = memory();
    stashAuthNotice('Your staff account is frozen.', s);
    expect(consumeAuthNotice(s)).toBe('Your staff account is frozen.');
    expect(consumeAuthNotice(s)).toBe(null);
  });
  it('falls back to a default message and never throws without storage', () => {
    const s = memory();
    stashAuthNotice('', s);
    expect(consumeAuthNotice(s)).toContain('restricted');
    expect(consumeAuthNotice(null)).toBe(null);
  });
});

describe('expired session handling (D-02)', () => {
  it('treats a 401 on an authenticated call as an ended session, but not a failed sign-in', () => {
    expect(isSessionExpired({ response: { status: 401 }, config: { url: '/user' } })).toBe(true);
    expect(isSessionExpired({ response: { status: 401 }, config: { url: '/investor-investment/dashboard' } })).toBe(true);
    expect(isSessionExpired({ response: { status: 401 }, config: { url: '/login' } })).toBe(false);
    expect(isSessionExpired({ response: { status: 401 }, config: { url: '/reset-password' } })).toBe(false);
    expect(isSessionExpired({ response: { status: 403 }, config: { url: '/user' } })).toBe(false);
    expect(isSessionExpired({})).toBe(false);
  });
  it('clears both the bearer token and the persisted user, and never throws without storage', () => {
    const m = new Map([['auth_token', 't'], ['ssi-auth', '{"state":{}}'], ['other', 'keep']]);
    const s = { removeItem: (k) => m.delete(k) };
    clearClientSession(s);
    expect([...m.keys()]).toEqual(['other']);
    expect(() => clearClientSession(null)).not.toThrow();
  });
  it('has a plain-language message', () => {
    const s = memory();
    stashAuthNotice(SESSION_EXPIRED_MESSAGE, s);
    expect(consumeAuthNotice(s)).toMatch(/sign in again/i);
  });
});

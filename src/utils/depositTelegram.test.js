import { describe, it, expect, vi } from 'vitest';
import {
  TELEGRAM_OUTCOME as O, makeIdempotencyKey, safeTelegramLink, reserveTelegramWindow, closeReservedWindow, connectToTelegram, submitErrorMessage,
} from './depositTelegram';

const agent = { name: 'Ada Agent', link: 'https://t.me/agent_alpha?text=Hi%2C%20I%27m%20Ada.%20Reference%3A%20DEP-2026-ABCD1234.' };
const win = (openResult) => ({ open: vi.fn(() => openResult) });
const tab = () => ({ closed: false, opener: 'x', location: { href: '' }, close: vi.fn(function () { this.closed = true; }) });

describe('makeIdempotencyKey', () => {
  it('is accepted by the backend format (16-64 of A-Za-z0-9_-) and is unique', () => {
    const a = makeIdempotencyKey(); const b = makeIdempotencyKey();
    expect(/^[A-Za-z0-9_-]{16,64}$/.test(a)).toBe(true);
    expect(a === b).toBe(false);
  });
  it('still works without crypto.randomUUID', () => {
    const k = makeIdempotencyKey({ getRandomValues: (u) => { u[0] = 7; return u; } });
    expect(/^[A-Za-z0-9_-]{16,64}$/.test(k)).toBe(true);
    expect(/^[A-Za-z0-9_-]{16,64}$/.test(makeIdempotencyKey(null))).toBe(true);
  });
});

describe('safeTelegramLink', () => {
  it('accepts the https://t.me/<username> link the server returns', () => {
    expect(safeTelegramLink(agent)).toBe(agent.link);
    expect(safeTelegramLink({ link: 'https://t.me/agent_alpha' })).toBe('https://t.me/agent_alpha');
  });
  it('rejects anything else - never opens an arbitrary URL', () => {
    for (const link of ['http://t.me/agent_alpha', 'https://evil.example/agent_alpha', 'https://t.me.evil.example/agent_alpha', 'https://x@t.me/agent_alpha',
      'javascript:alert(1)', 'tg://resolve?domain=agent_alpha', 'https://t.me/ab', 'https://t.me/agent_alpha/extra', 'https://t.me/', '', 'not a url', null, undefined, 42]) {
      expect(safeTelegramLink({ link })).toBeNull();
    }
    expect(safeTelegramLink(null)).toBeNull();
    expect(safeTelegramLink({})).toBeNull();
  });
});

describe('reserveTelegramWindow', () => {
  it('opens a tab inside the gesture and detaches its opener', () => {
    const t = tab(); const w = win(t);
    expect(reserveTelegramWindow(w)).toBe(t);
    expect(w.open).toHaveBeenCalledTimes(1);
    expect(t.opener).toBeNull();
  });
  it('returns null when the browser blocks it or throws', () => {
    expect(reserveTelegramWindow(win(null))).toBeNull();
    expect(reserveTelegramWindow({ open: () => { throw new Error('blocked'); } })).toBeNull();
  });
});

describe('connectToTelegram (automatic redirect behaviour)', () => {
  it('navigates the reserved tab to the agent and reports OPENED', () => {
    const t = tab(); const w = win(null);
    const r = connectToTelegram(agent, t, w);
    expect(r.outcome).toBe(O.OPENED);
    expect(t.location.href).toBe(agent.link);
    expect(w.open).toHaveBeenCalledTimes(0);
  });
  it('when no tab could be reserved, tries once more and reports OPENED only if that worked', () => {
    const t = tab(); const w = win(t);
    expect(connectToTelegram(agent, null, w).outcome).toBe(O.OPENED);
    expect(w.open).toHaveBeenCalledWith(agent.link, '_blank');
  });
  it('reports BLOCKED (with the link, for the fallback button) when the browser refuses - never pretends it opened', () => {
    const r = connectToTelegram(agent, null, win(null));
    expect(r.outcome).toBe(O.BLOCKED);
    expect(r.link).toBe(agent.link);
  });
  it('reports BLOCKED if navigating the reserved tab throws', () => {
    const t = tab(); Object.defineProperty(t, 'location', { get() { throw new Error('nope'); } });
    expect(connectToTelegram(agent, t, win(null)).outcome).toBe(O.BLOCKED);
  });
  it('reports BLOCKED if the user already closed the reserved tab and the retry is also blocked', () => {
    const t = tab(); t.closed = true;
    expect(connectToTelegram(agent, t, win(null)).outcome).toBe(O.BLOCKED);
  });
  it('missing agent / invalid link -> UNAVAILABLE, opens nothing and closes the blank reserved tab', () => {
    for (const a of [null, undefined, {}, { name: 'x' }, { link: 'https://evil.example/x' }]) {
      const t = tab(); const w = win(tab());
      const r = connectToTelegram(a, t, w);
      expect(r.outcome).toBe(O.UNAVAILABLE);
      expect(r.link).toBeNull();
      expect(t.close).toHaveBeenCalledTimes(1);
      expect(w.open).toHaveBeenCalledTimes(0);
    }
  });
});

describe('closeReservedWindow / submitErrorMessage', () => {
  it('closes an open tab, ignores null and already-closed tabs', () => {
    const t = tab(); closeReservedWindow(t); closeReservedWindow(t); closeReservedWindow(null);
    expect(t.close).toHaveBeenCalledTimes(1);
  });
  it('prefers the server message; explains retry-safety on network failure', () => {
    expect(submitErrorMessage({ response: { status: 422, data: { message: 'Minimum amount for Starter is $100.00' } } })).toBe('Minimum amount for Starter is $100.00');
    expect(submitErrorMessage({ response: { status: 429, data: {} } })).toContain('Too many attempts');
    expect(submitErrorMessage(new Error('Network Error'))).toContain('will not create a duplicate');
    expect(submitErrorMessage({ response: { status: 500, data: {} } })).toContain('Failed to submit');
  });
});

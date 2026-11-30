import { describe, it, expect } from 'vitest';
import {
  makeClientToken, replyDepartment, upsertMessage, financialOnly, conversationStatusLabel, receiptLabel, sameThread, sendErrorMessage,
} from './messaging';

describe('makeClientToken', () => {
  it('matches the server rule [A-Za-z0-9_-]{16,64} and differs per call', () => {
    const a = makeClientToken(); const b = makeClientToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
    expect(a).not.toBe(b);
  });
});

describe('replyDepartment', () => {
  it('continues the Financial conversation instead of falling back to Support', () => {
    expect(replyDepartment([{ department: 'admin' }, { department: 'financial' }])).toBe('financial');
  });
  it('continues Support when that is the latest thread', () => {
    expect(replyDepartment([{ department: 'financial' }, { department: 'admin' }])).toBe('admin');
  });
  it('uses the fallback for an empty or invalid thread', () => {
    expect(replyDepartment([], 'financial')).toBe('financial');
    expect(replyDepartment(null)).toBe('admin');
  });
});

describe('upsertMessage', () => {
  it('appends new messages and never duplicates one that arrives twice (send response + poll)', () => {
    let t = upsertMessage([], { id: 1, body: 'a' });
    t = upsertMessage(t, { id: 2, body: 'b' });
    t = upsertMessage(t, { id: 2, body: 'b', status: 'read' });
    expect(t).toHaveLength(2);
    expect(t[1].status).toBe('read');
  });
  it('ignores an empty message', () => { expect(upsertMessage([{ id: 1 }], null)).toHaveLength(1); });
});

describe('financialOnly', () => {
  it('drops Support rows', () => {
    expect(financialOnly([{ id: 1, department: 'admin' }, { id: 2, department: 'financial' }]).map((m) => m.id)).toEqual([2]);
  });
});

describe('labels', () => {
  it('words the status for each audience', () => {
    expect(conversationStatusLabel('awaiting_reply', 'investor')).toBe('Waiting for the Financial Team');
    expect(conversationStatusLabel('awaiting_reply')).toBe('Awaiting reply');
    expect(conversationStatusLabel('answered')).toBe('Answered');
    expect(conversationStatusLabel('none')).toBe('');
  });
  it('shows receipts only on the investor\'s own messages', () => {
    expect(receiptLabel({ from: 'investor', status: 'read' })).toBe('Read');
    expect(receiptLabel({ from: 'investor', status: 'delivered' })).toBe('Delivered');
    expect(receiptLabel({ from: 'admin', status: 'read' })).toBe('');
  });
});

describe('sameThread', () => {
  it('is true only when ids and statuses match', () => {
    expect(sameThread([{ id: 1, status: 'unread' }], [{ id: 1, status: 'unread' }])).toBe(true);
    expect(sameThread([{ id: 1, status: 'unread' }], [{ id: 1, status: 'read' }])).toBe(false);
    expect(sameThread([{ id: 1 }], [{ id: 1 }, { id: 2 }])).toBe(false);
  });
});

describe('sendErrorMessage', () => {
  it('prefers the server message, explains rate limits, and is honest about a lost connection', () => {
    expect(sendErrorMessage({ response: { data: { message: 'Nope' } } })).toBe('Nope');
    expect(sendErrorMessage({ response: { status: 429, data: {} } })).toMatch(/too quickly/);
    expect(sendErrorMessage(new Error('Network'))).toMatch(/will not be duplicated/);
  });
});

import { safeInternalLink } from './messaging';
describe('safeInternalLink', () => {
  it('follows only in-app paths under the expected prefix', () => {
    expect(safeInternalLink('/financial/messages?investor=5', '/financial/')).toBe('/financial/messages?investor=5');
    expect(safeInternalLink('/investor/messages', '/investor/')).toBe('/investor/messages');
    expect(safeInternalLink('https://evil.example/financial/', '/financial/')).toBeNull();
    expect(safeInternalLink('//evil.example', '/')).toBeNull();
    expect(safeInternalLink('/investor/\\evil', '/investor/')).toBeNull();
    expect(safeInternalLink('/admin/users', '/financial/')).toBeNull();
    expect(safeInternalLink(undefined, '/financial/')).toBeNull();
  });
});

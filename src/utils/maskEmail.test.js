import { describe, it, expect } from 'vitest';
import { maskEmail } from './maskEmail';

describe('maskEmail', () => {
  it('masks the local part like the server', () => expect(maskEmail('jane.doe@example.com')).toBe('j*******@example.com'));
  it('keeps at least two asterisks', () => expect(maskEmail('a@x.io')).toBe('a**@x.io'));
  it('handles empty and invalid input', () => { expect(maskEmail(null)).toBe(''); expect(maskEmail('nope')).toBe(''); });
});

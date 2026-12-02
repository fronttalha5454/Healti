import { describe, expect, it } from 'vitest';
import { INVITE_ALPHABET, generateInviteCode, normalizeInviteCode } from './inviteCode.js';

describe('davet kodu', () => {
  it('is 8 characters from an alphabet without look-alike characters', () => {
    for (let i = 0; i < 200; i++) {
      const code = generateInviteCode();
      expect(code).toHaveLength(8);
      for (const ch of code) expect(INVITE_ALPHABET).toContain(ch);
    }
    expect(INVITE_ALPHABET).not.toMatch(/[01IO]/);
  });

  it('is deterministic for a given random source', () => {
    expect(generateInviteCode(() => 0)).toBe('AAAAAAAA');
  });

  it('normalizes what a student types', () => {
    expect(normalizeInviteCode(' ab-cd 2345 ')).toBe('ABCD2345');
    expect(normalizeInviteCode('abcdıi23')).toBe('ABCDII23');
  });
});

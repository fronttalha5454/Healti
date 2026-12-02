import { randomInt } from 'node:crypto';

/** No 0/O, 1/I: codes are read aloud and typed on phones. */
export const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const INVITE_CODE_LENGTH = 8;
export const INVITE_VALID_DAYS = 7;

/** `random` returns [0, 1); defaults to a CSPRNG. */
export function generateInviteCode(random?: () => number): string {
  let code = '';
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
    const idx = random
      ? Math.floor(random() * INVITE_ALPHABET.length)
      : randomInt(INVITE_ALPHABET.length);
    code += INVITE_ALPHABET[idx];
  }
  return code;
}

export function normalizeInviteCode(input: string): string {
  return input
    .replace(/ı/g, 'i')
    .toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I')
    .replace(/[^A-Z0-9]/g, '');
}

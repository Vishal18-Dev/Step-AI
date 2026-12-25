import { createHmac, randomInt } from 'node:crypto';

/** No I, L, O or U, so codes are easy to read aloud and copy by hand. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LENGTH = 10;

/** 50 random bits, written as XXXXX-XXXXX. */
export function newInvitationCode(): string {
  const code = Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}

/** The stored form of a code. Forgives spacing, case and letters that look like digits. */
export function hashInvitationCode(code: string, secret: string): string {
  const normalised = code
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  return createHmac('sha256', secret).update(`invitation:${normalised}`).digest('hex');
}

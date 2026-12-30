import { createHmac, randomInt } from 'node:crypto';

/** No I, L, O or U, so codes are easy to read aloud and copy by hand. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LENGTH = 10;

/** 50 random bits, written as XXXXX-XXXXX. */
export function newCode(): string {
  const code = Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}

/** What a code is for, so that one kind can never be used as another. */
export type CodePurpose = 'invitation' | 'staff-invitation' | 'password-reset';

/** The stored form of a code. Forgives spacing, case and letters that look like digits. */
export function hashCode(purpose: CodePurpose, code: string, secret: string): string {
  const normalised = code
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  return createHmac('sha256', secret).update(`${purpose}:${normalised}`).digest('hex');
}

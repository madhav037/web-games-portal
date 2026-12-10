import { randomInt } from 'node:crypto';

const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
const codeLength = 8;
const codePattern = /^[a-hjkmnp-z2-9]{8}$/;

export function newChallengeCode(): string {
  return Array.from({ length: codeLength }, () => alphabet[randomInt(alphabet.length)]).join('');
}

export function normaliseChallengeCode(typed: string): string | null {
  const code = typed.toLowerCase();
  return codePattern.test(code) ? code : null;
}

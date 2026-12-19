import { randomInt } from 'node:crypto';
import { Prisma } from '@wgp/db';

const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
const codeLength = 8;
const codePattern = /^[a-hjkmnp-z2-9]{8}$/;
const codeAttempts = 5;

const isCodeClash = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

function newShortCode(): string {
  return Array.from({ length: codeLength }, () => alphabet[randomInt(alphabet.length)]).join('');
}

export function normaliseShortCode(typed: string): string | null {
  const code = typed.toLowerCase();
  return codePattern.test(code) ? code : null;
}

export async function insertWithFreshCode<T>(insert: (code: string) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await insert(newShortCode());
    } catch (error) {
      if (!isCodeClash(error) || attempt === codeAttempts) throw error;
    }
  }
}

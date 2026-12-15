import { createHash, randomBytes } from 'node:crypto';
import argon2 from 'argon2';

const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const SPECIAL = '!@#$%^&*';
const ALL = `${UPPER}${LOWER}${DIGITS}${SPECIAL}`;

export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}

export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function generateCsrfToken(): string {
  return randomBytes(24).toString('base64url');
}

export function hashSessionToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

function pickChar(alphabet: string): string {
  const byte = randomBytes(1)[0] ?? 0;
  return alphabet[byte % alphabet.length] ?? 'A';
}

export function generateTemporaryPassword(length = 14): string {
  const chars = [pickChar(UPPER), pickChar(LOWER), pickChar(DIGITS), pickChar(SPECIAL)];
  while (chars.length < length) {
    chars.push(pickChar(ALL));
  }
  // Fisher-Yates shuffle using CSPRNG bytes.
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = (randomBytes(1)[0] ?? 0) % (i + 1);
    const tmp = chars[i]!;
    chars[i] = chars[j]!;
    chars[j] = tmp;
  }
  return chars.join('');
}

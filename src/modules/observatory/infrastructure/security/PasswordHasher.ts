import crypto from 'crypto';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;
const SALT_BYTES = 16;

const DISALLOWED_WEAK_PASSWORDS = new Set([
  'yesode2026',
  'admin123',
  'password',
  'password123',
  '1234567890',
  'changeme',
  'qwerty1234',
]);

export class PasswordHasher {
  public static validatePasswordStrength(password: string): { ok: boolean; error?: string } {
    const trimmed = (password || '').trim();
    if (trimmed.length < 10) {
      return {
        ok: false,
        error: 'Password must be at least 10 characters long.',
      };
    }
    if (trimmed.length > 128) {
      return {
        ok: false,
        error: 'Password exceeds the 128-character limit.',
      };
    }
    if (DISALLOWED_WEAK_PASSWORDS.has(trimmed.toLowerCase())) {
      return {
        ok: false,
        error: 'This password is weak or commonly known. Please choose a stronger password.',
      };
    }
    const hasLetter = /[a-zA-Z]/.test(trimmed);
    const hasDigitOrSymbol = /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/.test(trimmed);
    if (!hasLetter || !hasDigitOrSymbol) {
      return {
        ok: false,
        error: 'Combine letters with at least one number or symbol.',
      };
    }
    return { ok: true };
  }

  public static hashPassword(plainPassword: string): string {
    const normalized = plainPassword.trim();
    const saltHex = crypto.randomBytes(SALT_BYTES).toString('hex');
    const derived = crypto.scryptSync(normalized, saltHex, KEY_LENGTH, {
      N: SCRYPT_N,
      r: SCRYPT_R,
      p: SCRYPT_P,
    });
    return `scrypt$${saltHex}$${derived.toString('hex')}`;
  }

  public static verifyPassword(plainPassword: string, storedHash: string): boolean {
    if (!plainPassword || !storedHash) return false;
    const parts = storedHash.split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') return false;

    const [, saltHex, hashHex] = parts;
    if (!saltHex || !/^[a-f0-9]{64,}$/i.test(hashHex)) return false;

    try {
      const expectedBuf = Buffer.from(hashHex, 'hex');
      const actualBuf = crypto.scryptSync(plainPassword.trim(), saltHex, expectedBuf.length, {
        N: SCRYPT_N,
        r: SCRYPT_R,
        p: SCRYPT_P,
      });
      if (actualBuf.length !== expectedBuf.length) return false;
      return crypto.timingSafeEqual(actualBuf, expectedBuf);
    } catch {
      return false;
    }
  }
}

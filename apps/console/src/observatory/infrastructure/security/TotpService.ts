import crypto from 'crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function getEncryptionKey(): Buffer {
  const raw =
    process.env.OBSERVATORY_SESSION_SECRET ||
    process.env.OBSERVATORY_HMAC_KEYS_JSON ||
    process.env.DATABASE_URL ||
    '';
  if (!raw.trim()) {
    throw new Error('OBSERVATORY_SESSION_SECRET is required for 2FA secret encryption.');
  }
  return crypto.createHash('sha256').update(`yesode-totp-v1:${raw.trim()}`).digest();
}

export class TotpService {
  public static generateSecret(numBytes = 20): string {
    return base32Encode(crypto.randomBytes(numBytes));
  }

  public static buildOtpAuthUri(
    accountEmail: string,
    base32Secret: string,
    issuer = 'Yesode Console',
  ): string {
    const label = encodeURIComponent(`${issuer}:${accountEmail}`);
    const issuerParam = encodeURIComponent(issuer);
    return `otpauth://totp/${label}?secret=${base32Secret}&issuer=${issuerParam}&algorithm=SHA1&digits=6&period=30`;
  }

  public static generateCodeForCounter(base32Secret: string, counter: number): string {
    const key = base32Decode(base32Secret);
    const counterBuf = Buffer.alloc(8);
    counterBuf.writeBigUInt64BE(BigInt(counter));
    const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
    const offset = hmac[hmac.length - 1] & 0x0f;
    const codeInt =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff);
    return String(codeInt % 1_000_000).padStart(6, '0');
  }

  public static verifyCode(
    base32Secret: string,
    candidateCode: string,
    windowSteps = 1,
    nowMs = Date.now(),
  ): boolean {
    const normalized = candidateCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(normalized)) {
      return false;
    }

    const currentCounter = Math.floor(nowMs / 1000 / 30);
    const candidateBuf = Buffer.from(normalized, 'utf8');

    for (let offset = -windowSteps; offset <= windowSteps; offset += 1) {
      const expected = TotpService.generateCodeForCounter(base32Secret, currentCounter + offset);
      const expectedBuf = Buffer.from(expected, 'utf8');
      if (crypto.timingSafeEqual(candidateBuf, expectedBuf)) {
        return true;
      }
    }
    return false;
  }

  public static encryptSecret(plainBase32: string): string {
    const key = getEncryptionKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plainBase32, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
  }

  public static decryptSecret(payload: string): string {
    const parts = payload.split('.');
    if (parts.length !== 3) {
      throw new Error('Malformed encrypted TOTP secret.');
    }
    const [ivB64, tagB64, dataB64] = parts;
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(ivB64, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64url')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }
}

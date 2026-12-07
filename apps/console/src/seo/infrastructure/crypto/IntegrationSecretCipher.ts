import crypto from 'node:crypto';

function deriveAesKey(): Buffer {
  const raw =
    process.env.SEO_INTEGRATION_SECRET ||
    process.env.OBSERVATORY_SESSION_SECRET ||
    process.env.DATABASE_URL ||
    '';
  if (!raw.trim()) {
    throw new Error('SEO_INTEGRATION_SECRET or OBSERVATORY_SESSION_SECRET is required.');
  }
  return crypto.createHash('sha256').update(`yesode-seo-int-v1:${raw.trim()}`).digest();
}

export class IntegrationSecretCipher {
  public static encrypt(plainText: string): string {
    const key = deriveAesKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
  }

  public static decrypt(cipherText: string): string {
    const parts = cipherText.split('.');
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted integration payload.');
    }
    const [ivB64, tagB64, dataB64] = parts;
    const key = deriveAesKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(ivB64, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }
}

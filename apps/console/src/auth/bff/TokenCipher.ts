import crypto from 'node:crypto';

export interface EncryptedTokenBundle {
  keyId: string;
  ivB64: string;
  tagB64: string;
  ciphertextB64: string;
}

export class TokenCipher {
  private readonly activeKeyId: string;
  private readonly keys: Map<string, Buffer>;

  constructor(activeKeyId: string, activeKeyB64: string, legacyKeys: Record<string, string> = {}) {
    this.activeKeyId = activeKeyId;
    this.keys = new Map();
    const active = Buffer.from(activeKeyB64.trim(), 'base64');
    if (active.length !== 32) {
      throw new Error('CONSOLE_SESSION_KEY_B64 must decode to exactly 32 bytes.');
    }
    this.keys.set(activeKeyId, active);
    for (const [kId, b64] of Object.entries(legacyKeys)) {
      const buf = Buffer.from(b64.trim(), 'base64');
      if (buf.length === 32) {
        this.keys.set(kId, buf);
      }
    }
  }

  public static fromEnv(): TokenCipher {
    const keyB64 = (process.env.CONSOLE_SESSION_KEY_B64 || '').trim();
    const keyId = (process.env.CONSOLE_SESSION_KEY_ID || 'v1').trim();
    const legacyRaw = (process.env.CONSOLE_SESSION_LEGACY_KEYS_JSON || '').trim();
    const legacy = legacyRaw ? (JSON.parse(legacyRaw) as Record<string, string>) : {};
    return new TokenCipher(keyId, keyB64, legacy);
  }

  public encrypt(aad: string, plaintextJson: string): EncryptedTokenBundle {
    const key = this.keys.get(this.activeKeyId);
    if (!key) throw new Error('Active session encryption key missing.');

    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(aad, 'utf8'));
    const encrypted = Buffer.concat([cipher.update(plaintextJson, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();

    return {
      keyId: this.activeKeyId,
      ivB64: iv.toString('base64'),
      tagB64: tag.toString('base64'),
      ciphertextB64: encrypted.toString('base64'),
    };
  }

  public decrypt(aad: string, bundle: EncryptedTokenBundle): string {
    const key = this.keys.get(bundle.keyId);
    if (!key) throw new Error(`Unknown session encryption keyId '${bundle.keyId}'.`);

    const iv = Buffer.from(bundle.ivB64, 'base64');
    const tag = Buffer.from(bundle.tagB64, 'base64');
    const ciphertext = Buffer.from(bundle.ciphertextB64, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(Buffer.from(aad, 'utf8'));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  }
}

import { neon } from '@neondatabase/serverless';
import { sha256Hex } from './OidcCryptoVerifier.ts';
import { TokenCipher, type EncryptedTokenBundle } from './TokenCipher.ts';

export interface OidcTransactionRecord {
  txIdHash: string;
  state: string;
  nonce: string;
  codeVerifier: string;
  returnTo: string;
  expiresAtIso: string;
}

export interface StoredTokenPayload {
  accessToken: string;
  refreshToken?: string;
  idToken?: string;
  scopes: string[];
}

export interface OidcSessionRecord {
  sessionIdHash: string;
  issuer: string;
  subject: string;
  identitySid: string;
  clientId: string;
  email: string;
  scopes: string[];
  encryptedTokens: EncryptedTokenBundle;
  version: number;
  expiresAtIso: string;
  idleExpiresAtIso: string;
  revokedAtIso: string | null;
}

export interface IOidcSessionStore {
  saveTransaction(tx: OidcTransactionRecord): Promise<void>;
  consumeTransaction(txIdHash: string): Promise<OidcTransactionRecord | null>;
  createSession(session: OidcSessionRecord): Promise<void>;
  getActiveSession(sessionIdHash: string, nowIso: string): Promise<OidcSessionRecord | null>;
  touchIdle(sessionIdHash: string, newIdleIso: string): Promise<void>;
  rotateSessionTokens(
    sessionIdHash: string,
    expectedVersion: number,
    newEncrypted: EncryptedTokenBundle,
    newExpiresIso: string,
    newIdleIso: string
  ): Promise<boolean>;
  revokeSession(sessionIdHash: string, nowIso: string): Promise<void>;
  revokeByIdentitySid(identitySid: string, nowIso: string): Promise<void>;
}

export class PostgresOidcSessionStore implements IOidcSessionStore {
  private readonly sql;
  private schemaReady = false;

  constructor(databaseUrl: string) {
    this.sql = neon(databaseUrl);
  }

  private async ensureSchema(): Promise<void> {
    if (this.schemaReady) return;
    await this.sql`CREATE SCHEMA IF NOT EXISTS console_auth`;
    await this.sql`
      CREATE TABLE IF NOT EXISTS console_auth.oidc_transactions (
        tx_id_hash text PRIMARY KEY,
        state text NOT NULL,
        nonce text NOT NULL,
        code_verifier text NOT NULL,
        return_to text NOT NULL,
        expires_at timestamptz NOT NULL
      )
    `;
    await this.sql`
      CREATE TABLE IF NOT EXISTS console_auth.oidc_sessions (
        session_id_hash text PRIMARY KEY,
        issuer text NOT NULL,
        subject text NOT NULL,
        identity_sid text NOT NULL,
        client_id text NOT NULL,
        email text NOT NULL,
        scopes text[] NOT NULL,
        encrypted_tokens jsonb NOT NULL,
        version integer NOT NULL DEFAULT 1,
        expires_at timestamptz NOT NULL,
        idle_expires_at timestamptz NOT NULL,
        revoked_at timestamptz NULL
      )
    `;
    await this.sql`
      CREATE INDEX IF NOT EXISTS ix_oidc_sessions_sid ON console_auth.oidc_sessions (identity_sid)
    `;
    this.schemaReady = true;
  }

  public async saveTransaction(tx: OidcTransactionRecord): Promise<void> {
    await this.ensureSchema();
    await this.sql`
      INSERT INTO console_auth.oidc_transactions (tx_id_hash, state, nonce, code_verifier, return_to, expires_at)
      VALUES (${tx.txIdHash}, ${tx.state}, ${tx.nonce}, ${tx.codeVerifier}, ${tx.returnTo}, ${tx.expiresAtIso})
    `;
  }

  public async consumeTransaction(txIdHash: string): Promise<OidcTransactionRecord | null> {
    await this.ensureSchema();
    const rows = await this.sql`
      DELETE FROM console_auth.oidc_transactions
      WHERE tx_id_hash = ${txIdHash} AND expires_at > NOW()
      RETURNING tx_id_hash, state, nonce, code_verifier, return_to, expires_at
    `;
    const r = rows[0];
    if (!r) return null;
    return {
      txIdHash: String(r.tx_id_hash),
      state: String(r.state),
      nonce: String(r.nonce),
      codeVerifier: String(r.code_verifier),
      returnTo: String(r.return_to),
      expiresAtIso: new Date(String(r.expires_at)).toISOString(),
    };
  }

  public async createSession(s: OidcSessionRecord): Promise<void> {
    await this.ensureSchema();
    await this.sql`
      INSERT INTO console_auth.oidc_sessions (
        session_id_hash, issuer, subject, identity_sid, client_id, email, scopes,
        encrypted_tokens, version, expires_at, idle_expires_at, revoked_at
      ) VALUES (
        ${s.sessionIdHash}, ${s.issuer}, ${s.subject}, ${s.identitySid}, ${s.clientId}, ${s.email}, ${s.scopes},
        ${JSON.stringify(s.encryptedTokens)}::jsonb, ${s.version}, ${s.expiresAtIso}, ${s.idleExpiresAtIso}, ${s.revokedAtIso}
      )
    `;
  }

  public async getActiveSession(sessionIdHash: string, nowIso: string): Promise<OidcSessionRecord | null> {
    await this.ensureSchema();
    const rows = await this.sql`
      SELECT * FROM console_auth.oidc_sessions
      WHERE session_id_hash = ${sessionIdHash}
        AND revoked_at IS NULL
        AND expires_at > ${nowIso}::timestamptz
        AND idle_expires_at > ${nowIso}::timestamptz
    `;
    const r = rows[0];
    if (!r) return null;
    return {
      sessionIdHash: String(r.session_id_hash),
      issuer: String(r.issuer),
      subject: String(r.subject),
      identitySid: String(r.identity_sid),
      clientId: String(r.client_id),
      email: String(r.email),
      scopes: Array.isArray(r.scopes) ? (r.scopes as string[]) : [],
      encryptedTokens: r.encrypted_tokens as EncryptedTokenBundle,
      version: Number(r.version),
      expiresAtIso: new Date(String(r.expires_at)).toISOString(),
      idleExpiresAtIso: new Date(String(r.idle_expires_at)).toISOString(),
      revokedAtIso: r.revoked_at ? new Date(String(r.revoked_at)).toISOString() : null,
    };
  }

  public async touchIdle(sessionIdHash: string, newIdleIso: string): Promise<void> {
    await this.ensureSchema();
    await this.sql`
      UPDATE console_auth.oidc_sessions
      SET idle_expires_at = ${newIdleIso}::timestamptz
      WHERE session_id_hash = ${sessionIdHash} AND revoked_at IS NULL
    `;
  }

  public async rotateSessionTokens(
    sessionIdHash: string,
    expectedVersion: number,
    newEncrypted: EncryptedTokenBundle,
    newExpiresIso: string,
    newIdleIso: string
  ): Promise<boolean> {
    await this.ensureSchema();
    const rows = await this.sql`
      UPDATE console_auth.oidc_sessions
      SET encrypted_tokens = ${JSON.stringify(newEncrypted)}::jsonb,
          version = version + 1,
          expires_at = ${newExpiresIso}::timestamptz,
          idle_expires_at = ${newIdleIso}::timestamptz
      WHERE session_id_hash = ${sessionIdHash}
        AND version = ${expectedVersion}
        AND revoked_at IS NULL
      RETURNING session_id_hash
    `;
    return rows.length === 1;
  }

  public async revokeSession(sessionIdHash: string, nowIso: string): Promise<void> {
    await this.ensureSchema();
    await this.sql`
      UPDATE console_auth.oidc_sessions
      SET revoked_at = ${nowIso}::timestamptz
      WHERE session_id_hash = ${sessionIdHash}
    `;
  }

  public async revokeByIdentitySid(identitySid: string, nowIso: string): Promise<void> {
    await this.ensureSchema();
    await this.sql`
      UPDATE console_auth.oidc_sessions
      SET revoked_at = ${nowIso}::timestamptz
      WHERE identity_sid = ${identitySid} AND revoked_at IS NULL
    `;
  }
}

export function encryptSessionPayload(
  cipher: TokenCipher,
  rawSessionId: string,
  payload: StoredTokenPayload
): EncryptedTokenBundle {
  return cipher.encrypt(sha256Hex(rawSessionId), JSON.stringify(payload));
}

export function decryptSessionPayload(
  cipher: TokenCipher,
  sessionIdHash: string,
  bundle: EncryptedTokenBundle
): StoredTokenPayload {
  return JSON.parse(cipher.decrypt(sessionIdHash, bundle)) as StoredTokenPayload;
}

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { TokenCipher } from '../../apps/console/src/auth/bff/TokenCipher.ts';
import {
  computeS256Challenge,
  sanitizeReturnTo,
  verifySignedJwt,
  type JwkSet,
} from '../../apps/console/src/auth/bff/OidcCryptoVerifier.ts';
import {
  handleOidcCallback,
  handleOidcLogin,
  handleOidcLogout,
  handleOidcSession,
} from '../../apps/console/src/auth/bff/authBffHandlers.ts';
import type {
  IOidcSessionStore,
  OidcSessionRecord,
  OidcTransactionRecord,
} from '../../apps/console/src/auth/bff/OidcSessionStore.ts';
import { verifyGatewayInternalRequest } from '../../apps/console/src/auth/bff/GatewayJwtVerifier.ts';
import { handleAdmin } from '../../apps/console/src/observatory/infrastructure/http/adminHandler.ts';

class InMemoryOidcStore implements IOidcSessionStore {
  txs = new Map<string, OidcTransactionRecord>();
  sessions = new Map<string, OidcSessionRecord>();

  async saveTransaction(tx: OidcTransactionRecord) {
    this.txs.set(tx.txIdHash, tx);
  }
  async consumeTransaction(txIdHash: string) {
    const found = this.txs.get(txIdHash) ?? null;
    if (found) this.txs.delete(txIdHash);
    return found;
  }
  async createSession(session: OidcSessionRecord) {
    this.sessions.set(session.sessionIdHash, session);
  }
  async getActiveSession(sessionIdHash: string, nowIso: string) {
    const s = this.sessions.get(sessionIdHash);
    if (!s || s.revokedAtIso || s.expiresAtIso <= nowIso || s.idleExpiresAtIso <= nowIso) return null;
    return s;
  }
  async touchIdle(sessionIdHash: string, newIdleIso: string) {
    const s = this.sessions.get(sessionIdHash);
    if (s) s.idleExpiresAtIso = newIdleIso;
  }
  async rotateSessionTokens(sessionIdHash: string, expectedVersion: number, newEncrypted: OidcSessionRecord['encryptedTokens'], newExpiresIso: string, newIdleIso: string) {
    const s = this.sessions.get(sessionIdHash);
    if (!s || s.version !== expectedVersion || s.revokedAtIso) return false;
    s.encryptedTokens = newEncrypted;
    s.version += 1;
    s.expiresAtIso = newExpiresIso;
    s.idleExpiresAtIso = newIdleIso;
    return true;
  }
  async revokeSession(sessionIdHash: string, nowIso: string) {
    const s = this.sessions.get(sessionIdHash);
    if (s) s.revokedAtIso = nowIso;
  }
  async revokeByIdentitySid(identitySid: string, nowIso: string) {
    for (const s of this.sessions.values()) {
      if (s.identitySid === identitySid) s.revokedAtIso = nowIso;
    }
  }
}

function signEs256Jwt(
  claims: Record<string, unknown>,
  privateKey: crypto.KeyObject,
  kid = 'k1',
  alg = 'ES256'
): string {
  const header = Buffer.from(JSON.stringify({ alg, typ: 'JWT', kid })).toString('base64url');
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const sig = crypto.sign('sha256', Buffer.from(`${header}.${payload}`), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `${header}.${payload}.${sig.toString('base64url')}`;
}

function mockRes() {
  const headers: Record<string, string | string[]> = {};
  const state = { statusCode: 200, jsonBody: null as unknown, redirectLocation: '' };
  const res = {
    setHeader(name: string, val: string | string[]) {
      headers[name.toLowerCase()] = val;
    },
    status(code: number) {
      state.statusCode = code;
      return res;
    },
    json(body: unknown) {
      state.jsonBody = body;
      return res;
    },
    writeHead(code: number, h?: Record<string, string>) {
      state.statusCode = code;
      if (h?.Location) state.redirectLocation = h.Location;
      return res;
    },
    end() {
      return res;
    },
  };
  return { res: res as never, headers, state };
}

test('T08: sanitizeReturnTo blocks open redirects and preserves safe paths', () => {
  assert.equal(sanitizeReturnTo('/admin/projects?tab=1'), '/admin/projects?tab=1');
  assert.equal(sanitizeReturnTo('https://evil.example/steal'), '/admin');
  assert.equal(sanitizeReturnTo('//evil.example/steal'), '/admin');
  assert.equal(sanitizeReturnTo('/\\evil.example'), '/admin');
});

test('T03/T04/T05/T18: OIDC login, PKCE S256 callback, encrypted session, replay rejection & logout', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' }) as JwkSet['keys'][number];
  jwk.kid = 'k1';
  const jwks: JwkSet = { keys: [jwk] };

  const store = new InMemoryOidcStore();
  const cipher = new TokenCipher('v1', crypto.randomBytes(32).toString('base64'));

  // 1. Login generates PKCE + tx cookie
  const loginRes = mockRes();
  await handleOidcLogin(
    { headers: { host: 'console.yesode.com' }, query: { returnTo: '/admin/observatory' } } as never,
    loginRes.res,
    { store, cipher }
  );
  assert.equal(loginRes.state.statusCode, 302);
  const authUrl = new URL(loginRes.state.redirectLocation);
  assert.equal(authUrl.searchParams.get('code_challenge_method'), 'S256');
  const stateParam = authUrl.searchParams.get('state')!;
  const nonceParam = authUrl.searchParams.get('nonce')!;
  const txCookie = String(loginRes.headers['set-cookie']).split(';')[0];

  const txRecord = [...store.txs.values()][0]!;
  assert.equal(authUrl.searchParams.get('code_challenge'), computeS256Challenge(txRecord.codeVerifier));

  // 2. Callback exchanges code and sets __Host-yesode_console_session
  const nowSec = Math.floor(Date.now() / 1000);
  const validIdToken = signEs256Jwt(
    {
      iss: 'https://admin-id.yesode.com',
      sub: 'admin-uuid-1',
      aud: 'yesode-console-bff',
      exp: nowSec + 300,
      nonce: nonceParam,
      realm: 'admin',
      amr: ['hwk'],
      sid: 'sid-1',
      email: 'filipe@yesode.com',
    },
    privateKey
  );

  const mockFetch = async () =>
    new Response(
      JSON.stringify({
        access_token: 'opaque-access-1',
        refresh_token: 'refresh-1',
        id_token: validIdToken,
        scope: 'openid profile email console.access',
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );

  const cbRes = mockRes();
  await handleOidcCallback(
    {
      headers: { host: 'console.yesode.com', cookie: txCookie },
      query: { code: 'auth-code-1', state: stateParam },
    } as never,
    cbRes.res,
    { store, cipher, fetchImpl: mockFetch as typeof fetch, jwksOverride: jwks }
  );
  assert.equal(cbRes.state.statusCode, 302);
  assert.equal(cbRes.state.redirectLocation, '/admin/observatory');

  const setCookies = cbRes.headers['set-cookie'] as string[];
  const sessionCookie = setCookies.find((c) => c.startsWith('__Host-yesode_console_session='))!;
  assert.ok(sessionCookie.includes('HttpOnly'));
  assert.ok(sessionCookie.includes('Secure'));
  assert.ok(!sessionCookie.includes('Domain='));
  const sessionCookiePair = sessionCookie.split(';')[0];

  // 3. Callback replay rejected (401)
  const replayRes = mockRes();
  await handleOidcCallback(
    {
      headers: { host: 'console.yesode.com', cookie: txCookie },
      query: { code: 'auth-code-1', state: stateParam },
    } as never,
    replayRes.res,
    { store, cipher, fetchImpl: mockFetch as typeof fetch, jwksOverride: jwks }
  );
  assert.equal(replayRes.state.statusCode, 401);

  // 4. Logout revokes session
  const logoutRes = mockRes();
  await handleOidcLogout(
    {
      method: 'POST',
      headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com', cookie: sessionCookiePair },
    } as never,
    logoutRes.res,
    { store, cipher }
  );
  assert.equal(logoutRes.state.statusCode, 200);

  process.env.YESODE_OIDC_ENABLED = 'true';
  const afterLogoutRes = mockRes();
  await handleOidcSession(
    { headers: { host: 'console.yesode.com', cookie: sessionCookiePair } } as never,
    afterLogoutRes.res,
    { store, cipher }
  );
  assert.equal((afterLogoutRes.state.jsonBody as { authenticated: boolean }).authenticated, false);
});

test('T05/T13: Gateway internal JWT verifier enforces realm=admin, amr=hwk, audience and scope', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' }) as JwkSet['keys'][number];
  jwk.kid = 'k1';
  const jwks: JwkSet = { keys: [jwk] };
  const nowSec = Math.floor(Date.now() / 1000);

  const validJwt = signEs256Jwt(
    {
      iss: 'https://admin-id.yesode.com',
      sub: 'admin-1',
      aud: 'yesode-console-api',
      exp: nowSec + 60,
      realm: 'admin',
      amr: ['hwk'],
      scope: 'console.access console.observatory.read',
    },
    privateKey
  );
  const verified = await verifyGatewayInternalRequest(
    { headers: { authorization: `Bearer ${validJwt}` } } as never,
    'console.observatory.read',
    jwks
  );
  assert.equal(verified.sub, 'admin-1');

  await assert.rejects(() =>
    verifyGatewayInternalRequest(
      { headers: { authorization: `Bearer ${validJwt}` } } as never,
      'console.crm.manage',
      jwks
    )
  );

  const custJwt = signEs256Jwt(
    {
      iss: 'https://admin-id.yesode.com',
      sub: 'cust-1',
      aud: 'yesode-console-api',
      exp: nowSec + 60,
      realm: 'customer',
      amr: ['hwk'],
      scope: 'console.access',
    },
    privateKey
  );
  await assert.rejects(() => verifySignedJwt(custJwt, jwks, 'https://admin-id.yesode.com', 'yesode-console-api', { requireAdminPasskey: true }));
});

test('T19: Legacy login action returns 410 OIDC_ONLY_MODE when YESODE_OIDC_ENABLED=true', async () => {
  process.env.YESODE_OIDC_ENABLED = 'true';
  const res = mockRes();
  await handleAdmin(
    {
      method: 'POST',
      headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
      query: { action: 'login' },
      body: {},
    } as never,
    res.res
  );
  assert.equal(res.state.statusCode, 410);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import type { IncomingMessage } from 'http';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { AdminCookieSessionManager } from '../../apps/console/src/observatory/infrastructure/security/AdminCookieSessionManager.ts';
import { AdminHostGuard } from '../../apps/console/src/security/AdminHostGuard.ts';
import { InMemoryObservatoryStorageAdapter } from '../../apps/console/src/observatory/infrastructure/db/InMemoryObservatoryStorageAdapter.ts';
import { InMemoryTelemetryBufferAdapter } from '../../apps/console/src/observatory/infrastructure/buffer/InMemoryTelemetryBufferAdapter.ts';
import { PasswordHasher } from '../../apps/console/src/observatory/infrastructure/security/PasswordHasher.ts';
import adminHandler from '../../apps/console/src/observatory/infrastructure/http/adminHandler.ts';
import cronHandler from '../../apps/console/src/observatory/infrastructure/http/cronHandler.ts';
import sendInviteHandler from '../../apps/console/src/meetings/infrastructure/http/sendInviteHandler.ts';

function createMockRes() {
  const headers = new Map<string, string | string[]>();
  let statusCode = 200;
  let body: unknown = null;
  let ended = false;

  const res = {
    setHeader(name: string, value: string | string[]) {
      headers.set(name.toLowerCase(), value);
      return res;
    },
    getHeader(name: string) {
      return headers.get(name.toLowerCase());
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return res;
    },
    end() {
      ended = true;
      return res;
    },
  };

  return {
    res: res as unknown as VercelResponse,
    getStatus: () => statusCode,
    getBody: () => body as Record<string, unknown>,
    getHeaders: () => headers,
    isEnded: () => ended,
  };
}

test('Auth cookies: __Host-yesode_access uses Path=/ and __Secure-yesode_refresh uses Path=/api/observatory/admin without Domain', () => {
  const prevVercel = process.env.VERCEL;
  process.env.VERCEL = '1';

  try {
    const cookies = AdminCookieSessionManager.buildSetAuthCookies('access.jwt.tok', 'refresh-raw-tok');
    assert.equal(cookies.length, 2);

    const accessCookie = cookies[0];
    const refreshCookie = cookies[1];

    assert.match(accessCookie, /^__Host-yesode_access=/);
    assert.match(accessCookie, /Path=\//);
    assert.match(accessCookie, /HttpOnly/);
    assert.match(accessCookie, /SameSite=Strict/);
    assert.match(accessCookie, /Secure/);
    assert.doesNotMatch(accessCookie, /Domain=/i);

    assert.match(refreshCookie, /^__Secure-yesode_refresh=/);
    assert.match(refreshCookie, /Path=\/api\/observatory\/admin/);
    assert.match(refreshCookie, /HttpOnly/);
    assert.match(refreshCookie, /SameSite=Strict/);
    assert.match(refreshCookie, /Secure/);
    assert.doesNotMatch(refreshCookie, /Domain=/i);

    for (const c of cookies) {
      if (c.startsWith('__Host-')) {
        assert.match(c, /Path=\/(;|$)/, '__Host- cookies must always use Path=/');
      }
    }

    const cleared = AdminCookieSessionManager.buildClearAuthCookies();
    assert.ok(cleared.some((c) => c.startsWith('__Host-yesode_access=;') && c.includes('Max-Age=0')));
    assert.ok(cleared.some((c) => c.startsWith('yesode_access=;') && c.includes('Max-Age=0')));
    assert.ok(
      cleared.some(
        (c) =>
          c.startsWith('__Secure-yesode_refresh=;') &&
          c.includes('Path=/api/observatory/admin') &&
          c.includes('Max-Age=0')
      )
    );
    assert.ok(
      cleared.some(
        (c) =>
          c.startsWith('yesode_refresh=;') &&
          c.includes('Path=/api/observatory/admin') &&
          c.includes('Max-Age=0')
      )
    );
    assert.ok(
      cleared.some(
        (c) =>
          c.startsWith('__Host-yesode_refresh=;') &&
          c.includes('Path=/') &&
          c.includes('Max-Age=0')
      )
    );
    assert.ok(
      cleared.some(
        (c) =>
          c.startsWith('__Host-yesode_refresh=;') &&
          c.includes('Path=/api/observatory/admin') &&
          c.includes('Max-Age=0')
      )
    );
    assert.ok(cleared.some((c) => c.startsWith('__Host-yesode_admin_session=;') && c.includes('Max-Age=0')));
    assert.ok(cleared.some((c) => c.startsWith('yesode_admin_session=;') && c.includes('Max-Age=0')));

    const req = {
      headers: { cookie: '__Secure-yesode_refresh=tok_123; __Host-yesode_access=acc_456' },
    } as unknown as IncomingMessage;
    assert.equal(AdminCookieSessionManager.getRefreshTokenFromRequest(req), 'tok_123');
  } finally {
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
  }
});

test('Refresh token rotation: rotates valid token, detects reuse, and revokes entire token family', async () => {
  const prevSecret = process.env.OBSERVATORY_SESSION_SECRET;
  process.env.OBSERVATORY_SESSION_SECRET = 'test-session-secret-min-32-chars-ok';

  try {
    const storage = new InMemoryObservatoryStorageAdapter();
    const buffer = new InMemoryTelemetryBufferAdapter();
    const admin = await storage.createAdminUser({
      username: 'console_admin',
      email: 'admin@yesode.com',
      passwordHash: PasswordHasher.hashPassword('StrongAdminPass!2026'),
    });

    const pair1 = await AdminCookieSessionManager.createAuthSessionPair(admin, storage, buffer);
    assert.ok(pair1.accessToken);
    assert.ok(pair1.refreshToken);

    // 1. Successful rotation
    const rotated = await AdminCookieSessionManager.rotateRefreshSession(
      pair1.refreshToken,
      storage,
      buffer
    );
    assert.equal(rotated.ok, true);
    if (!rotated.ok) return;
    assert.notEqual(rotated.refreshToken, pair1.refreshToken);

    // 2. Reuse of old refresh token triggers reuse_detected and revokes family
    const replay = await AdminCookieSessionManager.rotateRefreshSession(
      pair1.refreshToken,
      storage,
      buffer
    );
    assert.equal(replay.ok, false);
    if (!replay.ok) {
      assert.equal(replay.reason, 'reuse_detected');
    }

    // 3. Even the newer token in the same family is now revoked
    const afterRevoke = await AdminCookieSessionManager.rotateRefreshSession(
      rotated.refreshToken,
      storage,
      buffer
    );
    assert.equal(afterRevoke.ok, false);
    if (!afterRevoke.ok) {
      assert.equal(afterRevoke.reason, 'revoked');
    }
  } finally {
    if (prevSecret === undefined) delete process.env.OBSERVATORY_SESSION_SECRET;
    else process.env.OBSERVATORY_SESSION_SECRET = prevSecret;
  }
});

test('Preview environment protection: blocks admin, cron, and invite endpoints by default when VERCEL_ENV=preview', async () => {
  const prevEnv = process.env.VERCEL_ENV;
  const prevAllowPreview = process.env.ALLOW_PREVIEW_ADMIN;
  process.env.VERCEL_ENV = 'preview';
  delete process.env.ALLOW_PREVIEW_ADMIN;

  try {
    const adminRes = createMockRes();
    await adminHandler(
      {
        method: 'GET',
        headers: { host: 'yesode-git-preview.vercel.app' },
        query: { route: 'admin', action: 'session' },
      } as unknown as VercelRequest,
      adminRes.res
    );
    assert.equal(adminRes.getStatus(), 403);

    const cronRes = createMockRes();
    await cronHandler(
      {
        method: 'POST',
        headers: { host: 'yesode-git-preview.vercel.app' },
        query: { route: 'cron' },
      } as unknown as VercelRequest,
      cronRes.res
    );
    assert.equal(cronRes.getStatus(), 403);

    const inviteRes = createMockRes();
    await sendInviteHandler(
      {
        method: 'POST',
        headers: { host: 'yesode-git-preview.vercel.app', origin: 'https://yesode.com' },
        body: {},
        query: {},
      } as unknown as VercelRequest,
      inviteRes.res
    );
    assert.equal(inviteRes.getStatus(), 403);
  } finally {
    if (prevEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prevEnv;
    if (prevAllowPreview === undefined) delete process.env.ALLOW_PREVIEW_ADMIN;
    else process.env.ALLOW_PREVIEW_ADMIN = prevAllowPreview;
  }
});

test('AdminHostGuard: preserves transition admin hosts by default and enforces console.yesode.com when OBSERVATORY_ENFORCE_CONSOLE_HOST=true', async () => {
  const prevEnv = process.env.VERCEL_ENV;
  const prevEnforce = process.env.OBSERVATORY_ENFORCE_CONSOLE_HOST;
  const prevCronSecret = process.env.OBSERVATORY_CRON_SECRET;

  process.env.VERCEL_ENV = 'production';
  process.env.OBSERVATORY_CRON_SECRET = 'cron-test-secret-ok';

  try {
    // 1. Transition mode (default): yesode.com and admin.yesode.com remain allowed; labs.yesode.com is blocked
    delete process.env.OBSERVATORY_ENFORCE_CONSOLE_HOST;
    assert.equal(
      AdminHostGuard.isAllowed({ headers: { host: 'yesode.com' } } as IncomingMessage),
      true
    );
    assert.equal(
      AdminHostGuard.isAllowed({ headers: { host: 'admin.yesode.com' } } as IncomingMessage),
      true
    );
    assert.equal(
      AdminHostGuard.isAllowed({ headers: { host: 'console.yesode.com' } } as IncomingMessage),
      true
    );
    assert.equal(
      AdminHostGuard.isAllowed({ headers: { host: 'labs.yesode.com' } } as IncomingMessage),
      false
    );

    // 2. Strict Console mode: only console.yesode.com is allowed
    process.env.OBSERVATORY_ENFORCE_CONSOLE_HOST = 'true';
    assert.equal(
      AdminHostGuard.isAllowed({ headers: { host: 'console.yesode.com' } } as IncomingMessage),
      true
    );
    assert.equal(
      AdminHostGuard.isAllowed({ headers: { host: 'yesode.com' } } as IncomingMessage),
      false
    );
    assert.equal(
      AdminHostGuard.isAllowed({ headers: { host: 'admin.yesode.com' } } as IncomingMessage),
      false
    );

    // 3. adminHandler blocks route=admin on yesode.com in strict mode
    const adminBlocked = createMockRes();
    await adminHandler(
      {
        method: 'GET',
        headers: { host: 'yesode.com' },
        query: { route: 'admin', action: 'overview' },
      } as unknown as VercelRequest,
      adminBlocked.res
    );
    assert.equal(adminBlocked.getStatus(), 403);

    // 4. cronHandler allows cron exception (checked by cron secret -> 401 without valid Bearer, never 403 host block)
    const cronCheck = createMockRes();
    await cronHandler(
      {
        method: 'POST',
        headers: { host: 'yesode.com', authorization: 'Bearer wrong-secret' },
        query: { route: 'cron' },
      } as unknown as VercelRequest,
      cronCheck.res
    );
    assert.equal(cronCheck.getStatus(), 401);

    // 5. sendInviteHandler blocks yesode.com in strict mode
    const inviteBlocked = createMockRes();
    await sendInviteHandler(
      {
        method: 'POST',
        headers: { host: 'yesode.com', origin: 'https://yesode.com' },
        body: {},
        query: {},
      } as unknown as VercelRequest,
      inviteBlocked.res
    );
    assert.equal(inviteBlocked.getStatus(), 403);
  } finally {
    if (prevEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prevEnv;
    if (prevEnforce === undefined) delete process.env.OBSERVATORY_ENFORCE_CONSOLE_HOST;
    else process.env.OBSERVATORY_ENFORCE_CONSOLE_HOST = prevEnforce;
    if (prevCronSecret === undefined) delete process.env.OBSERVATORY_CRON_SECRET;
    else process.env.OBSERVATORY_CRON_SECRET = prevCronSecret;
  }
});

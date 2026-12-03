import test from 'node:test';
import assert from 'node:assert/strict';
import type { IncomingMessage } from 'http';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { AdminCookieSessionManager } from '../../src/modules/observatory/infrastructure/security/AdminCookieSessionManager.ts';
import { AdminHostGuard } from '../../src/modules/security/infrastructure/AdminHostGuard.ts';
import opsHandler from '../../src/modules/observatory/infrastructure/http/opsHandler.ts';
import sendInviteHandler from '../../src/modules/meetings/infrastructure/http/sendInviteHandler.ts';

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
          c.startsWith('__Host-yesode_refresh=;') &&
          c.includes('Path=/') &&
          c.includes('Max-Age=0')
      )
    );

    const req = {
      headers: { cookie: '__Secure-yesode_refresh=tok_123; __Host-yesode_access=acc_456' },
    } as unknown as IncomingMessage;
    assert.equal(AdminCookieSessionManager.getRefreshTokenFromRequest(req), 'tok_123');
  } finally {
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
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

    // 3. opsHandler blocks route=admin on yesode.com in strict mode
    const adminBlocked = createMockRes();
    await opsHandler(
      {
        method: 'GET',
        headers: { host: 'yesode.com' },
        query: { route: 'admin', action: 'overview' },
      } as unknown as VercelRequest,
      adminBlocked.res
    );
    assert.equal(adminBlocked.getStatus(), 403);

    // 4. opsHandler allows route=cron exception (checked by cron secret -> 401 without valid Bearer, never 403 host block)
    const cronCheck = createMockRes();
    await opsHandler(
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

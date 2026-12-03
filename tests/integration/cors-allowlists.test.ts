import test from 'node:test';
import assert from 'node:assert/strict';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import collectHandler from '../../src/modules/observatory/infrastructure/http/collectHandler.ts';
import leadsHandler from '../../src/modules/leads/infrastructure/http/leadsHandler.ts';
import sendInviteHandler from '../../src/modules/meetings/infrastructure/http/sendInviteHandler.ts';
import mediaInfoHandler from '../../src/modules/free-tools/media-downloader/infrastructure/http/mediaInfoHandler.ts';
import mediaDownloadHandler from '../../src/modules/free-tools/media-downloader/infrastructure/http/mediaDownloadHandler.ts';

function createMockRes() {
  const headers = new Map<string, string | string[]>();
  let statusCode = 200;
  let body: unknown = null;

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
      return res;
    },
  };

  return {
    res: res as unknown as VercelResponse,
    getStatus: () => statusCode,
    getBody: () => body as Record<string, unknown>,
    getHeader: (k: string) => headers.get(k.toLowerCase()),
  };
}

test('CORS & service allowlist: collectHandler supports yesode-labs on labs.yesode.com and isolates yesode vs yesode-labs', async () => {
  const prevSecret = process.env.OBSERVATORY_VISITOR_SECRET;
  const prevEnv = process.env.VERCEL_ENV;
  process.env.OBSERVATORY_VISITOR_SECRET = 'test-visitor-secret-min-32-chars-ok';
  process.env.VERCEL_ENV = 'production';

  const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0';

  try {
    // 1. Issue token for yesode-labs from https://labs.yesode.com
    const tokenRes = createMockRes();
    await collectHandler(
      {
        method: 'GET',
        headers: { origin: 'https://labs.yesode.com', 'user-agent': ua },
        query: { service: 'yesode-labs' },
      } as unknown as VercelRequest,
      tokenRes.res
    );
    assert.equal(tokenRes.getStatus(), 200);
    assert.equal(tokenRes.getHeader('access-control-allow-origin'), 'https://labs.yesode.com');
    const token = String(tokenRes.getBody().token || '');
    assert.ok(token.length > 10);

    // 2. Reject yesode service when called from labs.yesode.com
    const mismatchRes = createMockRes();
    await collectHandler(
      {
        method: 'POST',
        headers: { origin: 'https://labs.yesode.com', 'user-agent': ua },
        body: { service: 'yesode', kind: 'pageview', route: '/pt', token },
        query: {},
      } as unknown as VercelRequest,
      mismatchRes.res
    );
    assert.equal(mismatchRes.getStatus(), 403);
    assert.equal(mismatchRes.getBody().reason, 'origin_service_mismatch');

    // 3. Reject unknown external origin
    const evilRes = createMockRes();
    await collectHandler(
      {
        method: 'OPTIONS',
        headers: { origin: 'https://evil.example', 'user-agent': ua },
        query: {},
      } as unknown as VercelRequest,
      evilRes.res
    );
    assert.equal(evilRes.getStatus(), 403);
    assert.equal(evilRes.getHeader('access-control-allow-origin'), undefined);
  } finally {
    if (prevSecret === undefined) delete process.env.OBSERVATORY_VISITOR_SECRET;
    else process.env.OBSERVATORY_VISITOR_SECRET = prevSecret;
    if (prevEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prevEnv;
  }
});

test('CORS allowlists: leadsHandler, mediaInfoHandler, mediaDownloadHandler, and sendInviteHandler enforce origin rules', async () => {
  const prevEnv = process.env.VERCEL_ENV;
  const prevEnforce = process.env.OBSERVATORY_ENFORCE_CONSOLE_HOST;
  process.env.VERCEL_ENV = 'production';
  process.env.OBSERVATORY_ENFORCE_CONSOLE_HOST = 'true';

  try {
    // leadsHandler allows labs.yesode.com and blocks evil.example
    const leadsOk = createMockRes();
    await leadsHandler(
      { method: 'OPTIONS', headers: { origin: 'https://labs.yesode.com' } } as unknown as VercelRequest,
      leadsOk.res
    );
    assert.equal(leadsOk.getStatus(), 200);
    assert.equal(leadsOk.getHeader('access-control-allow-origin'), 'https://labs.yesode.com');

    const leadsBlocked = createMockRes();
    await leadsHandler(
      { method: 'OPTIONS', headers: { origin: 'https://evil.example' } } as unknown as VercelRequest,
      leadsBlocked.res
    );
    assert.equal(leadsBlocked.getStatus(), 403);
    assert.equal(leadsBlocked.getHeader('access-control-allow-origin'), undefined);

    // mediaInfoHandler & mediaDownloadHandler allow labs.yesode.com and block evil.example
    const infoOk = createMockRes();
    await mediaInfoHandler(
      { method: 'OPTIONS', headers: { origin: 'https://labs.yesode.com' } } as unknown as VercelRequest,
      infoOk.res
    );
    assert.equal(infoOk.getStatus(), 200);
    assert.equal(infoOk.getHeader('access-control-allow-origin'), 'https://labs.yesode.com');

    const dlBlocked = createMockRes();
    await mediaDownloadHandler(
      { method: 'OPTIONS', headers: { origin: 'https://evil.example' } } as unknown as VercelRequest,
      dlBlocked.res
    );
    assert.equal(dlBlocked.getStatus(), 403);
    assert.equal(dlBlocked.getHeader('access-control-allow-origin'), undefined);

    // sendInviteHandler in strict mode allows console.yesode.com and blocks yesode.com
    const inviteOk = createMockRes();
    await sendInviteHandler(
      { method: 'OPTIONS', headers: { origin: 'https://console.yesode.com' } } as unknown as VercelRequest,
      inviteOk.res
    );
    assert.equal(inviteOk.getStatus(), 200);
    assert.equal(inviteOk.getHeader('access-control-allow-origin'), 'https://console.yesode.com');

    const inviteBlocked = createMockRes();
    await sendInviteHandler(
      { method: 'OPTIONS', headers: { origin: 'https://yesode.com' } } as unknown as VercelRequest,
      inviteBlocked.res
    );
    assert.equal(inviteBlocked.getStatus(), 403);
    assert.equal(inviteBlocked.getHeader('access-control-allow-origin'), undefined);
  } finally {
    if (prevEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prevEnv;
    if (prevEnforce === undefined) delete process.env.OBSERVATORY_ENFORCE_CONSOLE_HOST;
    else process.env.OBSERVATORY_ENFORCE_CONSOLE_HOST = prevEnforce;
  }
});

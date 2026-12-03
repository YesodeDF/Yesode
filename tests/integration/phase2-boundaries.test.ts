import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TARGET_ENTRIES } from '../../scripts/bundle-api.ts';
import { SERVICE_SLUGS } from '../../src/modules/observatory/domain/entities/ObservatoryTypes.ts';
import healthHandler from '../../src/modules/observatory/infrastructure/http/healthHandler.ts';

const ROOT = process.cwd();

function readAllTsFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...readAllTsFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

test('Phase 2 manifests: defines exact serverless API outputs for root, site, labs, and console', () => {
  assert.deepEqual(
    TARGET_ENTRIES.root.map((e) => e.output),
    [
      'api/health.js',
      'api/leads.js',
      'api/send-invite.js',
      'api/media-info.js',
      'api/media-download.js',
      'api/observatory/collect.js',
      'api/observatory/events.js',
      'api/observatory/ops.js',
    ],
  );

  assert.deepEqual(
    TARGET_ENTRIES.site.map((e) => e.output),
    ['apps/site/api/health.js', 'apps/site/api/leads.js'],
  );

  assert.deepEqual(
    TARGET_ENTRIES.labs.map((e) => e.output),
    ['apps/labs/api/health.js', 'apps/labs/api/media-info.js', 'apps/labs/api/media-download.js'],
  );

  assert.deepEqual(
    TARGET_ENTRIES.console.map((e) => e.output),
    [
      'apps/console/api/health.js',
      'apps/console/api/send-invite.js',
      'apps/console/api/observatory/collect.js',
      'apps/console/api/observatory/events.js',
      'apps/console/api/observatory/admin.js',
      'apps/console/api/observatory/cron.js',
    ],
  );
});

test('Phase 2 isolation: apps/site and apps/labs never import AuthContext, SecretLoginModal, or admin handlers', () => {
  const forbiddenPatterns = [
    /AuthContext/,
    /SecretLoginModal/,
    /AdminRoutes/,
    /AdminLoginPage/,
    /adminHandler/,
    /cronHandler/,
  ];

  for (const appDir of ['apps/site/src', 'apps/labs/src']) {
    const files = readAllTsFiles(path.join(ROOT, appDir));
    assert.ok(files.length > 0, `Expected TS files in ${appDir}`);
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const pattern of forbiddenPatterns) {
        assert.equal(pattern.test(content), false, `${file} must not match ${pattern}`);
      }
    }
  }
});

test('Phase 2 isolation: ObservatoryDemoPage in apps/labs is 100% client-side with zero admin/invite calls', () => {
  const demoFile = path.join(ROOT, 'apps/labs/src/ObservatoryDemoPage.tsx');
  const content = fs.readFileSync(demoFile, 'utf8');
  assert.equal(/\/api\/observatory\/admin/.test(content), false);
  assert.equal(/\/api\/send-invite/.test(content), false);
  assert.equal(/useAuth/.test(content), false);
});

test('Phase 2 telemetry: registers yesode-labs and yesode-console in SERVICE_SLUGS and collectHandler', () => {
  assert.ok(SERVICE_SLUGS.includes('yesode'));
  assert.ok(SERVICE_SLUGS.includes('yesode-labs'));
  assert.ok(SERVICE_SLUGS.includes('yesode-console'));

  const collectSrc = fs.readFileSync(
    path.join(ROOT, 'src/modules/observatory/infrastructure/http/collectHandler.ts'),
    'utf8',
  );
  assert.ok(collectSrc.includes('https://console.yesode.com'));
  assert.ok(collectSrc.includes("'yesode-console'"));
});

test('Phase 2 healthHandler: reports YESODE_APP_SURFACE from liveness probe', async () => {
  const prev = process.env.YESODE_APP_SURFACE;
  try {
    process.env.YESODE_APP_SURFACE = 'yesode-labs';
    let statusCode = 0;
    let payload: Record<string, unknown> = {};
    const res = {
      setHeader: () => res,
      status(code: number) {
        statusCode = code;
        return res;
      },
      json(data: Record<string, unknown>) {
        payload = data;
        return res;
      },
    };
    await healthHandler({ method: 'GET', headers: {}, query: {} } as never, res as never);
    assert.equal(statusCode, 200);
    assert.equal(payload.status, 'ok');
    assert.equal(payload.service, 'yesode-labs');
  } finally {
    if (prev === undefined) delete process.env.YESODE_APP_SURFACE;
    else process.env.YESODE_APP_SURFACE = prev;
  }
});

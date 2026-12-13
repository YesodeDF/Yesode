import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { AuthorizationGuard } from '../../apps/console/src/security/AuthorizationGuard.ts';
import { isPortalCsrfSafe } from '../../apps/portal/src/security/PortalAuthGuard.ts';
import type { InternalSqlRunner } from '../../apps/console/src/internal-os/InternalOsDb.ts';

function createPgliteRunner(db: PGlite): InternalSqlRunner {
  return {
    async query(sql: string, params: unknown[] = []) {
      const result = await db.query(sql, params);
      return result.rows as Record<string, unknown>[];
    },
  };
}

test('AuthorizationGuard.resolveUserRole never auto-promotes to owner on empty table and bootstrapOwner is atomic', async () => {
  const db = new PGlite();
  await db.exec(`
    CREATE SCHEMA IF NOT EXISTS internal_os;
    CREATE TABLE public.observatory_admin_users (
      id SERIAL PRIMARY KEY,
      username TEXT NOT NULL,
      email TEXT,
      is_active BOOLEAN NOT NULL DEFAULT TRUE
    );
    CREATE TABLE internal_os.user_roles (
      admin_user_id INTEGER PRIMARY KEY REFERENCES public.observatory_admin_users(id),
      role_slug TEXT NOT NULL,
      assigned_by INTEGER,
      assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    INSERT INTO public.observatory_admin_users (username, email, is_active) VALUES
      ('admin1', 'admin1@yesode.com', TRUE),
      ('admin2', 'admin2@yesode.com', TRUE),
      ('inactive', 'inactive@yesode.com', FALSE);
  `);

  const sql = createPgliteRunner(db);

  // Empty user_roles: must default to viewer, never auto-promote
  assert.equal(await AuthorizationGuard.resolveUserRole(sql, 1), 'viewer');
  assert.equal(await AuthorizationGuard.resolveUserRole(sql, 2), 'viewer');

  // Inactive admin cannot bootstrap owner
  const inactiveRes = await AuthorizationGuard.bootstrapOwner(sql, 3);
  assert.deepEqual(inactiveRes, { granted: false, reason: 'invalid_admin' });

  // Concurrent bootstrapOwner calls: only one can succeed
  const [r1, r2] = await Promise.all([
    AuthorizationGuard.bootstrapOwner(sql, 1),
    AuthorizationGuard.bootstrapOwner(sql, 2),
  ]);
  const grantedCount = [r1, r2].filter((r) => r.granted).length;
  assert.equal(grantedCount, 1);

  const rolesAfter = await sql.query(
    `SELECT admin_user_id, role_slug FROM internal_os.user_roles WHERE role_slug = 'owner'`
  );
  assert.equal(rolesAfter.length, 1);

  // Subsequent bootstrap must fail with owner_exists
  const r3 = await AuthorizationGuard.bootstrapOwner(sql, 2);
  assert.deepEqual(r3, { granted: false, reason: 'owner_exists' });

  await db.close();
});

test('isPortalCsrfSafe rejects arbitrary *.vercel.app, localhost in prod, and cross-site fetch metadata', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevVercelEnv = process.env.VERCEL_ENV;
  const prevVercelUrl = process.env.VERCEL_URL;
  const prevAllowed = process.env.PORTAL_ALLOWED_ORIGINS;

  try {
    process.env.NODE_ENV = 'production';
    process.env.VERCEL_ENV = 'production';
    delete process.env.VERCEL_URL;
    delete process.env.PORTAL_ALLOWED_ORIGINS;

    assert.equal(
      isPortalCsrfSafe({ host: 'portal.yesode.com', origin: 'https://portal.yesode.com' }),
      true
    );
    assert.equal(
      isPortalCsrfSafe({ host: 'portal.yesode.com', origin: 'http://portal.yesode.com' }),
      false
    );
    assert.equal(
      isPortalCsrfSafe({ host: 'evil.vercel.app', origin: 'https://evil.vercel.app' }),
      false
    );
    assert.equal(
      isPortalCsrfSafe({ host: 'localhost:5176', origin: 'http://localhost:5176' }),
      false
    );
    assert.equal(
      isPortalCsrfSafe({ host: 'portal.yesode.com', 'sec-fetch-site': 'cross-site' }),
      false
    );
    assert.equal(
      isPortalCsrfSafe({ host: 'portal.yesode.com', origin: 'not-a-valid-url' }),
      false
    );

    // Preview allows only exact VERCEL_URL / PORTAL_ALLOWED_ORIGINS, never arbitrary *.vercel.app
    process.env.VERCEL_ENV = 'preview';
    process.env.VERCEL_URL = 'yesode-portal-git-feat.vercel.app';
    assert.equal(
      isPortalCsrfSafe({
        host: 'yesode-portal-git-feat.vercel.app',
        origin: 'https://yesode-portal-git-feat.vercel.app',
      }),
      true
    );
    assert.equal(
      isPortalCsrfSafe({
        host: 'yesode-portal-git-feat.vercel.app',
        origin: 'https://attacker.vercel.app',
      }),
      false
    );

    // Non-production allows localhost
    process.env.NODE_ENV = 'test';
    delete process.env.VERCEL_ENV;
    assert.equal(
      isPortalCsrfSafe({ host: 'localhost:5176', origin: 'http://localhost:5176' }),
      true
    );
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    process.env.VERCEL_ENV = prevVercelEnv;
    if (prevVercelUrl === undefined) delete process.env.VERCEL_URL;
    else process.env.VERCEL_URL = prevVercelUrl;
    if (prevAllowed === undefined) delete process.env.PORTAL_ALLOWED_ORIGINS;
    else process.env.PORTAL_ALLOWED_ORIGINS = prevAllowed;
  }
});

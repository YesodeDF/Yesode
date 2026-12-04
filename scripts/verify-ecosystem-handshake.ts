import dotenv from 'dotenv';
import { SERVICE_SLUGS, type ServiceSlug } from '../apps/console/src/observatory/domain/entities/ObservatoryTypes.ts';
import { HmacRequestVerifier } from '../apps/console/src/observatory/infrastructure/security/HmacRequestVerifier.ts';

dotenv.config();

interface TargetService {
  slug: ServiceSlug;
  healthUrl: string;
  vercelSecretEnvName: string;
}

function resolveTargets(): TargetService[] {
  const yesodeBase = (process.env.YESODE_BASE_URL || 'https://yesode.com').trim().replace(/\/+$/, '');
  const labsBase = (process.env.LABS_BASE_URL || 'https://labs.yesode.com').trim().replace(/\/+$/, '');
  const consoleBase = (process.env.CONSOLE_BASE_URL || 'https://console.yesode.com').trim().replace(/\/+$/, '');
  const portalBase = (process.env.PORTAL_BASE_URL || 'https://portal.yesode.com').trim().replace(/\/+$/, '');
  const movenBase = (process.env.MOVEN_BASE_URL || 'https://moven-two.vercel.app').trim().replace(/\/+$/, '');
  const seeYouBase = (process.env.SEE_YOU_BASE_URL || 'https://see-you-woad.vercel.app').trim().replace(/\/+$/, '');
  const weddingBase = (process.env.WEDDING_BASE_URL || 'https://wedding-kohl-omega.vercel.app').trim().replace(/\/+$/, '');

  return [
    { slug: 'yesode', healthUrl: `${yesodeBase}/api/health`, vercelSecretEnvName: 'OBSERVATORY_HMAC_KEYS_JSON' },
    { slug: 'yesode-labs', healthUrl: `${labsBase}/api/health`, vercelSecretEnvName: 'OBSERVATORY_HMAC_KEYS_JSON' },
    { slug: 'yesode-console', healthUrl: `${consoleBase}/api/health`, vercelSecretEnvName: 'OBSERVATORY_HMAC_KEYS_JSON' },
    { slug: 'yesode-portal', healthUrl: `${portalBase}/api/health`, vercelSecretEnvName: 'OBSERVATORY_HMAC_KEYS_JSON' },
    { slug: 'moven', healthUrl: `${movenBase}/api/health`, vercelSecretEnvName: 'OBSERVATORY_SERVICE_SECRET' },
    { slug: 'see-you', healthUrl: `${seeYouBase}/api/health`, vercelSecretEnvName: 'OBSERVATORY_SERVICE_SECRET' },
    { slug: 'wedding-web', healthUrl: `${weddingBase}/api/health`, vercelSecretEnvName: 'OBSERVATORY_SERVICE_SECRET_WEB' },
    { slug: 'wedding-photos', healthUrl: `${weddingBase}/photos/api/health`, vercelSecretEnvName: 'OBSERVATORY_SERVICE_SECRET_PHOTOS' },
  ];
}

async function probeOne(target: TargetService): Promise<{ ok: boolean }> {
  const secret = HmacRequestVerifier.getServiceSecret(target.slug);
  let publicStatus = 'ERR';
  try {
    const pub = await fetch(target.healthUrl, { signal: AbortSignal.timeout(8000) });
    publicStatus = `HTTP ${pub.status}`;
  } catch (err) {
    publicStatus = err instanceof Error ? err.message : 'FETCH_ERR';
  }

  if (!secret) {
    console.log(
      `[FAIL] ${target.slug.padEnd(15)} | Liveness: ${publicStatus} | Deep Check: NO_LOCAL_SECRET (${target.vercelSecretEnvName})`
    );
    return { ok: false };
  }

  const headers = HmacRequestVerifier.signOutgoingHeaders(target.slug, secret, '');
  try {
    const res = await fetch(target.healthUrl, {
      headers: { Accept: 'application/json', ...headers },
      signal: AbortSignal.timeout(8000),
    });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok) {
      const db = (body.db as Record<string, unknown> | undefined) || {};
      const st = (body.storage as Record<string, unknown> | undefined) || {};
      console.log(
        `[OK]   ${target.slug.padEnd(15)} | Liveness: ${publicStatus} | Deep: HTTP ${res.status} (${String(body.status || 'online')}) | DB: ${String(db.status || 'n/a')} (${String(db.latencyMs ?? '-')}ms) | Storage: ${String(st.status || 'n/a')}`
      );
      return { ok: true };
    }

    const code = typeof body.code === 'string' ? ` (${body.code})` : '';
    console.log(
      `[FAIL] ${target.slug.padEnd(15)} | Liveness: ${publicStatus} | Deep: HTTP ${res.status}${code} -> Conferir ${target.vercelSecretEnvName} na Vercel`
    );
    return { ok: false };
  } catch (err) {
    console.log(
      `[FAIL] ${target.slug.padEnd(15)} | Liveness: ${publicStatus} | Deep: ${err instanceof Error ? err.message : 'NETWORK_ERR'}`
    );
    return { ok: false };
  }
}

async function main(): Promise<void> {
  const targets = resolveTargets();
  console.log(`Verificando handshake HMAC de ${SERVICE_SLUGS.length} serviços...\n`);
  const results = await Promise.all(targets.map(probeOne));

  const movenSecret = HmacRequestVerifier.getServiceSecret('moven');
  if (movenSecret) {
    const movenBase = (process.env.MOVEN_BASE_URL || 'https://moven-two.vercel.app').trim().replace(/\/+$/, '');
    const headers = HmacRequestVerifier.signOutgoingHeaders('moven', movenSecret, '');
    try {
      const r = await fetch(`${movenBase}/api/internal/analytics-rollup`, {
        headers,
        signal: AbortSignal.timeout(8000),
      });
      console.log(`\nMoven Rollup (/api/internal/analytics-rollup): HTTP ${r.status}`);
    } catch (err) {
      console.log(`\nMoven Rollup: ${err instanceof Error ? err.message : 'ERROR'}`);
    }
  }

  const okCount = results.filter((r) => r.ok).length;
  console.log(`\nResumo: ${okCount}/${targets.length} serviços autenticados com sucesso.`);
  if (okCount < targets.length) {
    process.exitCode = 1;
  }
}

main();

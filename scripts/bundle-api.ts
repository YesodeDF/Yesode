import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { build } from 'esbuild';

interface ApiEntry {
  input: string;
  output: string;
}

export type BundleTarget = 'site' | 'labs' | 'console' | 'portal' | 'all';

function resolveTarget(): BundleTarget {
  const arg = process.argv.find((a) => a.startsWith('--target='));
  const val = arg ? arg.split('=')[1] : 'all';
  if (val === 'site' || val === 'labs' || val === 'console' || val === 'portal' || val === 'all') {
    return val;
  }
  return 'all';
}

export const TARGET_ENTRIES: Record<Exclude<BundleTarget, 'all'>, ApiEntry[]> = {
  site: [
    { input: 'packages/shared/src/health/livenessHandler.ts', output: 'apps/site/api/health.js' },
    { input: 'apps/site/src/leads/infrastructure/http/leadsHandler.ts', output: 'apps/site/api/leads.js' },
  ],
  labs: [
    { input: 'apps/labs/src/observatory-demo/infrastructure/http/publicWebsiteCheckHandler.ts', output: 'apps/labs/api/website-check.js' },
    { input: 'apps/labs/src/search-intelligence/infrastructure/http/publicSearchAuditHandler.ts', output: 'apps/labs/api/search-audit.js' },
    { input: 'packages/shared/src/health/livenessHandler.ts', output: 'apps/labs/api/health.js' },
    { input: 'apps/labs/src/media-downloader/infrastructure/http/mediaInfoHandler.ts', output: 'apps/labs/api/media-info.js' },
    { input: 'apps/labs/src/media-downloader/infrastructure/http/mediaDownloadHandler.ts', output: 'apps/labs/api/media-download.js' },
  ],
  console: [
    { input: 'apps/console/src/observatory/infrastructure/http/healthHandler.ts', output: 'apps/console/api/health.js' },
    { input: 'apps/console/src/auth/bff/loginEntry.ts', output: 'apps/console/api/auth/login.js' },
    { input: 'apps/console/src/auth/bff/callbackEntry.ts', output: 'apps/console/api/auth/callback.js' },
    { input: 'apps/console/src/auth/bff/sessionEntry.ts', output: 'apps/console/api/auth/session.js' },
    { input: 'apps/console/src/auth/bff/sessionEntry.ts', output: 'apps/console/api/auth/me.js' },
    { input: 'apps/console/src/auth/bff/refreshEntry.ts', output: 'apps/console/api/auth/refresh.js' },
    { input: 'apps/console/src/auth/bff/logoutEntry.ts', output: 'apps/console/api/auth/logout.js' },
    { input: 'apps/console/src/meetings/infrastructure/http/sendInviteHandler.ts', output: 'apps/console/api/send-invite.js' },
    { input: 'apps/console/src/observatory/infrastructure/http/collectHandler.ts', output: 'apps/console/api/observatory/collect.js' },
    { input: 'apps/console/src/observatory/infrastructure/http/eventsHandler.ts', output: 'apps/console/api/observatory/events.js' },
    { input: 'apps/console/src/observatory/infrastructure/http/adminHandler.ts', output: 'apps/console/api/observatory/admin.js' },
    { input: 'apps/console/src/observatory/infrastructure/http/cronHandler.ts', output: 'apps/console/api/observatory/cron.js' },
    { input: 'apps/console/src/internal-os/internalOsHandler.ts', output: 'apps/console/api/internal/os.js' },
    { input: 'apps/console/src/crm/leadIngestHandler.ts', output: 'apps/console/api/crm/ingest-lead.js' },
    { input: 'apps/console/src/seo/infrastructure/http/seoApiHandler.ts', output: 'apps/console/api/seo.js' },
  ],
  portal: [
    { input: 'apps/portal/src/http/healthHandler.ts', output: 'apps/portal/api/health.js' },
    { input: 'apps/portal/src/http/portalAuthHandler.ts', output: 'apps/portal/api/portal/auth.js' },
    { input: 'apps/portal/src/http/portalApiHandler.ts', output: 'apps/portal/api/portal/index.js' },
  ],
};

async function main(): Promise<void> {
  const target = resolveTarget();
  const entries =
    target === 'all'
      ? [...TARGET_ENTRIES.site, ...TARGET_ENTRIES.labs, ...TARGET_ENTRIES.console, ...TARGET_ENTRIES.portal]
      : TARGET_ENTRIES[target];
  const rootDir = path.resolve(import.meta.dirname, '..');

  const bundleSharedPlugin = {
    name: 'bundle-yesode-shared',
    setup(pluginBuild: {
      onResolve: (
        opts: { filter: RegExp },
        cb: (args: { path: string }) => { path: string } | undefined,
      ) => void;
    }) {
      const sharedMap: Record<string, string> = {
        '@yesode/shared/http-security': path.resolve(rootDir, 'packages/shared/src/http-security/index.ts'),
        '@yesode/shared/app-surface': path.resolve(rootDir, 'packages/shared/src/app-surface/index.ts'),
        '@yesode/shared/health': path.resolve(rootDir, 'packages/shared/src/health/livenessHandler.ts'),
        '@yesode/shared/i18n/routes': path.resolve(rootDir, 'packages/shared/src/i18n/SiteRoutes.ts'),
        '@yesode/seo-core': path.resolve(rootDir, 'packages/seo-core/src/index.ts'),
      };
      pluginBuild.onResolve({ filter: /^@yesode\/(shared|seo-core)(\/.*)?$/ }, (args) => {
        const resolved = sharedMap[args.path];
        return resolved ? { path: resolved } : undefined;
      });
    },
  };

  for (const entry of entries) {
    const outPath = path.resolve(rootDir, entry.output);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });

    await build({
      entryPoints: [path.resolve(rootDir, entry.input)],
      outfile: outPath,
      bundle: true,
      platform: 'node',
      format: 'esm',
      target: 'node20',
      plugins: [bundleSharedPlugin],
      sourcemap: false,
      logLevel: 'silent',
      banner: {
        js: [
          '// Auto-generated by scripts/bundle-api.ts for Vercel Node ESM runtime.',
          "import { createRequire as __yesodeCreateRequire } from 'module';",
          'const require = __yesodeCreateRequire(import.meta.url);',
        ].join('\n'),
      },
    });
  }

  console.log(`[bundle-api:${target}] Bundled ${entries.length} serverless endpoint(s).`);
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  main().catch((err) => {
    console.error('[bundle-api] Failed:', err);
    process.exit(1);
  });
}

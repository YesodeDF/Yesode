import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  compressImageToWebp,
  putR2Object,
  resolveR2MediaConfigFromEnv,
} from './lib/r2Client.ts';

interface UploadTarget {
  localPath: string;
  r2Key: string;
}

const DEFAULT_MEDIA_TARGETS: UploadTarget[] = [
  { localPath: 'apps/site/public/og-cover.png', r2Key: 'site/og-cover.webp' },
  { localPath: 'apps/labs/public/og-cover.png', r2Key: 'labs/og-cover.webp' },
  { localPath: 'apps/labs/public/og-media.png', r2Key: 'labs/og-media.webp' },
  { localPath: 'apps/labs/public/og-qr.png', r2Key: 'labs/og-qr.webp' },
  { localPath: 'apps/labs/public/og-sticker.png', r2Key: 'labs/og-sticker.webp' },
];

async function collectDirectoryTargets(dirPath: string, prefix: string): Promise<UploadTarget[]> {
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  const targets: UploadTarget[] = [];
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      targets.push(...(await collectDirectoryTargets(full, `${prefix}/${entry.name}`)));
    } else if (/\.(png|jpe?g|webp)$/i.test(entry.name)) {
      const base = entry.name.replace(/\.(png|jpe?g|webp)$/i, '.webp');
      targets.push({
        localPath: full,
        r2Key: `${prefix.replace(/^\/+|\/+$/g, '')}/${base}`,
      });
    }
  }
  return targets;
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const dirArg = process.argv.find((a) => a.startsWith('--dir='))?.split('=')[1];
  const prefixArg = process.argv.find((a) => a.startsWith('--prefix='))?.split('=')[1] || 'shared';

  const targets = dirArg
    ? await collectDirectoryTargets(path.resolve(process.cwd(), dirArg), prefixArg)
    : DEFAULT_MEDIA_TARGETS.map((t) => ({
        localPath: path.resolve(process.cwd(), t.localPath),
        r2Key: t.r2Key,
      }));

  const config = resolveR2MediaConfigFromEnv();
  if (!dryRun && !config) {
    throw new Error(
      'Missing R2 credentials. Set R2_ACCOUNT_ID, R2_MEDIA_BUCKET (or R2_SEO_BUCKET), R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY in .env (or pass --dry-run to benchmark compression).',
    );
  }

  let totalOriginal = 0;
  let totalCompressed = 0;

  for (const target of targets) {
    const raw = await fs.readFile(target.localPath);
    const { buffer, originalBytes, compressedBytes } = await compressImageToWebp(raw);
    totalOriginal += originalBytes;
    totalCompressed += compressedBytes;
    const savedPct = ((1 - compressedBytes / originalBytes) * 100).toFixed(1);

    if (!dryRun && config) {
      await putR2Object(config, target.r2Key, buffer, 'image/webp');
    }

    console.log(
      `[media:upload] ${dryRun ? '(dry-run) ' : ''}${path.relative(process.cwd(), target.localPath)} -> ${target.r2Key} | ${(originalBytes / 1024).toFixed(1)} KB -> ${(compressedBytes / 1024).toFixed(1)} KB (-${savedPct}%)`,
    );
  }

  const totalSavedPct = totalOriginal > 0 ? ((1 - totalCompressed / totalOriginal) * 100).toFixed(1) : '0.0';
  console.log(
    `[media:upload] Total: ${(totalOriginal / 1024 / 1024).toFixed(2)} MB -> ${(totalCompressed / 1024 / 1024).toFixed(2)} MB (-${totalSavedPct}%)`,
  );
}

main().catch((err) => {
  console.error('[media:upload] Error:', err instanceof Error ? err.message : err);
  process.exit(1);
});

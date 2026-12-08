import 'dotenv/config';
import sharp from 'sharp';
import {
  compressImageToWebp,
  deleteR2Object,
  putR2Object,
  resolveR2MediaConfigFromEnv,
} from './lib/r2Client.ts';

async function verifyPublicObject(label: string, baseUrl: string, key: string): Promise<boolean> {
  const fullUrl = `${baseUrl.replace(/\/+$/, '')}/${key}`;
  try {
    const res = await fetch(fullUrl, { method: 'GET' });
    const ok = res.status === 200;
    console.log(`[r2:test] ${label} (${fullUrl}) -> HTTP ${res.status} ${ok ? 'OK' : 'FAIL'}`);
    return ok;
  } catch (err) {
    console.log(
      `[r2:test] ${label} (${fullUrl}) -> ERROR (${err instanceof Error ? err.message : String(err)})`,
    );
    return false;
  }
}

async function main() {
  const customDomain = (process.env.VITE_MEDIA_BASE_URL || 'https://storages2.yesode.com')
    .trim()
    .replace(/\/+$/, '');
  const devPublicUrl = (
    process.env.R2_PUBLIC_DEV_URL || 'https://pub-d98b1c97d3fa4cc584ade24734df283c.r2.dev'
  )
    .trim()
    .replace(/\/+$/, '');

  const config = resolveR2MediaConfigFromEnv();
  if (!config) {
    console.error(
      '[r2:test] Missing R2 credentials. Set R2_ACCOUNT_ID, R2_MEDIA_BUCKET, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY in .env.',
    );
    process.exit(1);
  }

  // Generate 16x16 PNG in memory, compress to WebP, PUT -> GET (Custom Domain + Dev URL) -> DELETE
  const samplePng = await sharp({
    create: {
      width: 16,
      height: 16,
      channels: 4,
      background: { r: 56, g: 189, b: 248, alpha: 1 },
    },
  })
    .png()
    .toBuffer();

  const compressed = await compressImageToWebp(samplePng);
  const testKey = `_healthcheck/r2-test-${Date.now()}.webp`;

  let allOk = true;
  try {
    await putR2Object(config, testKey, compressed.buffer, 'image/webp', 'no-store');
    console.log(
      `[r2:test] PUT ${testKey} OK (${compressed.originalBytes}B PNG -> ${compressed.compressedBytes}B WebP)`,
    );

    const customOk = await verifyPublicObject('Custom Domain', customDomain, testKey);
    const devOk =
      devPublicUrl !== customDomain
        ? await verifyPublicObject('Public Dev URL', devPublicUrl, testKey)
        : true;
    allOk = customOk && devOk;
  } finally {
    const deleted = await deleteR2Object(config, testKey).catch(() => false);
    console.log(`[r2:test] DELETE ${testKey} -> ${deleted ? 'OK' : 'FAIL'}`);
    if (!deleted) allOk = false;
  }

  if (!allOk) {
    process.exit(1);
  }
  console.log('[r2:test] ALL CHECKS PASSED.');
}

main().catch((err) => {
  console.error('[r2:test] Fatal error:', err instanceof Error ? err.message : err);
  process.exit(1);
});

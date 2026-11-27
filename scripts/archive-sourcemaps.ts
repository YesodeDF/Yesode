import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const ARCHIVE_ROOT = path.resolve(process.cwd(), '.observatory-sourcemaps');

function resolveReleaseId(): string {
  const fromEnv = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || '').trim();
  if (fromEnv) return fromEnv.slice(0, 12);
  try {
    return execSync('git rev-parse --short=12 HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return `local-${Date.now()}`;
  }
}

function collectMapFiles(dir: string, acc: string[] = []): string[] {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectMapFiles(full, acc);
    } else if (entry.isFile() && entry.name.endsWith('.map')) {
      acc.push(full);
    }
  }
  return acc;
}

function main(): void {
  if (!fs.existsSync(DIST_DIR)) return;

  const maps = collectMapFiles(DIST_DIR);
  if (maps.length === 0) {
    console.log('[archive-sourcemaps] No .map files found in dist/.');
    return;
  }

  const releaseId = resolveReleaseId();
  const targetReleaseDir = path.join(ARCHIVE_ROOT, releaseId);
  fs.mkdirSync(targetReleaseDir, { recursive: true });

  for (const mapPath of maps) {
    const rel = path.relative(DIST_DIR, mapPath);
    const dest = path.join(targetReleaseDir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.renameSync(mapPath, dest);
  }

  console.log(
    `[archive-sourcemaps] Archived ${maps.length} hidden source map(s) to .observatory-sourcemaps/${releaseId} and removed them from public dist/.`
  );
}

main();

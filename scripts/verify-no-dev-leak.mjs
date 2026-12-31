import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const targets = [
  path.join(root, 'apps', 'mail', 'dist'),
  path.join(root, 'apps', 'mail', 'api'),
  path.join(root, 'apps', 'mail', 'server'),
  path.join(root, 'apps', 'mail', 'Dockerfile'),
];
const forbidden = ['yesode.test', 'YESODE_DEV_STACK', 'MAIL_DEV_BRIDGE_SECRET', 'MAIL_DEV_BFF_ORIGIN', 'dev-inbox'];
const violations = [];

function scanFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  for (const needle of forbidden) {
    if (content.includes(needle)) {
      violations.push(`${path.relative(root, filePath)} contains forbidden dev marker: ${needle}`);
    }
  }
}

function walk(target) {
  if (!fs.existsSync(target)) return;
  const stat = fs.statSync(target);
  if (stat.isFile()) {
    scanFile(target);
    return;
  }
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    walk(path.join(target, entry.name));
  }
}

for (const t of targets) walk(t);

if (violations.length > 0) {
  console.error('DEV LEAK CHECK FAILED:');
  for (const v of violations) console.error('  -', v);
  process.exit(1);
}
console.log('verify-no-dev-leak: PASS (zero dev markers in production mail artifacts)');

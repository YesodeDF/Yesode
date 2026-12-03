import type { VercelRequest, VercelResponse } from '@vercel/node';

const PUBLIC_PROD_ORIGINS = [
  'https://yesode.com',
  'https://yesode.com.br',
  'https://labs.yesode.com',
];

const DEV_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
  'http://localhost:3000',
  'http://localhost:3001',
  'http://labs.localhost:5173',
  'http://console.localhost:5173',
];

export function resolveAllowedPublicOrigins(): Set<string> {
  const allowed = new Set(PUBLIC_PROD_ORIGINS);
  for (const extra of [process.env.YESODE_BASE_URL, process.env.LABS_BASE_URL]) {
    const clean = (extra || '').trim().replace(/\/+$/, '');
    if (clean) allowed.add(clean);
  }
  if (process.env.VERCEL_ENV !== 'production') {
    for (const dev of DEV_ORIGINS) allowed.add(dev);
  }
  return allowed;
}

export function applyPublicCors(
  req: VercelRequest,
  res: VercelResponse,
  methods: string,
  headers = 'Content-Type, X-Client-Timestamp, X-Requested-With'
): { origin: string; originAllowed: boolean } {
  const origin = String(req.headers.origin || '').trim().replace(/\/+$/, '');
  const allowed = resolveAllowedPublicOrigins();
  const originAllowed = !origin || allowed.has(origin);

  res.setHeader('Vary', 'Origin');
  if (origin && allowed.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader('Access-Control-Allow-Headers', headers);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');

  return { origin, originAllowed };
}

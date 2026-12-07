import { matchesPathPattern } from './RoutePolicyResolver.ts';

export type QueryParamMode = 'strip_tracking' | 'ignore_all' | 'allow_specific';

export interface UrlDiscoveryConfig {
  allowedOrigin: string;
  allowPathPatterns?: string[];
  denyPathPatterns?: string[];
  queryParamMode?: QueryParamMode;
  allowedQueryParams?: string[];
  maxResponseBytes?: number;
  allowedContentTypes?: string[];
}

const DEFAULT_TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'ref',
  '_hsenc',
  '_hsmi',
]);

const DEFAULT_DENY_PATTERNS = [
  '/assets/*',
  '/_next/*',
  '/static/*',
  '/*.png',
  '/*.jpg',
  '/*.jpeg',
  '/*.webp',
  '/*.svg',
  '/*.gif',
  '/*.ico',
  '/*.css',
  '/*.js',
  '/*.woff',
  '/*.woff2',
  '/*.pdf',
  '/*.zip',
];

export const DEFAULT_MAX_RESPONSE_BYTES = 5 * 1024 * 1024; // 5 MB
export const DEFAULT_ALLOWED_CONTENT_TYPES = ['text/html', 'application/xhtml+xml'];

export function normalizeCrawlUrl(rawUrl: string, config: UrlDiscoveryConfig): string | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl, config.allowedOrigin);
  } catch {
    return null;
  }

  const originUrl = new URL(config.allowedOrigin);
  if (parsed.origin !== originUrl.origin) {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  parsed.hash = '';
  parsed.username = '';
  parsed.password = '';

  // Normalize trailing slash (keep '/' for root, strip trailing slash elsewhere)
  if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
    parsed.pathname = parsed.pathname.slice(0, -1);
  }

  const denyPatterns = config.denyPathPatterns ?? DEFAULT_DENY_PATTERNS;
  if (denyPatterns.some((pattern) => matchesPathPattern(parsed.pathname, pattern))) {
    return null;
  }

  if (config.allowPathPatterns && config.allowPathPatterns.length > 0) {
    const allowed = config.allowPathPatterns.some((p) => matchesPathPattern(parsed.pathname, p));
    if (!allowed) return null;
  }

  const mode = config.queryParamMode ?? 'strip_tracking';
  if (mode === 'ignore_all') {
    parsed.search = '';
  } else if (mode === 'allow_specific') {
    const allowedSet = new Set((config.allowedQueryParams ?? []).map((p) => p.toLowerCase()));
    const kept = [...parsed.searchParams.entries()]
      .filter(([k]) => allowedSet.has(k.toLowerCase()))
      .sort(([a], [b]) => a.localeCompare(b));
    parsed.search = '';
    for (const [k, v] of kept) parsed.searchParams.append(k, v);
  } else {
    const kept = [...parsed.searchParams.entries()]
      .filter(([k]) => !DEFAULT_TRACKING_PARAMS.has(k.toLowerCase()))
      .sort(([a], [b]) => a.localeCompare(b));
    parsed.search = '';
    for (const [k, v] of kept) parsed.searchParams.append(k, v);
  }

  return parsed.toString();
}

export function isAllowedHtmlContentType(
  contentTypeHeader: string | undefined,
  allowedTypes = DEFAULT_ALLOWED_CONTENT_TYPES,
): boolean {
  if (!contentTypeHeader) return false;
  const mime = contentTypeHeader.split(';')[0].trim().toLowerCase();
  return allowedTypes.includes(mime);
}

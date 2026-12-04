import type { IncomingMessage } from 'http';

const STRICT_CONSOLE_HOSTS = new Set(['console.yesode.com']);

const TRANSITION_ALLOWED_HOSTS = new Set([
  'console.yesode.com',
  'admin.yesode.com',
  'yesode.com',
  'www.yesode.com',
  'yesode.com.br',
  'www.yesode.com.br',
]);

function normalizeHost(raw: string): string {
  const first = raw.split(',')[0]?.trim().toLowerCase() || '';
  if (!first) return '';
  // Strip optional port suffix (e.g. localhost:3000) while preserving hostname
  return first.replace(/:\d+$/, '');
}

function getExtraAllowedHosts(): string[] {
  return (process.env.ADMIN_ALLOWED_HOSTS || '')
    .split(',')
    .map((h) => normalizeHost(h))
    .filter(Boolean);
}

export class AdminHostGuard {
  public static extractHost(req: IncomingMessage): string {
    const rawHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    return normalizeHost(rawHeader);
  }

  public static isStrictModeEnabled(): boolean {
    return process.env.OBSERVATORY_ENFORCE_CONSOLE_HOST === 'true';
  }

  public static isPreviewBlocked(): boolean {
    return (
      process.env.VERCEL_ENV === 'preview' &&
      process.env.ALLOW_PREVIEW_ADMIN !== 'true'
    );
  }

  public static isAllowed(req: IncomingMessage): boolean {
    if (AdminHostGuard.isPreviewBlocked()) {
      return false;
    }

    if (process.env.VERCEL_ENV !== 'production') {
      return true;
    }

    const host = AdminHostGuard.extractHost(req);
    if (!host) {
      return false;
    }

    const extraHosts = getExtraAllowedHosts();
    if (extraHosts.includes(host)) {
      return true;
    }

    if (AdminHostGuard.isStrictModeEnabled()) {
      return STRICT_CONSOLE_HOSTS.has(host);
    }

    return TRANSITION_ALLOWED_HOSTS.has(host);
  }

  public static isCsrfSafe(req: IncomingMessage & { method?: string }): boolean {
    const method = String(req.method || 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return true;
    }

    const fetchSite = String(req.headers['sec-fetch-site'] || '').trim().toLowerCase();
    if (fetchSite === 'cross-site') {
      return false;
    }

    const originHeader = String(req.headers.origin || '').trim();
    if (originHeader) {
      try {
        const originHost = normalizeHost(new URL(originHeader).host);
        const requestHost = AdminHostGuard.extractHost(req);
        if (requestHost && originHost !== requestHost) {
          return false;
        }
        if (process.env.VERCEL_ENV === 'production' && !TRANSITION_ALLOWED_HOSTS.has(originHost)) {
          const extra = getExtraAllowedHosts();
          if (!extra.includes(originHost)) {
            return false;
          }
        }
      } catch {
        return false;
      }
    }

    return true;
  }
}

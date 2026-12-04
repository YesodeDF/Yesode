interface BrowserErrorReport {
  name?: string;
  message: string;
  stack?: string | null;
  severity?: 'info' | 'warning' | 'error';
  diagnosticCode?: string;
}

export interface YesodeReferralContext {
  utm_source: string;
  utm_medium: string;
  utm_campaign?: string;
  ref?: string;
  landingRoute: string;
  landedAt: string;
}

export type ObservatoryTelemetryService = 'yesode' | 'yesode-labs' | 'yesode-portal';

export interface ObservatoryClientOptions {
  service?: ObservatoryTelemetryService;
  collectUrl?: string;
}

const DEFAULT_COLLECT_URL =
  import.meta.env.VITE_OBSERVATORY_COLLECT_URL ||
  'https://console.yesode.com/api/observatory/collect';
const ENABLED = import.meta.env.VITE_OBSERVATORY_ENABLED !== 'false';
const REFERRAL_STORAGE_KEY = 'yesode_referral_ctx';

let activeService: ObservatoryTelemetryService = 'yesode';
let activeCollectUrl: string = DEFAULT_COLLECT_URL;

function getTokenStorageKey(): string {
  return `yesode_obs_ct_${activeService}`;
}

const ECOSYSTEM_REFERRER_MAP: Record<string, string> = {
  'moven-two.vercel.app': 'moven',
  'wedding-kohl-omega.vercel.app': 'wedding-web',
  'see-you-woad.vercel.app': 'see-you',
};

let initialized = false;
let pendingTokenReq: Promise<string | null> | null = null;
const recentErrors = new Map<string, number>();

function scheduleIdle(fn: () => void): void {
  if (typeof window === 'undefined') return;
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback;
  if (typeof ric === 'function') {
    ric(fn, { timeout: 1500 });
  } else {
    setTimeout(fn, 0);
  }
}

async function getCollectToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(getTokenStorageKey());
    if (raw) {
      const parsed = JSON.parse(raw) as { token?: string; expiresAt?: number };
      if (parsed.token && typeof parsed.expiresAt === 'number' && parsed.expiresAt - Date.now() > 60_000) {
        return parsed.token;
      }
    }
  } catch {
    // ignore storage errors
  }

  if (pendingTokenReq) return pendingTokenReq;

  const targetService = activeService;
  const targetCollectUrl = activeCollectUrl;

  pendingTokenReq = fetch(`${targetCollectUrl}?service=${targetService}`, {
    method: 'GET',
    credentials: 'omit',
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as { token?: string; expiresAt?: number };
      if (!data?.token || !data?.expiresAt) return null;
      try {
        window.sessionStorage.setItem(getTokenStorageKey(), JSON.stringify(data));
      } catch {
        // ignore storage quota errors
      }
      return data.token;
    })
    .catch(() => null)
    .finally(() => {
      pendingTokenReq = null;
    });

  return pendingTokenReq;
}

function isDuplicateError(key: string): boolean {
  const now = Date.now();
  const prev = recentErrors.get(key);
  if (prev && now - prev < 60_000) return true;
  if (recentErrors.size >= 20) {
    const firstKey = recentErrors.keys().next().value;
    if (firstKey) recentErrors.delete(firstKey);
  }
  recentErrors.set(key, now);
  return false;
}

function readStoredReferral(): YesodeReferralContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(REFERRAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as YesodeReferralContext;
    return parsed?.utm_source ? parsed : null;
  } catch {
    return null;
  }
}

function captureAndPersistReferral(routePath: string): YesodeReferralContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search || '');
    const utmSource = params.get('utm_source')?.trim();
    const utmMedium = params.get('utm_medium')?.trim();
    const utmCampaign = params.get('utm_campaign')?.trim();
    const ref = params.get('ref')?.trim();

    let inferredSource = utmSource || '';
    let inferredMedium = utmMedium || '';

    if (!inferredSource && document.referrer) {
      try {
        const refHost = new URL(document.referrer).hostname.toLowerCase();
        if (ECOSYSTEM_REFERRER_MAP[refHost]) {
          inferredSource = ECOSYSTEM_REFERRER_MAP[refHost];
          inferredMedium = inferredMedium || 'powered_by';
        }
      } catch {
        // ignore invalid referrer
      }
    }

    if (
      inferredSource &&
      (inferredMedium === 'powered_by' || (ref && ref.startsWith('powered_by_')))
    ) {
      const ctx: YesodeReferralContext = {
        utm_source: inferredSource.slice(0, 80),
        utm_medium: (inferredMedium || 'powered_by').slice(0, 80),
        ...(utmCampaign ? { utm_campaign: utmCampaign.slice(0, 80) } : {}),
        ...(ref ? { ref: ref.slice(0, 80) } : {}),
        landingRoute: routePath,
        landedAt: new Date().toISOString(),
      };
      window.sessionStorage.setItem(REFERRAL_STORAGE_KEY, JSON.stringify(ctx));

      const hadAttributionParams =
        params.has('utm_source') ||
        params.has('utm_medium') ||
        params.has('utm_campaign') ||
        params.has('ref');
      if (hadAttributionParams && typeof window.history?.replaceState === 'function') {
        params.delete('utm_source');
        params.delete('utm_medium');
        params.delete('utm_campaign');
        params.delete('ref');
        const remaining = params.toString();
        const cleanUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash || ''}`;
        window.history.replaceState(window.history.state, '', cleanUrl);
      }

      return ctx;
    }

    return readStoredReferral();
  } catch {
    return readStoredReferral();
  }
}

export function getYesodeReferralContext(): YesodeReferralContext | null {
  return readStoredReferral();
}

function sendBeaconPayload(payload: Record<string, unknown>): void {
  if (!ENABLED || typeof window === 'undefined') return;
  scheduleIdle(() => {
    getCollectToken()
      .then((token) => {
        if (!token) return;
        const body = JSON.stringify({ ...payload, token });
        if (body.length > 5800) return;

        if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
          const blob = new Blob([body], { type: 'text/plain;charset=UTF-8' });
          if (navigator.sendBeacon(activeCollectUrl, blob)) return;
        }

        fetch(activeCollectUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          keepalive: true,
          credentials: 'omit',
        }).catch(() => {});
      })
      .catch(() => {});
  });
}

export function trackObservatoryPageview(routePath: string): void {
  if (routePath.startsWith('/admin') || routePath.startsWith('/login')) return;
  const referral = captureAndPersistReferral(routePath);
  sendBeaconPayload({
    service: activeService,
    kind: 'pageview',
    route: `${routePath}${window.location.search || ''}`,
    referrer: document.referrer || null,
    ...(referral
      ? {
          campaign: {
            utm_source: referral.utm_source,
            utm_medium: referral.utm_medium,
            ...(referral.utm_campaign ? { utm_campaign: referral.utm_campaign } : {}),
            ...(referral.ref ? { ref: referral.ref } : {}),
          },
        }
      : {}),
    environment: import.meta.env.PROD ? 'production' : 'development',
  });
}

export function reportObservatoryBrowserError(err: BrowserErrorReport): void {
  const route = window.location.pathname || '/';
  const errKey = `${err.name || 'BrowserError'}:${err.message.slice(0, 80)}:${route}`;
  if (isDuplicateError(errKey)) return;

  sendBeaconPayload({
    service: activeService,
    kind: 'browser_error',
    route,
    environment: import.meta.env.PROD ? 'production' : 'development',
    error: {
      name: err.name || 'BrowserError',
      message: err.message,
      stack: err.stack ? err.stack.slice(0, 1500) : null,
      severity: err.severity || 'error',
      diagnosticCode: err.diagnosticCode,
    },
  });
}

export function initYesodeObservatoryClient(options?: ObservatoryClientOptions): void {
  if (options?.service) {
    activeService = options.service;
  }
  if (options?.collectUrl) {
    activeCollectUrl = options.collectUrl;
  }
  if (initialized || !ENABLED || typeof window === 'undefined') return;
  initialized = true;

  window.addEventListener('error', (event) => {
    reportObservatoryBrowserError({
      name: event.error?.name || 'WindowError',
      message: event.message || 'Unhandled window error',
      stack: event.error?.stack || null,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    reportObservatoryBrowserError({
      name: reason?.name || 'UnhandledRejection',
      message: reason?.message || String(reason || 'Unhandled promise rejection'),
      stack: reason?.stack || null,
    });
  });
}

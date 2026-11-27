interface BrowserErrorReport {
  name?: string;
  message: string;
  stack?: string | null;
  severity?: 'info' | 'warning' | 'error';
  diagnosticCode?: string;
}

const COLLECT_URL =
  import.meta.env.VITE_OBSERVATORY_COLLECT_URL || '/api/observatory/collect';
const ENABLED = import.meta.env.VITE_OBSERVATORY_ENABLED !== 'false';

let initialized = false;

function sendBeaconPayload(payload: Record<string, unknown>): void {
  if (!ENABLED || typeof window === 'undefined') return;
  try {
    const body = JSON.stringify(payload);
    if (body.length > 7800) return;

    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([body], { type: 'text/plain;charset=UTF-8' });
      if (navigator.sendBeacon(COLLECT_URL, blob)) return;
    }

    fetch(COLLECT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
      credentials: 'omit',
    }).catch(() => {});
  } catch {
    // silent fail-safe
  }
}

export function trackObservatoryPageview(routePath: string): void {
  if (routePath.startsWith('/admin') || routePath.startsWith('/login')) return;
  sendBeaconPayload({
    service: 'yesode',
    kind: 'pageview',
    route: `${routePath}${window.location.search || ''}`,
    referrer: document.referrer || null,
    environment: import.meta.env.PROD ? 'production' : 'development',
  });
}

export function reportObservatoryBrowserError(err: BrowserErrorReport): void {
  sendBeaconPayload({
    service: 'yesode',
    kind: 'browser_error',
    route: window.location.pathname || '/',
    environment: import.meta.env.PROD ? 'production' : 'development',
    error: {
      name: err.name || 'BrowserError',
      message: err.message,
      stack: err.stack || null,
      severity: err.severity || 'error',
      diagnosticCode: err.diagnosticCode,
    },
  });
}

export function initYesodeObservatoryClient(): void {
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

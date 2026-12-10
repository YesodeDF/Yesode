export type YesodeTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'yesod-theme';
export const THEME_COOKIE_NAME = 'yesod-theme';
const THEME_COLOR_LIGHT = '#FBF5F3';
const THEME_COLOR_DARK = '#000022';

export function normalizeTheme(value: unknown): YesodeTheme | null {
  return value === 'light' || value === 'dark' ? value : null;
}

function readThemeCookie(cookieString: string): YesodeTheme | null {
  if (!cookieString) return null;
  for (const part of cookieString.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === THEME_COOKIE_NAME) {
      return normalizeTheme(decodeURIComponent(part.slice(idx + 1).trim()));
    }
  }
  return null;
}

export function readInitialTheme(): YesodeTheme {
  if (typeof window === 'undefined') return 'light';

  const fromCookie = readThemeCookie(typeof document !== 'undefined' ? document.cookie : '');
  if (fromCookie) return fromCookie;

  try {
    if (typeof window.localStorage?.getItem === 'function') {
      const saved = normalizeTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
      if (saved) return saved;
    }
  } catch {
    // ignore storage access errors
  }

  // Default for first-time visitors is always Light (no OS dark auto-fallback)
  return 'light';
}

export function persistTheme(theme: YesodeTheme): void {
  if (typeof window === 'undefined') return;
  try {
    if (typeof window.localStorage?.setItem === 'function') {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    }
  } catch {
    // ignore storage access errors
  }

  if (typeof document !== 'undefined') {
    const hostname = window.location?.hostname?.toLowerCase() || '';
    const isYesodeDomain = hostname === 'yesode.com' || hostname.endsWith('.yesode.com');
    const domainAttr = isYesodeDomain ? '; Domain=.yesode.com' : '';
    const secureAttr = window.location?.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${THEME_COOKIE_NAME}=${theme}${domainAttr}; Path=/; SameSite=Lax${secureAttr}; Max-Age=31536000`;
  }
}

export function applyThemeToDocument(theme: YesodeTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme;

  if (document.body) {
    document.body.setAttribute('data-theme', theme);
  }

  if (theme === 'dark') {
    root.classList.add('dark-theme');
    document.body?.classList.add('dark-theme');
  } else {
    root.classList.remove('dark-theme');
    document.body?.classList.remove('dark-theme');
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme === 'dark' ? THEME_COLOR_DARK : THEME_COLOR_LIGHT);
  }
}

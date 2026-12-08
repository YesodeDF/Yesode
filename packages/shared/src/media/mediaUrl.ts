export const DEFAULT_MEDIA_BASE_URL = 'https://storages2.yesode.com';

export function getMediaBaseUrl(explicitBaseUrl?: string): string {
  if (explicitBaseUrl?.trim()) {
    return explicitBaseUrl.trim().replace(/\/+$/, '');
  }

  const viteEnv =
    typeof import.meta !== 'undefined'
      ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      : undefined;
  const nodeEnv = typeof process !== 'undefined' ? process.env : undefined;

  const raw =
    viteEnv?.VITE_MEDIA_BASE_URL ||
    nodeEnv?.VITE_MEDIA_BASE_URL ||
    nodeEnv?.MEDIA_BASE_URL ||
    DEFAULT_MEDIA_BASE_URL;

  return raw.trim().replace(/\/+$/, '');
}

export function resolveMediaUrl(assetPath: string, explicitBaseUrl?: string): string {
  if (/^https?:\/\//i.test(assetPath)) {
    return assetPath;
  }
  const cleanPath = assetPath.replace(/^\/+/, '');
  return `${getMediaBaseUrl(explicitBaseUrl)}/${cleanPath}`;
}

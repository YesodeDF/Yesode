export const SECURITY_HEADER_NAMES = [
  'strict-transport-security', 'content-security-policy', 'x-content-type-options',
  'x-frame-options', 'referrer-policy', 'permissions-policy',
] as const;

export interface WebsiteHealthReport {
  finalOrigin: string;
  status: number;
  responseTimeMs: number;
  redirectCount: number;
  https: boolean;
  presentHeaders: string[];
  checkedAt: string;
}

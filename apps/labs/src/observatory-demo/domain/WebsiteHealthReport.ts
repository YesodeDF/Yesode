export const SECURITY_HEADER_NAMES = [
  'strict-transport-security',
  'content-security-policy',
  'x-content-type-options',
  'x-frame-options',
  'referrer-policy',
  'permissions-policy',
] as const;

export type DiagnosticReachability = 'reachable' | 'blocked' | 'unreachable' | 'partial';

export type DiagnosticFindingCode =
  | 'no_https'
  | 'missing_hsts'
  | 'missing_csp'
  | 'missing_xcto'
  | 'waf_blocked'
  | 'server_error';

export interface WebsiteDiagnosticFinding {
  id: string;
  severity: 'info' | 'warning' | 'danger';
  code: DiagnosticFindingCode;
}

export interface WebsiteHealthReport {
  finalOrigin: string;
  finalUrl?: string;
  status: number;
  reachability: DiagnosticReachability;
  methodUsed: 'HEAD' | 'GET';
  responseTimeMs: number;
  redirectCount: number;
  https: boolean;
  presentHeaders: string[];
  missingSecurityHeaders: string[];
  compression?: string | null;
  cacheControl?: string | null;
  contentLength?: number | null;
  findings: WebsiteDiagnosticFinding[];
  coverage: {
    completed: number;
    unavailable: number;
    total: number;
  };
  checkedAt: string;
}

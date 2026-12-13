import crypto from 'node:crypto';
import type { PortalSqlRunner } from '../db/PortalDb.ts';

export type PortalRole = 'client_owner' | 'client_member' | 'client_viewer';

export interface PortalCompanyOption {
  id: number;
  name: string;
}

export interface PortalSessionContext {
  userId: number;
  email: string;
  fullName: string;
  companyId: number;
  companyName: string;
  role: PortalRole;
  sessionVersion: number;
  isAdminPreview?: boolean;
  availableCompanies?: PortalCompanyOption[];
}

export const PORTAL_ACCESS_COOKIE = '__Host-yesode_portal_access';
export const PORTAL_REFRESH_COOKIE = '__Secure-yesode_portal_refresh';
export const PORTAL_ACCESS_TTL_SECONDS = 900; // 15 minutes
export const PORTAL_REFRESH_TTL_SECONDS = 604800; // 7 days

export function resolvePortalSessionSecret(): string {
  const configured = process.env.PORTAL_SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) return configured;
  if (process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production') {
    throw new Error('PORTAL_SESSION_SECRET must be configured in production.');
  }
  return 'yesode-portal-dev-only-session-secret-change-me';
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export interface PortalJwtPayload {
  sub: number;
  cid: number;
  role: PortalRole;
  sv: number;
  adm?: boolean;
  admEmail?: string;
  iss: 'yesode-portal';
  aud: 'portal.yesode.com';
  iat: number;
  exp: number;
}

export function signPortalAccessJwt(
  payload: Omit<PortalJwtPayload, 'iss' | 'aud' | 'iat' | 'exp'>,
  secret = resolvePortalSessionSecret()
): string {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: PortalJwtPayload = {
    ...payload,
    iss: 'yesode-portal',
    aud: 'portal.yesode.com',
    iat: now,
    exp: now + PORTAL_ACCESS_TTL_SECONDS,
  };
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify(fullPayload));
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyPortalAccessJwt(
  token: string,
  secret = resolvePortalSessionSecret()
): PortalJwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(`${header}.${body}`)
      .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const tokenHeader = JSON.parse(base64UrlDecode(header));
    if (tokenHeader.alg !== 'HS256' || tokenHeader.typ !== 'JWT') return null;
    const decoded = JSON.parse(base64UrlDecode(body)) as PortalJwtPayload;
    const now = Math.floor(Date.now() / 1000);
    if (
      decoded.iss !== 'yesode-portal' ||
      decoded.aud !== 'portal.yesode.com' ||
      !Number.isSafeInteger(decoded.sub) || decoded.sub <= 0 ||
      !Number.isSafeInteger(decoded.cid) || decoded.cid <= 0 ||
      !Number.isSafeInteger(decoded.sv) || decoded.sv < 0 ||
      !['client_owner', 'client_member', 'client_viewer'].includes(decoded.role) ||
      !Number.isSafeInteger(decoded.iat) || !Number.isSafeInteger(decoded.exp) ||
      decoded.iat > now + 30 || decoded.exp <= now || decoded.exp - decoded.iat > PORTAL_ACCESS_TTL_SECONDS
    ) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try { result[key] = decodeURIComponent(val); } catch { /* Ignore malformed cookies. */ }
    }
  }
  return result;
}

export function buildPortalAuthCookies(accessToken: string, refreshToken: string): string[] {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const secureFlag = isProd ? '; Secure' : '';
  return [
    `${PORTAL_ACCESS_COOKIE}=${encodeURIComponent(accessToken)}; Path=/; HttpOnly${secureFlag}; SameSite=Lax; Max-Age=${PORTAL_ACCESS_TTL_SECONDS}`,
    `${PORTAL_REFRESH_COOKIE}=${encodeURIComponent(refreshToken)}; Path=/api/portal/auth; HttpOnly${secureFlag}; SameSite=Lax; Max-Age=${PORTAL_REFRESH_TTL_SECONDS}`,
  ];
}

export function buildPortalClearCookies(): string[] {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const secureFlag = isProd ? '; Secure' : '';
  return [
    `${PORTAL_ACCESS_COOKIE}=; Path=/; HttpOnly${secureFlag}; SameSite=Lax; Max-Age=0`,
    `${PORTAL_REFRESH_COOKIE}=; Path=/api/portal/auth; HttpOnly${secureFlag}; SameSite=Lax; Max-Age=0`,
  ];
}

function normalizePortalOriginHost(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return '';
  try {
    const withScheme = trimmed.includes('://') ? trimmed : `https://${trimmed}`;
    return new URL(withScheme).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function getAllowedPortalHosts(headers: Record<string, string | string[] | undefined>): Set<string> {
  const allowed = new Set<string>(['portal.yesode.com']);
  const isProd = process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production';

  for (const entry of (process.env.PORTAL_ALLOWED_ORIGINS || '').split(',')) {
    const host = normalizePortalOriginHost(entry);
    if (host) allowed.add(host);
  }

  if (process.env.VERCEL_ENV === 'preview') {
    for (const previewVar of [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]) {
      if (previewVar) {
        const host = normalizePortalOriginHost(previewVar);
        if (host) allowed.add(host);
      }
    }
  }

  if (!isProd) {
    allowed.add('localhost');
    allowed.add('127.0.0.1');
    const headerHost = String(headers.host || '').split(':')[0].trim().toLowerCase();
    if (headerHost) allowed.add(headerHost);
  }

  return allowed;
}

export function isPortalCsrfSafe(headers: Record<string, string | string[] | undefined>): boolean {
  const fetchSite = String(headers['sec-fetch-site'] || '').trim().toLowerCase();
  if (fetchSite === 'cross-site') return false;

  const origin = typeof headers.origin === 'string' ? headers.origin.trim() : '';
  const referer = typeof headers.referer === 'string' ? headers.referer.trim() : '';
  const source = origin || referer;
  if (!source) {
    return true;
  }

  const isProd = process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production';
  const requestHost = String(headers.host || '').split(':')[0].trim().toLowerCase();
  const allowedHosts = getAllowedPortalHosts(headers);

  try {
    const url = new URL(source);
    if (isProd && url.protocol !== 'https:') {
      return false;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      return false;
    }
    const sourceHost = url.hostname.toLowerCase();
    if (!allowedHosts.has(sourceHost)) {
      return false;
    }
    if (requestHost && sourceHost !== requestHost) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function authenticatePortalRequest(
  sql: PortalSqlRunner,
  cookieHeader: string | undefined
): Promise<PortalSessionContext | null> {
  const cookies = parseCookieHeader(cookieHeader);
  const rawAccess = cookies[PORTAL_ACCESS_COOKIE];
  if (!rawAccess) return null;
  const payload = verifyPortalAccessJwt(rawAccess);
  if (!payload) return null;

  if (payload.adm === true) {
    const adminRows = await sql.query(
      `SELECT id, username, email, session_version, is_active
       FROM public.observatory_admin_users
       WHERE id = $1 AND is_active = TRUE
       LIMIT 1`,
      [payload.sub]
    );
    const admin = adminRows[0];
    if (!admin || Number(admin.session_version || 1) !== payload.sv) return null;

    const companiesRows = await sql.query(
      `SELECT id, COALESCE(NULLIF(name, ''), legal_name, 'Empresa #' || id::text) AS display_name
       FROM internal_os.companies
       ORDER BY id ASC`
    );
    if (companiesRows.length === 0) return null;

    const availableCompanies: PortalCompanyOption[] = companiesRows.map((c) => ({
      id: Number(c.id),
      name: String(c.display_name),
    }));
    const activeCompany =
      availableCompanies.find((c) => c.id === payload.cid) || availableCompanies[0];

    return {
      userId: Number(admin.id),
      email: String(admin.email || payload.admEmail || ''),
      fullName: `Admin (${String(admin.username || admin.email)})`,
      companyId: activeCompany.id,
      companyName: activeCompany.name,
      role: 'client_owner',
      sessionVersion: Number(admin.session_version || 1),
      isAdminPreview: true,
      availableCompanies,
    };
  }

  const rows = await sql.query(
    `SELECT u.id, u.email, u.full_name, u.session_version, u.is_active,
            m.company_id, m.role, m.status AS membership_status,
            c.name AS company_name, c.legal_name
     FROM client_portal.users u
     INNER JOIN client_portal.memberships m ON m.user_id = u.id
     INNER JOIN internal_os.companies c ON c.id = m.company_id
     WHERE u.id = $1 AND m.company_id = $2
     LIMIT 1`,
    [payload.sub, payload.cid]
  );

  const row = rows[0];
  if (!row) return null;
  if (!row.is_active || String(row.membership_status) !== 'active') return null;
  if (Number(row.session_version) !== payload.sv) return null;

  return {
    userId: Number(row.id),
    email: String(row.email),
    fullName: String(row.full_name || ''),
    companyId: Number(row.company_id),
    companyName: String(row.company_name || row.legal_name || ''),
    role: String(row.role) as PortalRole,
    sessionVersion: Number(row.session_version),
  };
}

export function canPortalUserWrite(role: PortalRole): boolean {
  return role === 'client_owner' || role === 'client_member';
}

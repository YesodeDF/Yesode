import crypto from 'crypto';
import type { DeviceCategory, ServiceSlug } from '../entities/ObservatoryTypes.ts';

const ALLOWED_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'ref',
  'qr',
]);

const BOT_USER_AGENT_REGEX =
  /(bot|crawler|spider|slurp|mediapartners|facebookexternalhit|whatsapp|telegrambot|slackbot|discordbot|twitterbot|linkedinbot|pinterest|bingpreview|googlebot|yandex|baidu|duckduckbot|semrush|ahrefs|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot|anthropic|headlesschrome|phantomjs|puppeteer|playwright|selenium|webdriver|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|curl|wget|python-requests|python-urllib|axios|node-fetch|undici|go-http-client|java\/|okhttp|postman|insomnia|httpie)/i;

export interface SanitizedRouteContext {
  routePath: string;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  qrCodeRef: string | null;
}

export class PrivacySanitizer {
  public static isLikelyBot(userAgent?: string, secFetchSite?: string): boolean {
    const ua = (userAgent || '').trim();
    if (!ua || ua.length < 12) return true;
    if (BOT_USER_AGENT_REGEX.test(ua)) return true;
    if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'same-site' && secFetchSite !== 'none' && secFetchSite !== 'cross-site') {
      return true;
    }
    return false;
  }

  public static sanitizeRouteAndCampaign(
    rawRoute: string,
    explicitCampaign?: {
      utm_source?: string;
      utm_medium?: string;
      utm_campaign?: string;
      qr?: string;
      ref?: string;
    }
  ): SanitizedRouteContext {
    let routePath = '/';
    let utmSource = PrivacySanitizer.cleanToken(explicitCampaign?.utm_source);
    let utmMedium = PrivacySanitizer.cleanToken(explicitCampaign?.utm_medium);
    let utmCampaign = PrivacySanitizer.cleanToken(explicitCampaign?.utm_campaign);
    let qrCodeRef = PrivacySanitizer.cleanToken(explicitCampaign?.qr || explicitCampaign?.ref);

    try {
      const normalizedInput = rawRoute.startsWith('http://') || rawRoute.startsWith('https://')
        ? rawRoute
        : `https://local.invalid${rawRoute.startsWith('/') ? '' : '/'}${rawRoute}`;
      const parsed = new URL(normalizedInput);
      routePath = (parsed.pathname || '/').slice(0, 180) || '/';

      for (const [key, val] of parsed.searchParams.entries()) {
        const lower = key.toLowerCase();
        if (!ALLOWED_QUERY_PARAMS.has(lower)) continue;
        const cleanVal = PrivacySanitizer.cleanToken(val);
        if (!cleanVal) continue;
        if (lower === 'utm_source' && !utmSource) utmSource = cleanVal;
        if (lower === 'utm_medium' && !utmMedium) utmMedium = cleanVal;
        if (lower === 'utm_campaign' && !utmCampaign) utmCampaign = cleanVal;
        if ((lower === 'qr' || lower === 'ref') && !qrCodeRef) qrCodeRef = cleanVal;
      }
    } catch {
      const stripped = rawRoute.split('?')[0]?.split('#')[0] || '/';
      routePath = (stripped.startsWith('/') ? stripped : `/${stripped}`).slice(0, 180);
    }

    // Mask potential numeric/UUID identifiers inside path segments to prevent PII leakage
    routePath = routePath
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':uuid')
      .replace(/\/\d{6,}/g, '/:id');

    return {
      routePath,
      utmSource,
      utmMedium,
      utmCampaign,
      qrCodeRef,
    };
  }

  public static inferEcosystemPoweredBySource(
    referrerDomain: string | null
  ): 'moven' | 'wedding-web' | 'see-you' | null {
    if (!referrerDomain) return null;
    const host = referrerDomain.toLowerCase();
    if (host === 'moven-two.vercel.app') return 'moven';
    if (host === 'wedding-kohl-omega.vercel.app') return 'wedding-web';
    if (host === 'see-you-woad.vercel.app') return 'see-you';
    return null;
  }

  public static extractReferrerDomain(rawReferrer?: string | null): string | null {
    if (!rawReferrer || typeof rawReferrer !== 'string') return null;
    const trimmed = rawReferrer.trim();
    if (!trimmed) return null;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
      return parsed.hostname.toLowerCase().slice(0, 120);
    } catch {
      return null;
    }
  }

  public static sanitizeDiagnosticText(rawText: unknown, maxLength = 2000): string {
    if (rawText === null || rawText === undefined) return '';
    let text = String(rawText);

    // Redact connection strings, JWTs, tokens, emails, CPFs, phone-like sequences
    text = text
      .replace(/(postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s"'`]+/gi, '$1://[REDACTED]')
      .replace(/\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[REDACTED_JWT]')
      .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
      .replace(/\b(sb_secret_|sb_publishable_|re_|ghp_|ghs_|sk_live_|sk_test_)[A-Za-z0-9_-]{8,}\b/g, '[REDACTED_KEY]')
      .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
      .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[REDACTED_CPF]')
      .replace(/\b(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?\d{4,5}-?\d{4}\b/g, '[REDACTED_PHONE]');

    if (text.length > maxLength) {
      return `${text.slice(0, maxLength - 3)}...`;
    }
    return text;
  }

  public static detectDeviceCategory(userAgent?: string): DeviceCategory {
    const ua = (userAgent || '').toLowerCase();
    if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) {
      return 'tablet';
    }
    if (/mobile|iphone|ipod|android.*mobile|blackberry|opera mini|iemobile|wpdesktop/i.test(ua)) {
      return 'mobile';
    }
    return 'desktop';
  }

  public static summarizeBrowserAgent(userAgent?: string): string {
    const ua = userAgent || '';
    if (!ua) return 'Unknown';

    let browser = 'Other';
    if (/Edg\//i.test(ua)) browser = 'Edge';
    else if (/OPR\//i.test(ua)) browser = 'Opera';
    else if (/Chrome\//i.test(ua)) browser = 'Chrome';
    else if (/Firefox\//i.test(ua)) browser = 'Firefox';
    else if (/Safari\//i.test(ua)) browser = 'Safari';

    let os = 'Other';
    if (/Windows/i.test(ua)) os = 'Windows';
    else if (/iPhone|iPad|iOS/i.test(ua)) os = 'iOS';
    else if (/Android/i.test(ua)) os = 'Android';
    else if (/Mac OS X/i.test(ua)) os = 'macOS';
    else if (/Linux/i.test(ua)) os = 'Linux';

    return `${browser} / ${os}`;
  }

  /**
   * Computes a daily-rotating HMAC-SHA256 visitor pseudonym without persisting raw IPs.
   */
  public static computeDailyVisitorHmac(
    secret: string,
    serviceSlug: ServiceSlug,
    clientIp: string,
    uaSummary: string,
    utcDateString: string
  ): string {
    const dailyKey = crypto
      .createHmac('sha256', secret)
      .update(`day:${utcDateString}`)
      .digest('hex');

    return crypto
      .createHmac('sha256', dailyKey)
      .update(`${serviceSlug}|${clientIp}|${uaSummary}`)
      .digest('hex');
  }

  public static computeDailyIpRateHash(
    secret: string,
    clientIp: string,
    utcDateString: string
  ): string {
    const dailyKey = crypto
      .createHmac('sha256', secret)
      .update(`day:${utcDateString}`)
      .digest('hex');

    return crypto
      .createHmac('sha256', dailyKey)
      .update(`rl:${clientIp}`)
      .digest('hex')
      .slice(0, 24);
  }

  public static computeEventDedupHash(params: {
    visitorDayHmac: string;
    serviceSlug: ServiceSlug;
    kind: string;
    routePath: string;
    bucketSeconds?: number;
    nowMs?: number;
  }): string {
    const bucketSize = Math.max(5, params.bucketSeconds ?? 30);
    const bucket = Math.floor((params.nowMs ?? Date.now()) / (bucketSize * 1000));
    return crypto
      .createHash('sha256')
      .update(`${params.visitorDayHmac}|${params.serviceSlug}|${params.kind}|${params.routePath}|${bucket}`)
      .digest('hex')
      .slice(0, 24);
  }

  public static cleanToken(value?: string | null): string | null {
    if (!value || typeof value !== 'string') return null;
    const cleaned = value
      .trim()
      .replace(/[^a-zA-Z0-9_.\-:/ ]/g, '')
      .slice(0, 64);
    return cleaned || null;
  }
}

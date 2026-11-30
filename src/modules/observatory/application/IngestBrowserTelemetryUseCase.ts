import type {
  EnvironmentName,
  ServiceSlug,
  Severity,
} from '../domain/entities/ObservatoryTypes.ts';
import type { IObservatoryStoragePort } from '../domain/ObservatoryPorts.ts';
import type { ITelemetryBufferPort } from '../domain/ObservatoryPorts.ts';
import { BudgetGuardService } from '../domain/services/BudgetGuardService.ts';
import { ErrorFingerprinter } from '../domain/services/ErrorFingerprinter.ts';
import { PrivacySanitizer } from '../domain/services/PrivacySanitizer.ts';

export interface BrowserCollectInput {
  service: ServiceSlug;
  kind: 'pageview' | 'browser_error' | 'ux_diagnostic';
  route: string;
  referrer?: string | null;
  campaign?: {
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    qr?: string;
    ref?: string;
  };
  environment?: EnvironmentName;
  release?: string | null;
  error?: {
    name?: string;
    message?: string;
    stack?: string | null;
    severity?: Severity;
    diagnosticCode?: string;
    meta?: Record<string, string | number | boolean | null>;
  };
}

export class IngestBrowserTelemetryUseCase {
  private readonly buffer: ITelemetryBufferPort;
  private readonly fallbackStorage: IObservatoryStoragePort | null;

  constructor(buffer: ITelemetryBufferPort, fallbackStorage: IObservatoryStoragePort | null = null) {
    this.buffer = buffer;
    this.fallbackStorage = fallbackStorage;
  }

  public async execute(params: {
    payload: BrowserCollectInput;
    clientIp: string;
    userAgent: string;
    countryCode?: string | null;
    secFetchSite?: string;
  }): Promise<{ accepted: boolean; reason?: string; buffered?: boolean }> {
    if (PrivacySanitizer.isLikelyBot(params.userAgent, params.secFetchSite)) {
      return { accepted: false, reason: 'bot_filtered' };
    }

    const uaSummary = PrivacySanitizer.summarizeBrowserAgent(params.userAgent);
    const visitorSecret = (
      process.env.OBSERVATORY_VISITOR_SECRET ||
      process.env.OBSERVATORY_SESSION_SECRET ||
      'yesode-default-daily-visitor-secret'
    ).trim();
    const utcDate = new Date().toISOString().slice(0, 10);
    const visitorDayHmac = PrivacySanitizer.computeDailyVisitorHmac(
      visitorSecret,
      params.payload.service,
      params.clientIp,
      uaSummary,
      utcDate
    );

    const rate = await this.buffer.checkAndIncrementRateLimit(
      `collect:${params.payload.service}:${visitorDayHmac}`,
      120,
      60
    );
    if (!rate.allowed) {
      return { accepted: false, reason: 'rate_limited' };
    }

    const counters = await this.buffer.getMonthlyCounters();
    const budget = BudgetGuardService.evaluateBudget({
      counters,
      storageEstimateMb: null,
      resendEmailsToday: 0,
      settings: {
        id: 'global',
        alertRecipients: [],
        cooldownMinutes: 60,
        dailyEmailBudget: 25,
        httpLatencyWarnMs: 1500,
        httpLatencyCritMs: 4000,
        dbLatencyWarnMs: 800,
        dbLatencyCritMs: 2500,
        schedulerStaleMinutes: 70,
        rawRetentionDays: 30,
        weeklyReportEnabled: true,
        updatedAt: utcDate,
      },
      bufferBackend: this.buffer.backendKind,
    });

    const sanitizedRoute = PrivacySanitizer.sanitizeRouteAndCampaign(
      params.payload.route || '/',
      params.payload.campaign
    );

    if (params.payload.kind === 'pageview') {
      if (budget.level === 'survival_90') {
        return { accepted: false, reason: 'budget_survival_90_dropped' };
      }
      if (budget.level === 'economic_75' && Math.random() >= 0.5) {
        return { accepted: false, reason: 'budget_economic_75_sampled' };
      }

      const referrerDomain = PrivacySanitizer.extractReferrerDomain(params.payload.referrer);
      const inferredPoweredBy =
        !sanitizedRoute.utmSource && !sanitizedRoute.utmMedium
          ? PrivacySanitizer.inferEcosystemPoweredBySource(referrerDomain)
          : null;

      const visit = {
        serviceSlug: params.payload.service,
        visitorDayHmac,
        routePath: sanitizedRoute.routePath,
        referrerDomain,
        utmSource: sanitizedRoute.utmSource || inferredPoweredBy,
        utmMedium: sanitizedRoute.utmMedium || (inferredPoweredBy ? 'powered_by' : null),
        utmCampaign: sanitizedRoute.utmCampaign,
        qrCodeRef:
          sanitizedRoute.qrCodeRef ||
          (inferredPoweredBy ? `powered_by_${inferredPoweredBy.replace(/-/g, '_')}` : null),
        deviceCategory: PrivacySanitizer.detectDeviceCategory(params.userAgent),
        countryCode: params.countryCode ? params.countryCode.slice(0, 2).toUpperCase() : null,
        visitedAt: new Date().toISOString(),
      };

      if (this.buffer.backendKind === 'upstash_redis' || !this.fallbackStorage) {
        await this.buffer.enqueueCollectEvent({ kind: 'visit', visit });
        return { accepted: true, buffered: true };
      }

      await this.fallbackStorage.recordVisit(visit);
      return { accepted: true, buffered: false };
    }

    const errInput = params.payload.error || {};
    const errorName = PrivacySanitizer.cleanToken(errInput.name) || 'BrowserError';
    const rawMessage = errInput.message || 'Unspecified browser error';
    const sanitizedMessage = PrivacySanitizer.sanitizeDiagnosticText(rawMessage, 800);
    const normalizedMessage = ErrorFingerprinter.normalizeMessageForFingerprint(rawMessage);
    const fingerprint = ErrorFingerprinter.computeFingerprint({
      serviceSlug: params.payload.service,
      originChannel: 'browser',
      errorName,
      normalizedMessage,
      primaryRoute: sanitizedRoute.routePath,
    });

    const severity = ErrorFingerprinter.classifySeverity({
      serviceSlug: params.payload.service,
      originChannel: 'browser',
      requestedSeverity: errInput.severity,
      errorName,
      message: rawMessage,
      diagnosticCode: errInput.diagnosticCode,
    });

    if (budget.level === 'economic_75' && severity === 'info') {
      return { accepted: false, reason: 'budget_economic_75_info_dropped' };
    }
    if (budget.level === 'survival_90' && (severity === 'info' || severity === 'warning')) {
      return { accepted: false, reason: 'budget_survival_90_low_sev_dropped' };
    }

    const cleanMeta: Record<string, string | number | boolean | null> = {};
    const diagnosticCode = errInput.diagnosticCode
      ? PrivacySanitizer.cleanToken(errInput.diagnosticCode)
      : null;
    if (diagnosticCode) {
      cleanMeta.diagnosticCode = diagnosticCode;
    }
    if (errInput.meta && typeof errInput.meta === 'object') {
      for (const [k, v] of Object.entries(errInput.meta).slice(0, 8)) {
        const cleanKey = PrivacySanitizer.cleanToken(k);
        if (!cleanKey) continue;
        if (typeof v === 'string') {
          cleanMeta[cleanKey] = PrivacySanitizer.sanitizeDiagnosticText(v, 160);
        } else if (typeof v === 'number' || typeof v === 'boolean' || v === null) {
          cleanMeta[cleanKey] = v;
        }
      }
    }

    const errorPayload = {
      kind: 'browser_error' as const,
      serviceSlug: params.payload.service,
      environment: params.payload.environment || ('production' as const),
      severity,
      errorName,
      normalizedMessage,
      sanitizedMessage,
      sanitizedStack: errInput.stack
        ? PrivacySanitizer.sanitizeDiagnosticText(errInput.stack, 3000)
        : null,
      routePath: sanitizedRoute.routePath,
      browserAgentSummary: uaSummary,
      releaseVersion: PrivacySanitizer.cleanToken(params.payload.release),
      fingerprint,
      diagnosticCode,
      diagnosticMeta: cleanMeta,
      occurredAt: new Date().toISOString(),
    };

    if (this.buffer.backendKind === 'upstash_redis' || !this.fallbackStorage) {
      await this.buffer.enqueueCollectEvent(errorPayload);
      return { accepted: true, buffered: true };
    }

    await this.fallbackStorage.recordErrorEvent({
      serviceSlug: errorPayload.serviceSlug,
      environment: errorPayload.environment,
      originChannel: 'browser',
      severity: errorPayload.severity,
      errorName: errorPayload.errorName,
      normalizedMessage: errorPayload.normalizedMessage,
      sanitizedMessage: errorPayload.sanitizedMessage,
      sanitizedStack: errorPayload.sanitizedStack,
      routePath: errorPayload.routePath,
      browserAgentSummary: errorPayload.browserAgentSummary,
      releaseVersion: errorPayload.releaseVersion,
      fingerprint: errorPayload.fingerprint,
      diagnosticMeta: errorPayload.diagnosticMeta,
    });
    return { accepted: true, buffered: false };
  }
}

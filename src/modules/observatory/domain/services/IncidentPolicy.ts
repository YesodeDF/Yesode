import type {
  HealthCheckInsert,
  IncidentKind,
  IncidentRecord,
  IncidentSeverity,
  ObservatorySettingsRecord,
  ServiceSlug,
} from '../entities/ObservatoryTypes.ts';
import { HtmlSanitizer } from '../../../security/infrastructure/HtmlSanitizer.ts';

export interface IncidentEvaluationCandidate {
  dedupKey: string;
  serviceSlug: ServiceSlug;
  incidentKind: IncidentKind;
  severity: IncidentSeverity;
  title: string;
  identifiedCause: string;
}

export class IncidentPolicy {
  public static isWithinCooldown(cooldownUntilIso: string | null, now = new Date()): boolean {
    if (!cooldownUntilIso) return false;
    const until = Date.parse(cooldownUntilIso);
    return Number.isFinite(until) && until > now.getTime();
  }

  public static computeNextCooldown(cooldownMinutes: number, now = new Date()): string {
    return new Date(now.getTime() + cooldownMinutes * 60_000).toISOString();
  }

  public static canSendEmailUnderBudget(sentTodayCount: number, settings: ObservatorySettingsRecord): boolean {
    return sentTodayCount < settings.dailyEmailBudget;
  }

  /**
   * Evaluates a scheduled check result against consecutive-failure and threshold policies.
   * Requires 2 consecutive failures for HTTP/DB/Latency anomalies to suppress cold-start noise.
   */
  public static evaluateHealthCheck(params: {
    check: HealthCheckInsert;
    previousConsecutiveFailures: number;
    hasRemoteDb: boolean;
    hasCloudStorage: boolean;
    settings: ObservatorySettingsRecord;
  }): {
    shouldOpenOrConfirm: IncidentEvaluationCandidate[];
    kindsToResolve: IncidentKind[];
  } {
    const { check, previousConsecutiveFailures, hasRemoteDb, hasCloudStorage, settings } = params;
    const shouldOpenOrConfirm: IncidentEvaluationCandidate[] = [];
    const kindsToResolve: IncidentKind[] = [];

    const isUnavailable = check.overallStatus === 'offline';
    const isDbError = hasRemoteDb && check.dbStatus === 'error';
    const isStorageError = hasCloudStorage && check.storageStatus === 'error';

    const effectiveFailures = isUnavailable || isDbError || isStorageError ? previousConsecutiveFailures + 1 : 0;

    if (isUnavailable) {
      if (effectiveFailures >= 2) {
        shouldOpenOrConfirm.push({
          dedupKey: `${check.serviceSlug}:service_unavailable`,
          serviceSlug: check.serviceSlug,
          incidentKind: 'service_unavailable',
          severity: 'critical',
          title: `[UNAVAILABLE] ${check.serviceSlug} is down`,
          identifiedCause:
            check.failureReason ||
            `HTTP status ${check.httpStatus ?? 'timeout'} confirmed across ${effectiveFailures} consecutive checks.`,
        });
      }
    } else {
      kindsToResolve.push('service_unavailable');
    }

    if (hasRemoteDb) {
      if (isDbError) {
        if (effectiveFailures >= 2) {
          shouldOpenOrConfirm.push({
            dedupKey: `${check.serviceSlug}:database_failure`,
            serviceSlug: check.serviceSlug,
            incidentKind: 'database_failure',
            severity: 'critical',
            title: `[DATABASE FAILURE] Postgres/Supabase communication failed on ${check.serviceSlug}`,
            identifiedCause:
              check.failureReason ||
              `Database probe returned status '${check.dbStatus}' (HTTP ${check.httpStatus ?? 'N/A'}).`,
          });
        }
      } else {
        kindsToResolve.push('database_failure');
      }
    }

    if (hasCloudStorage) {
      if (isStorageError) {
        if (effectiveFailures >= 2) {
          shouldOpenOrConfirm.push({
            dedupKey: `${check.serviceSlug}:storage_failure`,
            serviceSlug: check.serviceSlug,
            incidentKind: 'storage_failure',
            severity: 'critical',
            title: `[STORAGE FAILURE] Storage error on ${check.serviceSlug}`,
            identifiedCause: check.failureReason || 'Failure reported on external storage check.',
          });
        }
      } else {
        kindsToResolve.push('storage_failure');
      }
    }

    const highHttpLatency =
      check.httpLatencyMs !== null && check.httpLatencyMs >= settings.httpLatencyCritMs;
    const highDbLatency =
      hasRemoteDb && check.dbLatencyMs !== null && check.dbLatencyMs >= settings.dbLatencyCritMs;

    if (!isUnavailable && !isDbError && (highHttpLatency || highDbLatency)) {
      shouldOpenOrConfirm.push({
        dedupKey: `${check.serviceSlug}:high_latency`,
        serviceSlug: check.serviceSlug,
        incidentKind: 'high_latency',
        severity: 'warning',
        title: `[CRITICAL LATENCY] Response degradation on ${check.serviceSlug}`,
        identifiedCause: `HTTP: ${check.httpLatencyMs ?? 'N/A'}ms (crit ${settings.httpLatencyCritMs}ms) | DB: ${check.dbLatencyMs ?? 'N/A'}ms (crit ${settings.dbLatencyCritMs}ms).`,
      });
    } else if (!isUnavailable && !isDbError) {
      kindsToResolve.push('high_latency');
    }

    return { shouldOpenOrConfirm, kindsToResolve };
  }

  public static buildIncidentEmailHtml(params: {
    mode: 'opened' | 'recovered' | 'scheduler_alert' | 'manual_test';
    incident?: IncidentRecord;
    dashboardUrl: string;
    extraDetails?: string;
  }): { subject: string; html: string } {
    const timestamp = new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' });
    const safeUrl = HtmlSanitizer.escape(params.dashboardUrl);

    if (params.mode === 'manual_test') {
      return {
        subject: '[YESODE OBSERVATORY] Alert Delivery Test (@yesode.com)',
        html: IncidentPolicy.wrapDarkGoldLayout({
          badge: 'DELIVERY TEST',
          badgeColor: '#C4A962',
          title: 'Alert Channel Operational',
          bodyHtml: `
            <p style="color:#D1D5DB;line-height:1.6;">This email confirms that <strong>alerts@yesode.com</strong> via Resend is communicating properly with the configured recipients in Yesode Observatory.</p>
            <p style="color:#9CA3AF;font-size:13px;">Timestamp (BRT): <strong>${timestamp}</strong></p>
          `,
          dashboardUrl: safeUrl,
        }),
      };
    }

    const inc = params.incident!;
    const safeService = HtmlSanitizer.escape(inc.serviceSlug);
    const safeTitle = HtmlSanitizer.escape(inc.title);
    const safeCause = HtmlSanitizer.escape(inc.identifiedCause);

    if (params.mode === 'recovered') {
      const durationMin = inc.durationSeconds !== null ? Math.max(1, Math.round(inc.durationSeconds / 60)) : 0;
      return {
        subject: `[RECOVERED] ${inc.serviceSlug} restored (${inc.incidentKind})`,
        html: IncidentPolicy.wrapDarkGoldLayout({
          badge: 'RECOVERED',
          badgeColor: '#34D399',
          title: `Service Recovered: ${safeService}`,
          bodyHtml: `
            <p style="color:#D1D5DB;line-height:1.6;">Incident <strong>${safeTitle}</strong> was automatically closed after operational health was confirmed.</p>
            <div style="background:#0B0D12;border:1px solid rgba(52,211,153,0.25);border-radius:10px;padding:16px;margin:16px 0;font-size:13px;color:#E5E7EB;">
              <div><strong>Service:</strong> ${safeService}</div>
              <div><strong>Total Duration:</strong> ${durationMin} min (${inc.durationSeconds ?? 0}s)</div>
              <div><strong>Recovered at (BRT):</strong> ${timestamp}</div>
            </div>
          `,
          dashboardUrl: safeUrl,
        }),
      };
    }

    const isCritical = inc.severity === 'critical';
    return {
      subject: `${isCritical ? '[CRITICAL]' : '[ALERT]'} ${inc.title}`,
      html: IncidentPolicy.wrapDarkGoldLayout({
        badge: inc.severity.toUpperCase(),
        badgeColor: isCritical ? '#F87171' : '#FBBF24',
        title: safeTitle,
        bodyHtml: `
          <p style="color:#D1D5DB;line-height:1.6;">Yesode Observatory detected a failure that requires attention:</p>
          <div style="background:#0B0D12;border:1px solid rgba(248,113,113,0.28);border-radius:10px;padding:16px;margin:16px 0;font-size:13px;color:#E5E7EB;">
            <div><strong>Application:</strong> ${safeService}</div>
            <div><strong>Type:</strong> ${HtmlSanitizer.escape(inc.incidentKind)}</div>
            <div><strong>Identified Cause:</strong> ${safeCause}</div>
            <div><strong>Detected at (BRT):</strong> ${timestamp}</div>
            ${params.extraDetails ? `<div><strong>Details:</strong> ${HtmlSanitizer.escape(params.extraDetails)}</div>` : ''}
          </div>
          <p style="color:#9CA3AF;font-size:12px;">Anti-spam protection active: identical notifications are suppressed during the cooldown window until recovery.</p>
        `,
        dashboardUrl: safeUrl,
      }),
    };
  }

  private static wrapDarkGoldLayout(params: {
    badge: string;
    badgeColor: string;
    title: string;
    bodyHtml: string;
    dashboardUrl: string;
  }): string {
    return `
      <div style="background:#08090C;padding:32px 16px;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#F3F4F6;">
        <div style="max-width:600px;margin:0 auto;background:#12141A;border:1px solid rgba(196,169,98,0.28);border-radius:16px;padding:28px;">
          <div style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:0.08em;color:${params.badgeColor};border:1px solid ${params.badgeColor}55;background:${params.badgeColor}1A;margin-bottom:14px;">
            ${params.badge}
          </div>
          <h1 style="margin:0 0 12px 0;font-size:20px;color:#FFFFFF;letter-spacing:-0.02em;">${params.title}</h1>
          ${params.bodyHtml}
          <div style="margin-top:22px;">
            <a href="${params.dashboardUrl}" style="display:inline-block;padding:11px 18px;border-radius:10px;background:#C4A962;color:#0A0F1C;font-weight:700;font-size:13px;text-decoration:none;">
              Open Yesode Observatory
            </a>
          </div>
          <hr style="border:none;border-top:1px solid rgba(255,255,255,0.08);margin:24px 0 14px 0;" />
          <div style="font-size:11px;color:#6B7280;">
            Yesode Monitor • alerts@yesode.com • Zero-Budget Observability Infrastructure
          </div>
        </div>
      </div>
    `;
  }
}

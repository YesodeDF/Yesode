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
          title: `[INDISPONÍVEL] ${check.serviceSlug} fora do ar`,
          identifiedCause:
            check.failureReason ||
            `HTTP status ${check.httpStatus ?? 'timeout'} confirmado em ${effectiveFailures} verificações consecutivas.`,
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
            title: `[FALHA DE BANCO] Comunicação com Postgres/Supabase falhou em ${check.serviceSlug}`,
            identifiedCause:
              check.failureReason ||
              `Probe de banco retornou status '${check.dbStatus}' (HTTP ${check.httpStatus ?? 'N/A'}).`,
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
            title: `[FALHA DE STORAGE] Erro no armazenamento em ${check.serviceSlug}`,
            identifiedCause: check.failureReason || 'Falha reportada na verificação de storage externo.',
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
        title: `[LATÊNCIA CRÍTICA] Degradação de resposta em ${check.serviceSlug}`,
        identifiedCause: `HTTP: ${check.httpLatencyMs ?? 'N/A'}ms (crit ${settings.httpLatencyCritMs}ms) | Banco: ${check.dbLatencyMs ?? 'N/A'}ms (crit ${settings.dbLatencyCritMs}ms).`,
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
    const timestamp = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const safeUrl = HtmlSanitizer.escape(params.dashboardUrl);

    if (params.mode === 'manual_test') {
      return {
        subject: '[YESODE OBSERVATORY] Teste de Entrega de Alertas (@yesode.com)',
        html: IncidentPolicy.wrapDarkGoldLayout({
          badge: 'TESTE DE ENTREGA',
          badgeColor: '#C4A962',
          title: 'Canal de Alertas Operacional',
          bodyHtml: `
            <p style="color:#D1D5DB;line-height:1.6;">Este e-mail confirma que a identidade <strong>alerts@yesode.com</strong> via Resend está comunicando corretamente com os destinatários configurados no Yesode Observatory.</p>
            <p style="color:#9CA3AF;font-size:13px;">Data/Hora (BRT): <strong>${timestamp}</strong></p>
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
        subject: `[NORMALIZADO] ${inc.serviceSlug} recuperado (${inc.incidentKind})`,
        html: IncidentPolicy.wrapDarkGoldLayout({
          badge: 'NORMALIZADO',
          badgeColor: '#34D399',
          title: `Serviço Recuperado: ${safeService}`,
          bodyHtml: `
            <p style="color:#D1D5DB;line-height:1.6;">O incidente <strong>${safeTitle}</strong> foi encerrado automaticamente após confirmação de saúde operacional.</p>
            <div style="background:#0B0D12;border:1px solid rgba(52,211,153,0.25);border-radius:10px;padding:16px;margin:16px 0;font-size:13px;color:#E5E7EB;">
              <div><strong>Serviço:</strong> ${safeService}</div>
              <div><strong>Duração Total:</strong> ${durationMin} min (${inc.durationSeconds ?? 0}s)</div>
              <div><strong>Normalizado em (BRT):</strong> ${timestamp}</div>
            </div>
          `,
          dashboardUrl: safeUrl,
        }),
      };
    }

    const isCritical = inc.severity === 'critical';
    return {
      subject: `${isCritical ? '[CRÍTICO]' : '[ALERTA]'} ${inc.title}`,
      html: IncidentPolicy.wrapDarkGoldLayout({
        badge: inc.severity.toUpperCase(),
        badgeColor: isCritical ? '#F87171' : '#FBBF24',
        title: safeTitle,
        bodyHtml: `
          <p style="color:#D1D5DB;line-height:1.6;">O Yesode Observatory detectou uma falha que requer atenção:</p>
          <div style="background:#0B0D12;border:1px solid rgba(248,113,113,0.28);border-radius:10px;padding:16px;margin:16px 0;font-size:13px;color:#E5E7EB;">
            <div><strong>Aplicação:</strong> ${safeService}</div>
            <div><strong>Tipo:</strong> ${HtmlSanitizer.escape(inc.incidentKind)}</div>
            <div><strong>Causa Identificada:</strong> ${safeCause}</div>
            <div><strong>Detectado em (BRT):</strong> ${timestamp}</div>
            ${params.extraDetails ? `<div><strong>Detalhes:</strong> ${HtmlSanitizer.escape(params.extraDetails)}</div>` : ''}
          </div>
          <p style="color:#9CA3AF;font-size:12px;">Proteção anti-spam ativa: novas notificações idênticas ficam suprimidas durante a janela de cooldown até a normalização.</p>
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
              Abrir Yesode Observatory
            </a>
          </div>
          <hr style="border:none;border-top:1px solid rgba(255,255,255,0.08);margin:24px 0 14px 0;" />
          <div style="font-size:11px;color:#6B7280;">
            Yesode Monitor • alerts@yesode.com • Infraestrutura Zero-Budget Observability
          </div>
        </div>
      </div>
    `;
  }
}

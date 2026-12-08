import type {
  DbStatus,
  HealthCheckInsert,
  HealthCheckRecord,
  ObservatoryServiceRecord,
  SchedulerSource,
  ServiceStatus,
  StorageStatus,
  TriggerType,
  VisitRecordInsert,
} from '../domain/entities/ObservatoryTypes.ts';
import type { ILegacyAnalyticsSyncPort } from '../domain/ObservatoryPorts.ts';
import type { IObservatoryStoragePort } from '../domain/ObservatoryPorts.ts';
import type { ITelemetryBufferPort } from '../domain/ObservatoryPorts.ts';
import { BudgetGuardService } from '../domain/services/BudgetGuardService.ts';
import { ErrorFingerprinter } from '../domain/services/ErrorFingerprinter.ts';
import { IncidentPolicy } from '../domain/services/IncidentPolicy.ts';
import { PrivacySanitizer } from '../domain/services/PrivacySanitizer.ts';
import type { RequestSignerPort } from './ports/RequestSignerPort.ts';
import type { AlertDispatcherService } from './AlertDispatcherService.ts';
import type { RunDailyRollupAndRetentionUseCase } from './RunDailyRollupAndRetentionUseCase.ts';

interface RemoteHealthPayload {
  status?: string;
  code?: string;
  error?: string;
  db?: { status?: string; latencyMs?: number; error?: string };
  storage?: { status?: string; error?: string };
  operatingMode?: string;
  releaseVersion?: string;
  version?: string;
}

export class RunScheduledChecksUseCase {
  private readonly storage: IObservatoryStoragePort;
  private readonly alerts: AlertDispatcherService;
  private readonly buffer: ITelemetryBufferPort;
  private readonly movenSync: ILegacyAnalyticsSyncPort | null;
  private readonly dailyMaintenance: RunDailyRollupAndRetentionUseCase | null;
  private readonly requestSigner: RequestSignerPort | null;

  constructor(
    storage: IObservatoryStoragePort,
    alerts: AlertDispatcherService,
    buffer: ITelemetryBufferPort,
    movenSync: ILegacyAnalyticsSyncPort | null = null,
    dailyMaintenance: RunDailyRollupAndRetentionUseCase | null = null,
    requestSigner: RequestSignerPort | null = null,
  ) {
    this.storage = storage;
    this.alerts = alerts;
    this.buffer = buffer;
    this.movenSync = movenSync;
    this.dailyMaintenance = dailyMaintenance;
    this.requestSigner = requestSigner;
  }

  public async execute(params: {
    schedulerSource: SchedulerSource;
    triggerType: TriggerType;
    expectedAt?: string;
  }): Promise<{
    runId: number;
    durationMs: number;
    billableMinutesEstimate: number;
    drainedVisits: number;
    drainedErrors: number;
    dailyMaintenanceRan: boolean;
    results: HealthCheckRecord[];
    failuresDetected: number;
  }> {
    const startMs = Date.now();
    const expectedAt = params.expectedAt || new Date(startMs).toISOString();
    const run = await this.storage.createSchedulerRun(params.schedulerSource, expectedAt);

    // 1. Drain buffered frontend telemetry from Redis in a single batch
    let drainedVisits = 0;
    let drainedErrors = 0;
    try {
      const queued = await this.buffer.drainCollectEvents(1000);
      const visitsBatch: VisitRecordInsert[] = [];
      for (const item of queued) {
        if (item.kind === 'visit') {
          visitsBatch.push(item.visit);
        } else if (item.kind === 'browser_error') {
          const existingList = await this.storage.listErrorGroups({
            serviceSlug: item.serviceSlug,
            limit: 40,
          });
          const existingGroup = existingList.find((g) => g.fingerprint === item.fingerprint);
          const adjustedSeverity = ErrorFingerprinter.classifySeverity({
            serviceSlug: item.serviceSlug,
            originChannel: 'browser',
            requestedSeverity: item.severity,
            errorName: item.errorName,
            message: item.sanitizedMessage,
            diagnosticCode: item.diagnosticCode || undefined,
            existingOccurrencesCount: existingGroup?.occurrencesCount ?? 0,
          });

          await this.storage.recordErrorEvent({
            serviceSlug: item.serviceSlug,
            environment: item.environment,
            originChannel: 'browser',
            severity: adjustedSeverity,
            errorName: item.errorName,
            normalizedMessage: item.normalizedMessage,
            sanitizedMessage: item.sanitizedMessage,
            sanitizedStack: item.sanitizedStack,
            routePath: item.routePath,
            browserAgentSummary: item.browserAgentSummary,
            releaseVersion: item.releaseVersion,
            fingerprint: item.fingerprint,
            diagnosticMeta: item.diagnosticMeta,
          });
          drainedErrors++;
        }
      }
      if (visitsBatch.length > 0) {
        drainedVisits = await this.storage.recordVisitsBatch(visitsBatch);
      }
    } catch {
      // Non-blocking drain error
    }

    const [services, settings, counters, storageMb, sentToday] = await Promise.all([
      this.storage.listServices(),
      this.storage.getSettings(),
      this.buffer.getMonthlyCounters(),
      this.storage.estimateDatabaseSizeMb(),
      this.storage.countSentNotificationsTodayUtc(),
    ]);

    const budget = BudgetGuardService.evaluateBudget({
      counters,
      storageEstimateMb: storageMb,
      resendEmailsToday: sentToday,
      settings,
      bufferBackend: this.buffer.backendKind,
    });

    const enabledServices = services.filter((s) => s.isEnabled);
    const results: HealthCheckRecord[] = [];
    let failuresDetected = 0;

    try {
      const checks = await Promise.all(
        enabledServices.map((svc) =>
          this.probeServiceWithRetry(svc, params.triggerType, settings.httpLatencyWarnMs, settings.dbLatencyWarnMs)
        )
      );

      for (let i = 0; i < enabledServices.length; i++) {
        const svc = enabledServices[i];
        const checkInput = checks[i];
        const recorded = await this.storage.recordHealthCheck(checkInput);
        results.push(recorded);

        const isFailure =
          checkInput.overallStatus === 'offline' ||
          (svc.hasRemoteDb && checkInput.dbStatus === 'error') ||
          (svc.hasCloudStorage && checkInput.storageStatus === 'error');

        if (isFailure) failuresDetected++;

        const nextConsecutiveFailures = isFailure ? svc.consecutiveFailures + 1 : 0;

        await this.storage.updateServiceSnapshot({
          slug: svc.slug,
          status: checkInput.overallStatus,
          consecutiveFailures: nextConsecutiveFailures,
          httpLatencyMs: checkInput.httpLatencyMs,
          dbLatencyMs: checkInput.dbLatencyMs,
          releaseVersion: checkInput.releaseVersion,
          operatingMode: checkInput.operatingMode,
          checkedAt: recorded.checkedAt,
        });

        const evaluation = IncidentPolicy.evaluateHealthCheck({
          check: checkInput,
          previousConsecutiveFailures: svc.consecutiveFailures,
          hasRemoteDb: svc.hasRemoteDb,
          hasCloudStorage: svc.hasCloudStorage,
          settings,
        });

        for (const candidate of evaluation.shouldOpenOrConfirm) {
          const { incident, isNewlyOpened } = await this.storage.openOrConfirmIncident(candidate);
          await this.alerts.notifyIncidentOpenedOrConfirmed({
            incident,
            isNewlyOpened,
            reason: candidate.identifiedCause,
          });
        }

        if (evaluation.kindsToResolve.length > 0) {
          const resolvedIncidents = await this.storage.resolveOpenIncidentsByKind(
            svc.slug,
            evaluation.kindsToResolve
          );
          for (const resolved of resolvedIncidents) {
            await this.alerts.notifyIncidentRecovered(resolved);
          }
        }
      }

      if (this.movenSync && budget.level !== 'survival_90') {
        try {
          const days = await this.movenSync.fetchDailySummary();
          for (const day of days) {
            await this.storage.upsertDailyRollup({
              serviceSlug: 'moven',
              rollupDate: day.rollupDate,
              uniqueVisitors: day.uniqueVisitors,
              pageviews: null,
              engagedInterestCount: day.engagedInterestCount,
              mobilePageviews: null,
              tabletPageviews: null,
              desktopPageviews: null,
              topRoutes: [],
              topSources: day.topSources,
              topCampaigns: [],
              healthChecksTotal: 0,
              healthChecksOk: 0,
              avgHttpLatencyMs: null,
              avgDbLatencyMs: null,
            });
          }
        } catch {
          // Non-blocking sync
        }
      }

      // Idempotent Daily Rollup & Retention inside the 06:07 UTC window (no Vercel Cron needed)
      let dailyMaintenanceRan = false;
      const nowUtc = new Date();
      const todayUtc = nowUtc.toISOString().slice(0, 10);
      if (this.dailyMaintenance && nowUtc.getUTCHours() >= 6) {
        const lastRollupDate = await this.buffer.getLastDailyRollupDate();
        if (lastRollupDate !== todayUtc) {
          await this.dailyMaintenance.execute();
          await this.buffer.setLastDailyRollupDate(todayUtc);
          dailyMaintenanceRan = true;
        }
      }

      // Update Redis Watchdog heartbeat so 5-min UptimeRobot monitor never wakes Neon
      if (params.schedulerSource === 'github_actions') {
        await this.buffer.setWatchdogHeartbeat(Math.floor(Date.now() / 1000), 172800);
        await this.buffer.incrementMonthlyCounter('cronRuns', 1);
      } else {
        await this.buffer.incrementMonthlyCounter('neonWakeupsEstimate', 1);
      }

      if (budget.level === 'survival_90') {
        const monthKey = todayUtc.slice(0, 7);
        const alreadySent = await this.buffer.wasBudgetAlertSent(monthKey);
        if (!alreadySent) {
          const { incident, isNewlyOpened } = await this.storage.openOrConfirmIncident({
            dedupKey: `yesode:budget_90:${monthKey}`,
            serviceSlug: 'yesode',
            incidentKind: 'high_latency',
            severity: 'warning',
            title: `[BUDGET 90%] Protection Mode Enabled (${budget.maxPercentUsed}%)`,
            identifiedCause: `Estimated usage near free-tier ceiling (Neon ${budget.neonEstimatedCuhMonth}/${budget.neonCuhLimit} CU-h, Upstash ${budget.upstashCommandsMonth}/${budget.upstashCommandsLimit} cmds). Pageviews temporarily suspended; health checks preserved.`,
          });
          await this.alerts.notifyIncidentOpenedOrConfirmed({
            incident,
            isNewlyOpened,
            reason: 'Automatic free-tier budget protection (90%).',
          });
          await this.buffer.markBudgetAlertSent(monthKey);
        }
      }

      const durationMs = Date.now() - startMs;
      const billableMinutesEstimate = Math.max(1, Math.ceil(durationMs / 60_000));

      await this.storage.finishSchedulerRun({
        id: run.id,
        status: failuresDetected > 0 ? 'partial_failure' : 'success',
        servicesChecked: enabledServices.length,
        failuresDetected,
        durationMs,
        errorSummary: failuresDetected > 0 ? `${failuresDetected} service(s) failed.` : null,
      });

      return {
        runId: run.id,
        durationMs,
        billableMinutesEstimate,
        drainedVisits,
        drainedErrors,
        dailyMaintenanceRan,
        results,
        failuresDetected,
      };
    } catch (err: unknown) {
      const durationMs = Date.now() - startMs;
      await this.storage.finishSchedulerRun({
        id: run.id,
        status: 'failed',
        servicesChecked: results.length,
        failuresDetected,
        durationMs,
        errorSummary: PrivacySanitizer.sanitizeDiagnosticText(
          err instanceof Error ? err.message : 'Erro interno no scheduler',
          500
        ),
      });
      throw err;
    }
  }

  private async probeServiceWithRetry(
    service: ObservatoryServiceRecord,
    triggerType: TriggerType,
    httpWarnMs: number,
    dbWarnMs: number
  ): Promise<HealthCheckInsert> {
    if (service.slug === 'yesode') {
      return this.probeYesodeSelf(triggerType, httpWarnMs, dbWarnMs);
    }

    const first = await this.probeRemoteService(service, triggerType, httpWarnMs, dbWarnMs);
    if (first.overallStatus !== 'offline' && first.dbStatus !== 'error' && first.storageStatus !== 'error') {
      return first;
    }

    await new Promise((resolve) => setTimeout(resolve, 1500));
    return this.probeRemoteService(service, triggerType, httpWarnMs, dbWarnMs);
  }

  private async probeYesodeSelf(
    triggerType: TriggerType,
    httpWarnMs: number,
    dbWarnMs: number
  ): Promise<HealthCheckInsert> {
    const dbPing = await this.storage.ping();
    const dbStatus: DbStatus = dbPing.ok
      ? dbPing.latencyMs >= dbWarnMs
        ? 'degraded'
        : 'ok'
      : 'error';
    const overallStatus: Exclude<ServiceStatus, 'unknown'> = !dbPing.ok
      ? 'degraded'
      : dbStatus === 'degraded' || dbPing.latencyMs >= httpWarnMs
      ? 'degraded'
      : 'online';

    return {
      serviceSlug: 'yesode',
      triggerType,
      overallStatus,
      httpStatus: 200,
      httpLatencyMs: dbPing.latencyMs,
      dbStatus,
      dbLatencyMs: dbPing.latencyMs,
      storageStatus: 'not_applicable',
      operatingMode: 'active',
      releaseVersion: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || null,
      failureReason: dbPing.error ? PrivacySanitizer.sanitizeDiagnosticText(dbPing.error, 400) : null,
    };
  }

  private async probeRemoteService(
    service: ObservatoryServiceRecord,
    triggerType: TriggerType,
    httpWarnMs: number,
    dbWarnMs: number
  ): Promise<HealthCheckInsert> {
    const start = Date.now();
    const secret = this.requestSigner?.getServiceSecret(service.slug) ?? null;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'Yesode-Observatory/1.0',
      ...(secret && this.requestSigner
        ? this.requestSigner.signOutgoingHeaders(service.slug, secret, '')
        : {}),
    };

    try {
      const response = await fetch(service.healthUrl, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(8000),
      });
      const httpLatencyMs = Date.now() - start;
      const httpStatus = response.status;

      let payload: RemoteHealthPayload | null = null;
      const ct = (response.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('application/json')) {
        payload = (await response.json().catch(() => null)) as RemoteHealthPayload | null;
      }

      const isHmacAuthError = httpStatus === 401 || httpStatus === 403;

      const dbStatus: DbStatus = !service.hasRemoteDb
        ? 'not_applicable'
        : isHmacAuthError
        ? 'degraded'
        : payload?.db?.status === 'ok'
        ? (payload.db.latencyMs ?? 0) >= dbWarnMs
          ? 'degraded'
          : 'ok'
        : payload?.db?.status === 'degraded'
        ? 'degraded'
        : payload?.db?.status === 'error'
        ? 'error'
        : response.ok
        ? 'ok'
        : 'error';

      const storageStatus: StorageStatus = !service.hasCloudStorage
        ? 'not_applicable'
        : isHmacAuthError
        ? 'degraded'
        : payload?.storage?.status === 'ok'
        ? 'ok'
        : payload?.storage?.status === 'degraded'
        ? 'degraded'
        : payload?.storage?.status === 'error'
        ? 'error'
        : response.ok
        ? 'ok'
        : 'error';

      const operatingMode = payload?.operatingMode || null;
      const releaseVersion = payload?.releaseVersion || payload?.version || null;

      let overallStatus: Exclude<ServiceStatus, 'unknown'> = 'online';
      let failureReason: string | null = null;

      if (isHmacAuthError) {
        overallStatus = 'degraded';
        const authCode = payload?.code ? String(payload.code) : '';
        if (!secret) {
          failureReason = `HTTP ${httpStatus}: chave HMAC ausente em OBSERVATORY_HMAC_KEYS_JSON no Yesode para '${service.slug}'.`;
        } else if (authCode === 'hmac_secret_not_configured') {
          failureReason = `HTTP ${httpStatus} (hmac_secret_not_configured): variável OBSERVATORY_SERVICE_SECRET* não configurada na Vercel de '${service.slug}'.`;
        } else if (authCode === 'signature_mismatch') {
          failureReason = `HTTP ${httpStatus} (signature_mismatch): segredo HMAC de '${service.slug}' diverge entre o Yesode e este projeto.`;
        } else if (authCode) {
          failureReason = `HTTP ${httpStatus} (${authCode}): falha de autenticação HMAC com '${service.slug}'.`;
        } else {
          failureReason = `HTTP ${httpStatus}: falha de autenticação HMAC (confira OBSERVATORY_SERVICE_SECRET* na Vercel de '${service.slug}' e OBSERVATORY_HMAC_KEYS_JSON no Yesode).`;
        }
        failureReason = PrivacySanitizer.sanitizeDiagnosticText(failureReason, 400);
      } else if (!response.ok) {
        overallStatus = 'offline';
        failureReason = payload?.db?.error
          ? PrivacySanitizer.sanitizeDiagnosticText(payload.db.error, 400)
          : `Endpoint retornou HTTP ${httpStatus}`;
      } else if (dbStatus === 'error' || storageStatus === 'error') {
        overallStatus = 'degraded';
        failureReason = PrivacySanitizer.sanitizeDiagnosticText(
          payload?.db?.error || payload?.storage?.error || 'Falha de dependência interna reportada.',
          400
        );
      } else if (operatingMode === 'maintenance') {
        overallStatus = 'maintenance';
      } else if (dbStatus === 'degraded' || storageStatus === 'degraded' || httpLatencyMs >= httpWarnMs) {
        overallStatus = 'degraded';
      }

      return {
        serviceSlug: service.slug,
        triggerType,
        overallStatus,
        httpStatus,
        httpLatencyMs,
        dbStatus,
        dbLatencyMs: typeof payload?.db?.latencyMs === 'number' ? payload.db.latencyMs : null,
        storageStatus,
        operatingMode,
        releaseVersion,
        failureReason,
      };
    } catch (err: unknown) {
      const isTimeout = err instanceof Error && err.name === 'TimeoutError';
      const errMsg = err instanceof Error ? err.message : 'Erro de rede';
      return {
        serviceSlug: service.slug,
        triggerType,
        overallStatus: 'offline',
        httpStatus: null,
        httpLatencyMs: Date.now() - start,
        dbStatus: service.hasRemoteDb ? 'error' : 'not_applicable',
        dbLatencyMs: null,
        storageStatus: service.hasCloudStorage ? 'error' : 'not_applicable',
        operatingMode: null,
        releaseVersion: null,
        failureReason: PrivacySanitizer.sanitizeDiagnosticText(
          isTimeout ? 'Timeout after 8000ms' : errMsg,
          400
        ),
      };
    }
  }
}

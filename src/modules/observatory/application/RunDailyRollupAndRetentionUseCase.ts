import type { ILegacyAnalyticsSyncPort } from '../domain/ports/ILegacyAnalyticsSyncPort.ts';
import type { IObservatoryStoragePort } from '../domain/ports/IObservatoryStoragePort.ts';
import type { AlertDispatcherService } from './AlertDispatcherService.ts';

export class RunDailyRollupAndRetentionUseCase {
  private readonly storage: IObservatoryStoragePort;
  private readonly alerts: AlertDispatcherService;
  private readonly movenSync: ILegacyAnalyticsSyncPort | null;

  constructor(
    storage: IObservatoryStoragePort,
    alerts: AlertDispatcherService,
    movenSync: ILegacyAnalyticsSyncPort | null = null
  ) {
    this.storage = storage;
    this.alerts = alerts;
    this.movenSync = movenSync;
  }

  public async execute(): Promise<{
    aggregatedDates: string[];
    purged: {
      deletedVisits: number;
      deletedHealthChecks: number;
      deletedErrorOccurrences: number;
      deletedSchedulerRuns: number;
      deletedGuards: number;
    };
    schedulerStale: boolean;
  }> {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const yesterdayIso = new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10);

    await this.storage.aggregateVisitsAndHealthForDate(yesterdayIso);
    await this.storage.aggregateVisitsAndHealthForDate(todayIso);

    if (this.movenSync) {
      try {
        const days = await this.movenSync.fetchDailySummary();
        for (const day of days) {
          await this.storage.upsertDailyRollup({
            serviceSlug: 'moven',
            rollupDate: day.rollupDate,
            uniqueVisitors: day.uniqueVisitors,
            pageviews: day.uniqueVisitors,
            engagedInterestCount: day.engagedInterestCount,
            mobilePageviews: 0,
            tabletPageviews: 0,
            desktopPageviews: 0,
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

    const settings = await this.storage.getSettings();
    const purged = await this.storage.purgeExpiredRawRecords(settings.rawRetentionDays);

    // Dead-man's switch: detect inactive scheduler
    const lastRun = await this.storage.getLastSchedulerRun();
    const staleThresholdMs = settings.schedulerStaleMinutes * 60_000;
    const schedulerStale =
      !lastRun || Date.now() - Date.parse(lastRun.startedAt) > staleThresholdMs;

    if (schedulerStale) {
      const lastLabel = lastRun ? lastRun.startedAt : 'nenhuma execução registrada';
      const { incident, isNewlyOpened } = await this.storage.openOrConfirmIncident({
        dedupKey: 'yesode:scheduler_inactive',
        serviceSlug: 'yesode',
        incidentKind: 'scheduler_inactive',
        severity: 'critical',
        title: '[AGENDADOR INATIVO] Verificações automáticas não executadas no prazo',
        identifiedCause: `Nenhuma execução do agendador nos últimos ${settings.schedulerStaleMinutes} min (última: ${lastLabel}).`,
      });
      await this.alerts.notifyIncidentOpenedOrConfirmed({
        incident,
        isNewlyOpened,
        reason: 'Detecção de agendador inativo pelo Guardião Diário.',
      });
    } else {
      const resolved = await this.storage.resolveOpenIncidentsByKind('yesode', ['scheduler_inactive']);
      for (const inc of resolved) {
        await this.alerts.notifyIncidentRecovered(inc);
      }
    }

    return {
      aggregatedDates: [yesterdayIso, todayIso],
      purged,
      schedulerStale,
    };
  }
}

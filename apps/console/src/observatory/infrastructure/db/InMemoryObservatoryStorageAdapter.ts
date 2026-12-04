import type {
  AdminUserPublicSummary,
  AdminUserRecord,
  AnalyticsSummaryResponse,
  DailyRollupRecord,
  ErrorEventInput,
  ErrorGroupRecord,
  ErrorInvestigationStatus,
  ErrorOccurrenceRecord,
  HealthCheckInsert,
  HealthCheckRecord,
  IncidentKind,
  IncidentRecord,
  NotificationLogInsert,
  NotificationLogRecord,
  ObservatoryServiceRecord,
  ObservatorySettingsRecord,
  RefreshTokenRecord,
  SchedulerRunRecord,
  SchedulerRunStatus,
  SchedulerSource,
  ServiceSlug,
  ServiceStatus,
  ServiceUptimeSummary,
  VisitRecordInsert,
} from '../../domain/entities/ObservatoryTypes.ts';
import type {
  IObservatoryStoragePort,
  OpenOrConfirmIncidentInput,
  UpsertIncidentResult,
} from '../../domain/ObservatoryPorts.ts';

/**
 * In-memory test adapter implementing IObservatoryStoragePort for deterministic
 * unit and integration tests without requiring external database credentials.
 */
export class InMemoryObservatoryStorageAdapter implements IObservatoryStoragePort {
  public services: ObservatoryServiceRecord[];
  public healthChecks: HealthCheckRecord[] = [];
  public schedulerRuns: SchedulerRunRecord[] = [];
  public visits: VisitRecordInsert[] = [];
  public rollups: DailyRollupRecord[] = [];
  public errorGroups: ErrorGroupRecord[] = [];
  public errorOccurrences: ErrorOccurrenceRecord[] = [];
  public incidents: IncidentRecord[] = [];
  public notifications: NotificationLogRecord[] = [];
  public guards = new Map<string, { kind: string; counter: number; expiresAtMs: number }>();
  public adminUsers: AdminUserRecord[] = [];
  public refreshTokens: RefreshTokenRecord[] = [];
  public securityConfig = new Map<string, string>();
  public settings: ObservatorySettingsRecord;

  private seq = 1;

  constructor() {
    const now = new Date().toISOString();
    this.services = [
      {
        slug: 'yesode',
        displayName: 'Yesode Institucional',
        baseUrl: 'https://yesode.com',
        healthUrl: 'https://yesode.com/api/health',
        hasRemoteDb: true,
        hasCloudStorage: false,
        currentStatus: 'unknown',
        consecutiveFailures: 0,
        lastHttpLatencyMs: null,
        lastDbLatencyMs: null,
        lastReleaseVersion: null,
        lastOperatingMode: null,
        lastCheckedAt: null,
        isEnabled: true,
        updatedAt: now,
      },
      {
        slug: 'yesode-labs',
        displayName: 'Yesode Labs',
        baseUrl: 'https://labs.yesode.com',
        healthUrl: 'https://labs.yesode.com/api/health',
        hasRemoteDb: false,
        hasCloudStorage: false,
        currentStatus: 'unknown',
        consecutiveFailures: 0,
        lastHttpLatencyMs: null,
        lastDbLatencyMs: null,
        lastReleaseVersion: null,
        lastOperatingMode: null,
        lastCheckedAt: null,
        isEnabled: false,
        updatedAt: now,
      },
      {
        slug: 'yesode-console',
        displayName: 'Yesode Console',
        baseUrl: 'https://console.yesode.com',
        healthUrl: 'https://console.yesode.com/api/health',
        hasRemoteDb: false,
        hasCloudStorage: false,
        currentStatus: 'unknown',
        consecutiveFailures: 0,
        lastHttpLatencyMs: null,
        lastDbLatencyMs: null,
        lastReleaseVersion: null,
        lastOperatingMode: null,
        lastCheckedAt: null,
        isEnabled: false,
        updatedAt: now,
      },
      {
        slug: 'yesode-portal',
        displayName: 'Yesode Portal',
        baseUrl: 'https://portal.yesode.com',
        healthUrl: 'https://portal.yesode.com/api/health',
        hasRemoteDb: true,
        hasCloudStorage: true,
        currentStatus: 'unknown',
        consecutiveFailures: 0,
        lastHttpLatencyMs: null,
        lastDbLatencyMs: null,
        lastReleaseVersion: null,
        lastOperatingMode: null,
        lastCheckedAt: null,
        isEnabled: false,
        updatedAt: now,
      },
      {
        slug: 'moven',
        displayName: 'Moven Oficial',
        baseUrl: 'https://moven-two.vercel.app',
        healthUrl: 'https://moven-two.vercel.app/api/health',
        hasRemoteDb: true,
        hasCloudStorage: false,
        currentStatus: 'unknown',
        consecutiveFailures: 0,
        lastHttpLatencyMs: null,
        lastDbLatencyMs: null,
        lastReleaseVersion: null,
        lastOperatingMode: null,
        lastCheckedAt: null,
        isEnabled: true,
        updatedAt: now,
      },
      {
        slug: 'see-you',
        displayName: 'See You',
        baseUrl: 'https://see-you-woad.vercel.app',
        healthUrl: 'https://see-you-woad.vercel.app/api/health',
        hasRemoteDb: true,
        hasCloudStorage: true,
        currentStatus: 'unknown',
        consecutiveFailures: 0,
        lastHttpLatencyMs: null,
        lastDbLatencyMs: null,
        lastReleaseVersion: null,
        lastOperatingMode: null,
        lastCheckedAt: null,
        isEnabled: true,
        updatedAt: now,
      },
      {
        slug: 'wedding-web',
        displayName: 'Wedding Web',
        baseUrl: 'https://wedding-kohl-omega.vercel.app',
        healthUrl: 'https://wedding-kohl-omega.vercel.app/api/health',
        hasRemoteDb: false,
        hasCloudStorage: false,
        currentStatus: 'unknown',
        consecutiveFailures: 0,
        lastHttpLatencyMs: null,
        lastDbLatencyMs: null,
        lastReleaseVersion: null,
        lastOperatingMode: null,
        lastCheckedAt: null,
        isEnabled: true,
        updatedAt: now,
      },
      {
        slug: 'wedding-photos',
        displayName: 'Wedding Photos',
        baseUrl: 'https://wedding-kohl-omega.vercel.app/photos',
        healthUrl: 'https://wedding-kohl-omega.vercel.app/photos/api/health',
        hasRemoteDb: false,
        hasCloudStorage: false,
        currentStatus: 'unknown',
        consecutiveFailures: 0,
        lastHttpLatencyMs: null,
        lastDbLatencyMs: null,
        lastReleaseVersion: null,
        lastOperatingMode: null,
        lastCheckedAt: null,
        isEnabled: true,
        updatedAt: now,
      },
    ];

    this.settings = {
      id: 'global',
      alertRecipients: ['filipe.nogueira@yesode.com'],
      cooldownMinutes: 60,
      dailyEmailBudget: 25,
      httpLatencyWarnMs: 1500,
      httpLatencyCritMs: 4000,
      dbLatencyWarnMs: 800,
      dbLatencyCritMs: 2500,
      schedulerStaleMinutes: 70,
      rawRetentionDays: 30,
      weeklyReportEnabled: true,
      updatedAt: now,
    };
  }

  private nextId(): number {
    return this.seq++;
  }

  public async ping(): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
    return { ok: true, latencyMs: 1 };
  }

  public async listServices(): Promise<ObservatoryServiceRecord[]> {
    return this.services.map((s) => ({ ...s }));
  }

  public async updateServiceSnapshot(params: {
    slug: ServiceSlug;
    status: ServiceStatus;
    consecutiveFailures: number;
    httpLatencyMs: number | null;
    dbLatencyMs: number | null;
    releaseVersion: string | null;
    operatingMode: string | null;
    checkedAt: string;
  }): Promise<void> {
    const svc = this.services.find((s) => s.slug === params.slug);
    if (!svc) return;
    svc.currentStatus = params.status;
    svc.consecutiveFailures = params.consecutiveFailures;
    svc.lastHttpLatencyMs = params.httpLatencyMs;
    svc.lastDbLatencyMs = params.dbLatencyMs;
    if (params.releaseVersion) svc.lastReleaseVersion = params.releaseVersion;
    if (params.operatingMode) svc.lastOperatingMode = params.operatingMode;
    svc.lastCheckedAt = params.checkedAt;
    svc.updatedAt = new Date().toISOString();
  }

  public async recordHealthCheck(input: HealthCheckInsert): Promise<HealthCheckRecord> {
    const record: HealthCheckRecord = {
      ...input,
      id: this.nextId(),
      checkedAt: input.checkedAt || new Date().toISOString(),
    };
    this.healthChecks.unshift(record);
    return record;
  }

  public async listRecentHealthChecks(limitPerService = 24): Promise<HealthCheckRecord[]> {
    const counts = new Map<ServiceSlug, number>();
    return this.healthChecks.filter((hc) => {
      const c = counts.get(hc.serviceSlug) || 0;
      if (c >= limitPerService) return false;
      counts.set(hc.serviceSlug, c + 1);
      return true;
    });
  }

  public async getUptimeSummaries30d(): Promise<ServiceUptimeSummary[]> {
    return this.services.map((svc) => {
      const checks = this.healthChecks.filter((h) => h.serviceSlug === svc.slug);
      const ok = checks.filter((h) => h.overallStatus !== 'offline').length;
      return {
        serviceSlug: svc.slug,
        totalChecks30d: checks.length,
        okChecks30d: ok,
        uptimePercent30d: checks.length > 0 ? Number(((ok / checks.length) * 100).toFixed(2)) : null,
      };
    });
  }

  public async createSchedulerRun(source: SchedulerSource, expectedAt: string): Promise<SchedulerRunRecord> {
    const run: SchedulerRunRecord = {
      id: this.nextId(),
      schedulerSource: source,
      expectedAt,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      durationMs: null,
      runStatus: 'running',
      servicesChecked: 0,
      failuresDetected: 0,
      errorSummary: null,
    };
    this.schedulerRuns.unshift(run);
    return run;
  }

  public async finishSchedulerRun(params: {
    id: number;
    status: SchedulerRunStatus;
    servicesChecked: number;
    failuresDetected: number;
    durationMs: number;
    errorSummary: string | null;
  }): Promise<void> {
    const run = this.schedulerRuns.find((r) => r.id === params.id);
    if (!run) return;
    run.finishedAt = new Date().toISOString();
    run.durationMs = params.durationMs;
    run.runStatus = params.status;
    run.servicesChecked = params.servicesChecked;
    run.failuresDetected = params.failuresDetected;
    run.errorSummary = params.errorSummary;
  }

  public async getLastSchedulerRun(): Promise<SchedulerRunRecord | null> {
    return (
      this.schedulerRuns.find(
        (r) => r.schedulerSource === 'github_actions' || r.schedulerSource === 'vercel_daily_cron'
      ) || null
    );
  }

  public async listSchedulerRuns(limit = 20): Promise<SchedulerRunRecord[]> {
    return this.schedulerRuns.slice(0, limit);
  }

  public async recordVisit(input: VisitRecordInsert): Promise<void> {
    this.visits.push({
      ...input,
      visitedAt: input.visitedAt || new Date().toISOString(),
    });
  }

  public async recordVisitsBatch(inputs: VisitRecordInsert[]): Promise<number> {
    for (const item of inputs) {
      await this.recordVisit(item);
    }
    return inputs.length;
  }

  public async upsertDailyRollup(rollup: Omit<DailyRollupRecord, 'updatedAt'>): Promise<void> {
    const idx = this.rollups.findIndex(
      (r) => r.serviceSlug === rollup.serviceSlug && r.rollupDate === rollup.rollupDate
    );
    const next: DailyRollupRecord = { ...rollup, updatedAt: new Date().toISOString() };
    if (idx >= 0) {
      this.rollups[idx] = next;
    } else {
      this.rollups.push(next);
    }
  }

  public async aggregateVisitsAndHealthForDate(dateIso: string): Promise<void> {
    for (const svc of this.services) {
      const dayVisits = this.visits.filter(
        (v) => v.serviceSlug === svc.slug && (v.visitedAt || '').slice(0, 10) === dateIso
      );
      const dayChecks = this.healthChecks.filter(
        (h) => h.serviceSlug === svc.slug && h.checkedAt.slice(0, 10) === dateIso
      );
      if (dayVisits.length === 0 && dayChecks.length === 0) continue;

      const uniqueSet = new Set(dayVisits.map((v) => v.visitorDayHmac));
      await this.upsertDailyRollup({
        serviceSlug: svc.slug,
        rollupDate: dateIso,
        uniqueVisitors: uniqueSet.size,
        pageviews: dayVisits.length,
        engagedInterestCount: 0,
        mobilePageviews: dayVisits.filter((v) => v.deviceCategory === 'mobile').length,
        tabletPageviews: dayVisits.filter((v) => v.deviceCategory === 'tablet').length,
        desktopPageviews: dayVisits.filter((v) => v.deviceCategory === 'desktop').length,
        topRoutes: [],
        topSources: [],
        topCampaigns: Array.from(
          dayVisits
            .reduce((acc, v) => {
              const label =
                v.utmMedium === 'powered_by' && v.utmSource
                  ? `powered_by:${v.utmSource}`
                  : v.qrCodeRef || v.utmCampaign || v.utmSource;
              if (label) acc.set(label, (acc.get(label) || 0) + 1);
              return acc;
            }, new Map<string, number>())
            .entries()
        ).map(([label, count]) => ({ label, count })),
        healthChecksTotal: dayChecks.length,
        healthChecksOk: dayChecks.filter((h) => h.overallStatus !== 'offline').length,
        avgHttpLatencyMs: null,
        avgDbLatencyMs: null,
      });
    }
  }

  public async getAnalyticsSummary(periodDays: number, serviceSlug?: ServiceSlug): Promise<AnalyticsSummaryResponse> {
    const cutoff = new Date(Date.now() - (periodDays - 1) * 86_400_000).toISOString().slice(0, 10);
    const filteredRollups = this.rollups.filter(
      (r) => r.rollupDate >= cutoff && (!serviceSlug || r.serviceSlug === serviceSlug)
    );
    const filteredVisits = this.visits.filter(
      (v) => (v.visitedAt || '').slice(0, 10) >= cutoff && (!serviceSlug || v.serviceSlug === serviceSlug)
    );

    const byDateSvc = new Map<string, { date: string; serviceSlug: ServiceSlug; uniqueVisitors: number; pageviews: number | null }>();
    let hasLegacyUnavailablePageviews = false;
    for (const r of filteredRollups) {
      if (r.pageviews === null) hasLegacyUnavailablePageviews = true;
      byDateSvc.set(`${r.rollupDate}|${r.serviceSlug}`, {
        date: r.rollupDate,
        serviceSlug: r.serviceSlug,
        uniqueVisitors: r.uniqueVisitors,
        pageviews: r.pageviews,
      });
    }
    const today = new Date().toISOString().slice(0, 10);
    for (const svc of this.services) {
      if (serviceSlug && svc.slug !== serviceSlug) continue;
      const tv = filteredVisits.filter((v) => v.serviceSlug === svc.slug && (v.visitedAt || '').slice(0, 10) === today);
      if (tv.length > 0) {
        const key = `${today}|${svc.slug}`;
        const prev = byDateSvc.get(key);
        byDateSvc.set(key, {
          date: today,
          serviceSlug: svc.slug,
          uniqueVisitors: Math.max(prev?.uniqueVisitors || 0, new Set(tv.map((x) => x.visitorDayHmac)).size),
          pageviews: Math.max(prev?.pageviews ?? 0, tv.length),
        });
      }
    }

    const dailySeries = Array.from(byDateSvc.values());
    const hasKnownPageviews = dailySeries.some((x) => x.pageviews !== null);
    const totalPageviews = hasKnownPageviews
      ? dailySeries.reduce((sum, x) => sum + (x.pageviews ?? 0), 0)
      : null;
    const totalUniqueVisitors = dailySeries.reduce((sum, x) => sum + x.uniqueVisitors, 0);
    const hasKnownDevices = filteredVisits.length > 0 || filteredRollups.some((r) => r.mobilePageviews !== null);
    const pbMap = new Map<
      string,
      { clicks: number; visitors: Set<string>; lastClickAt: string | null; routes: Map<string, number> }
    >();
    for (const v of filteredVisits) {
      let origin: string | null = null;
      if (v.utmMedium === 'powered_by' && v.utmSource) {
        origin = v.utmSource;
      } else if (v.qrCodeRef?.startsWith('powered_by_')) {
        origin = v.qrCodeRef.slice('powered_by_'.length).replace(/_admin$/, '').replace(/_/g, '-');
      } else if (v.referrerDomain === 'moven-two.vercel.app') {
        origin = 'moven';
      } else if (v.referrerDomain === 'wedding-kohl-omega.vercel.app') {
        origin = 'wedding-web';
      } else if (v.referrerDomain === 'see-you-woad.vercel.app') {
        origin = 'see-you';
      }
      if (!origin) continue;
      const cur = pbMap.get(origin) || {
        clicks: 0,
        visitors: new Set<string>(),
        lastClickAt: null,
        routes: new Map<string, number>(),
      };
      cur.clicks += 1;
      cur.visitors.add(v.visitorDayHmac);
      if (v.visitedAt && (!cur.lastClickAt || v.visitedAt > cur.lastClickAt)) {
        cur.lastClickAt = v.visitedAt;
      }
      cur.routes.set(v.routePath, (cur.routes.get(v.routePath) || 0) + 1);
      pbMap.set(origin, cur);
    }

    let poweredByBreakdown = Array.from(pbMap.entries())
      .map(([originService, data]) => ({
        originService,
        clicks: data.clicks,
        uniqueVisitors: data.visitors.size,
        lastClickAt: data.lastClickAt,
        discoveredRoutes: Array.from(data.routes.entries())
          .map(([label, count]) => ({ label, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 5),
      }))
      .sort((a, b) => b.uniqueVisitors - a.uniqueVisitors || b.clicks - a.clicks);

    if (poweredByBreakdown.length === 0) {
      const rollupPb = new Map<string, number>();
      for (const r of filteredRollups) {
        for (const c of r.topCampaigns || []) {
          if (c.label.startsWith('powered_by:')) {
            const origin = c.label.slice('powered_by:'.length);
            rollupPb.set(origin, (rollupPb.get(origin) || 0) + c.count);
          }
        }
      }
      poweredByBreakdown = Array.from(rollupPb.entries()).map(([originService, clicks]) => ({
        originService,
        clicks,
        uniqueVisitors: clicks,
        lastClickAt: null,
        discoveredRoutes: [],
      }));
    }

    return {
      periodDays,
      totalPageviews,
      hasLegacyUnavailablePageviews,
      totalUniqueVisitors,
      totalEngagedInterests: filteredRollups.reduce((sum, x) => sum + x.engagedInterestCount, 0),
      deviceBreakdown: hasKnownDevices
        ? {
            mobile: filteredVisits.filter((v) => v.deviceCategory === 'mobile').length,
            tablet: filteredVisits.filter((v) => v.deviceCategory === 'tablet').length,
            desktop: filteredVisits.filter((v) => v.deviceCategory === 'desktop').length,
          }
        : { mobile: null, tablet: null, desktop: null },
      dailySeries,
      topRoutes: [],
      topSources: [],
      topCampaigns: [],
      byService: [],
      poweredByBreakdown,
    };
  }

  public async purgeExpiredRawRecords(retentionDays: number): Promise<{
    deletedVisits: number;
    deletedHealthChecks: number;
    deletedErrorOccurrences: number;
    deletedSchedulerRuns: number;
    deletedGuards: number;
  }> {
    const cutoffMs = Date.now() - retentionDays * 86_400_000;
    const beforeV = this.visits.length;
    this.visits = this.visits.filter((v) => Date.parse(v.visitedAt || new Date().toISOString()) >= cutoffMs);
    const beforeH = this.healthChecks.length;
    this.healthChecks = this.healthChecks.filter((h) => Date.parse(h.checkedAt) >= cutoffMs);
    const beforeO = this.errorOccurrences.length;
    this.errorOccurrences = this.errorOccurrences.filter((o) => Date.parse(o.occurredAt) >= cutoffMs);

    let deletedGuards = 0;
    const nowMs = Date.now();
    for (const [k, v] of this.guards.entries()) {
      if (v.expiresAtMs < nowMs) {
        this.guards.delete(k);
        deletedGuards++;
      }
    }

    return {
      deletedVisits: beforeV - this.visits.length,
      deletedHealthChecks: beforeH - this.healthChecks.length,
      deletedErrorOccurrences: beforeO - this.errorOccurrences.length,
      deletedSchedulerRuns: 0,
      deletedGuards,
    };
  }

  public async recordErrorEvent(input: ErrorEventInput): Promise<{
    group: ErrorGroupRecord;
    isNewGroup: boolean;
  }> {
    const now = new Date().toISOString();
    let group = this.errorGroups.find((g) => g.fingerprint === input.fingerprint);
    const isNewGroup = !group;
    if (!group) {
      group = {
        id: this.nextId(),
        fingerprint: input.fingerprint,
        serviceSlug: input.serviceSlug,
        originChannel: input.originChannel,
        severity: input.severity,
        errorName: input.errorName,
        normalizedMessage: input.normalizedMessage,
        primaryRoute: input.routePath,
        investigationStatus: 'open',
        occurrencesCount: 1,
        firstReleaseVersion: input.releaseVersion,
        lastReleaseVersion: input.releaseVersion,
        firstSeenAt: now,
        lastSeenAt: now,
        resolvedAt: null,
      };
      this.errorGroups.unshift(group);
    } else {
      group.occurrencesCount += 1;
      group.lastSeenAt = now;
      if (group.investigationStatus === 'resolved') {
        group.investigationStatus = 'open';
        group.resolvedAt = null;
      }
      if (input.severity === 'critical') group.severity = 'critical';
    }

    this.errorOccurrences.unshift({
      id: this.nextId(),
      groupId: group.id,
      serviceSlug: input.serviceSlug,
      environment: input.environment,
      originChannel: input.originChannel,
      severity: input.severity,
      routePath: input.routePath,
      sanitizedMessage: input.sanitizedMessage,
      sanitizedStack: input.sanitizedStack,
      browserAgentSummary: input.browserAgentSummary,
      releaseVersion: input.releaseVersion,
      diagnosticMeta: input.diagnosticMeta,
      occurredAt: now,
    });

    return { group: { ...group }, isNewGroup };
  }

  public async listErrorGroups(filters?: {
    serviceSlug?: ServiceSlug;
    status?: ErrorInvestigationStatus;
    severity?: string;
    limit?: number;
  }): Promise<ErrorGroupRecord[]> {
    return this.errorGroups
      .filter((g) => (!filters?.serviceSlug || g.serviceSlug === filters.serviceSlug))
      .filter((g) => (!filters?.status || g.investigationStatus === filters.status))
      .filter((g) => (!filters?.severity || g.severity === filters.severity))
      .slice(0, filters?.limit ?? 80);
  }

  public async getErrorGroupDetail(groupId: number): Promise<{
    group: ErrorGroupRecord | null;
    occurrences: ErrorOccurrenceRecord[];
  }> {
    return {
      group: this.errorGroups.find((g) => g.id === groupId) || null,
      occurrences: this.errorOccurrences.filter((o) => o.groupId === groupId).slice(0, 25),
    };
  }

  public async updateErrorGroupStatus(
    groupId: number,
    status: ErrorInvestigationStatus
  ): Promise<ErrorGroupRecord | null> {
    const g = this.errorGroups.find((x) => x.id === groupId);
    if (!g) return null;
    g.investigationStatus = status;
    g.resolvedAt = status === 'resolved' ? new Date().toISOString() : null;
    return { ...g };
  }

  public async countOpenErrorGroups(): Promise<number> {
    return this.errorGroups.filter(
      (g) => g.investigationStatus === 'open' || g.investigationStatus === 'investigating'
    ).length;
  }

  public async openOrConfirmIncident(input: OpenOrConfirmIncidentInput): Promise<UpsertIncidentResult> {
    const existing = this.incidents.find(
      (i) => i.dedupKey === input.dedupKey && (i.status === 'open' || i.status === 'acknowledged')
    );
    const now = new Date().toISOString();
    if (existing) {
      existing.lastConfirmedAt = now;
      existing.identifiedCause = input.identifiedCause;
      return { incident: { ...existing }, isNewlyOpened: false };
    }
    const created: IncidentRecord = {
      id: this.nextId(),
      dedupKey: input.dedupKey,
      serviceSlug: input.serviceSlug,
      incidentKind: input.incidentKind,
      severity: input.severity,
      status: 'open',
      title: input.title,
      identifiedCause: input.identifiedCause,
      relatedErrorGroupId: input.relatedErrorGroupId ?? null,
      openedAt: now,
      lastConfirmedAt: now,
      resolvedAt: null,
      durationSeconds: null,
      cooldownUntil: null,
      notificationsCount: 0,
    };
    this.incidents.unshift(created);
    return { incident: { ...created }, isNewlyOpened: true };
  }

  public async resolveOpenIncidentsByKind(
    serviceSlug: ServiceSlug,
    kinds: IncidentKind[]
  ): Promise<IncidentRecord[]> {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const resolved: IncidentRecord[] = [];
    for (const inc of this.incidents) {
      if (
        inc.serviceSlug === serviceSlug &&
        kinds.includes(inc.incidentKind) &&
        (inc.status === 'open' || inc.status === 'acknowledged')
      ) {
        inc.status = 'resolved';
        inc.resolvedAt = nowIso;
        inc.durationSeconds = Math.max(0, Math.round((nowMs - Date.parse(inc.openedAt)) / 1000));
        resolved.push({ ...inc });
      }
    }
    return resolved;
  }

  public async acknowledgeIncident(incidentId: number): Promise<IncidentRecord | null> {
    const inc = this.incidents.find((i) => i.id === incidentId && i.status === 'open');
    if (!inc) return null;
    inc.status = 'acknowledged';
    return { ...inc };
  }

  public async updateIncidentNotificationMeta(incidentId: number, cooldownUntil: string): Promise<void> {
    const inc = this.incidents.find((i) => i.id === incidentId);
    if (!inc) return;
    inc.cooldownUntil = cooldownUntil;
    inc.notificationsCount += 1;
  }

  public async listIncidents(limit = 50): Promise<IncidentRecord[]> {
    return this.incidents.slice(0, limit);
  }

  public async logNotification(input: NotificationLogInsert): Promise<NotificationLogRecord> {
    const rec: NotificationLogRecord = {
      ...input,
      id: this.nextId(),
      createdAt: new Date().toISOString(),
    };
    this.notifications.unshift(rec);
    return rec;
  }

  public async listNotificationLogs(limit = 50): Promise<NotificationLogRecord[]> {
    return this.notifications.slice(0, limit);
  }

  public async countSentNotificationsTodayUtc(): Promise<number> {
    const todayUtc = new Date().toISOString().slice(0, 10);
    return this.notifications.filter(
      (n) => n.deliveryStatus === 'sent' && n.createdAt.slice(0, 10) === todayUtc
    ).length;
  }

  public async getSettings(): Promise<ObservatorySettingsRecord> {
    return { ...this.settings };
  }

  public async updateSettings(
    patch: Partial<Omit<ObservatorySettingsRecord, 'id' | 'updatedAt'>>
  ): Promise<ObservatorySettingsRecord> {
    this.settings = {
      ...this.settings,
      ...patch,
      id: 'global',
      updatedAt: new Date().toISOString(),
    };
    return { ...this.settings };
  }

  public async checkAndIncrementRateLimit(
    key: string,
    maxCount: number,
    windowSeconds: number
  ): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
    const now = Date.now();
    const entry = this.guards.get(key);
    if (!entry || entry.expiresAtMs < now) {
      this.guards.set(key, {
        kind: 'rate_limit',
        counter: 1,
        expiresAtMs: now + windowSeconds * 1000,
      });
      return { allowed: 1 <= maxCount, remaining: Math.max(0, maxCount - 1), retryAfterSeconds: windowSeconds };
    }
    entry.counter += 1;
    const ttl = Math.max(1, Math.ceil((entry.expiresAtMs - now) / 1000));
    return {
      allowed: entry.counter <= maxCount,
      remaining: Math.max(0, maxCount - entry.counter),
      retryAfterSeconds: ttl,
    };
  }

  public async consumeReplayNonce(nonceKey: string, ttlSeconds: number): Promise<boolean> {
    const now = Date.now();
    const existing = this.guards.get(nonceKey);
    if (existing && existing.expiresAtMs >= now) {
      return false;
    }
    this.guards.set(nonceKey, {
      kind: 'hmac_nonce',
      counter: 1,
      expiresAtMs: now + ttlSeconds * 1000,
    });
    return true;
  }

  public async estimateDatabaseSizeMb(): Promise<number | null> {
    return 0.5;
  }

  public async hasActiveAdminUser(): Promise<boolean> {
    return this.adminUsers.some((u) => u.isActive);
  }

  public async getActiveAdminUser(username = 'admin'): Promise<AdminUserRecord | null> {
    const exact = this.adminUsers.find(
      (u) =>
        (u.username.toLowerCase() === username.toLowerCase() ||
          u.email.toLowerCase() === username.toLowerCase()) &&
        u.isActive
    );
    if (exact) return { ...exact };
    const first = this.adminUsers.find((u) => u.isActive);
    return first ? { ...first } : null;
  }

  public async getActiveAdminByIdentifier(identifier: string): Promise<AdminUserRecord | null> {
    const norm = identifier.trim().toLowerCase();
    if (!norm) return null;
    const found = this.adminUsers.find(
      (u) => u.isActive && (u.email.toLowerCase() === norm || u.username.toLowerCase() === norm)
    );
    return found ? { ...found } : null;
  }

  public async getActiveAdminById(id: number): Promise<AdminUserRecord | null> {
    const found = this.adminUsers.find((u) => u.id === id && u.isActive);
    return found ? { ...found } : null;
  }

  public async listAdminUsers(): Promise<AdminUserPublicSummary[]> {
    return this.adminUsers.map(({ passwordHash: _ignored, ...rest }) => {
      void _ignored;
      return { ...rest };
    });
  }

  public async createInitialAdminUser(input: {
    username: string;
    email: string;
    passwordHash: string;
  }): Promise<AdminUserRecord | null> {
    if (this.adminUsers.some((u) => u.isActive)) {
      return null;
    }
    const now = new Date().toISOString();
    const record: AdminUserRecord = {
      id: this.nextId(),
      username: input.username.trim().toLowerCase(),
      email: input.email.trim().toLowerCase(),
      passwordHash: input.passwordHash,
      sessionVersion: 1,
      isActive: true,
      lastLoginAt: null,
      passwordUpdatedAt: now,
      createdAt: now,
    };
    this.adminUsers.push(record);
    return { ...record };
  }

  public async createInitialAdmins(
    users: Array<{ username: string; email: string; passwordHash: string }>
  ): Promise<AdminUserRecord[]> {
    if (users.length === 0 || this.adminUsers.some((u) => u.isActive)) {
      return [];
    }
    const first = await this.createInitialAdminUser(users[0]);
    if (!first) return [];
    const created: AdminUserRecord[] = [first];
    for (let i = 1; i < users.length; i++) {
      created.push(await this.createAdminUser(users[i]));
    }
    return created;
  }

  public async createAdminUser(input: {
    username: string;
    email: string;
    passwordHash: string;
  }): Promise<AdminUserRecord> {
    const now = new Date().toISOString();
    const record: AdminUserRecord = {
      id: this.nextId(),
      username: input.username.trim().toLowerCase(),
      email: input.email.trim().toLowerCase(),
      passwordHash: input.passwordHash,
      sessionVersion: 1,
      isActive: true,
      lastLoginAt: null,
      passwordUpdatedAt: now,
      createdAt: now,
    };
    this.adminUsers.push(record);
    return { ...record };
  }

  public async setAdminActiveStatus(id: number, isActive: boolean): Promise<AdminUserRecord | null> {
    const user = this.adminUsers.find((u) => u.id === id);
    if (!user) return null;
    user.isActive = isActive;
    user.sessionVersion += 1;
    return { ...user };
  }

  public async updateAdminPasswordHash(
    id: number,
    passwordHash: string
  ): Promise<AdminUserRecord | null> {
    const user = this.adminUsers.find((u) => u.id === id);
    if (!user) return null;
    user.passwordHash = passwordHash;
    user.sessionVersion += 1;
    user.isActive = true;
    user.passwordUpdatedAt = new Date().toISOString();
    return { ...user };
  }

  public async upsertAdminPassword(input: {
    username: string;
    email: string;
    passwordHash: string;
  }): Promise<AdminUserRecord> {
    const existing = this.adminUsers.find((u) => u.username === input.username);
    const now = new Date().toISOString();
    if (existing) {
      existing.email = input.email;
      existing.passwordHash = input.passwordHash;
      existing.sessionVersion += 1;
      existing.isActive = true;
      existing.passwordUpdatedAt = now;
      return { ...existing };
    }
    const created: AdminUserRecord = {
      id: this.nextId(),
      username: input.username,
      email: input.email,
      passwordHash: input.passwordHash,
      sessionVersion: 1,
      isActive: true,
      lastLoginAt: null,
      passwordUpdatedAt: now,
      createdAt: now,
    };
    this.adminUsers.push(created);
    return { ...created };
  }

  public async recordAdminLoginSuccess(id: number): Promise<void> {
    const user = this.adminUsers.find((u) => u.id === id);
    if (user) user.lastLoginAt = new Date().toISOString();
  }

  public async updateAdminTotp(
    id: number,
    totpSecretEncrypted: string | null,
    totpEnabled: boolean
  ): Promise<void> {
    const user = this.adminUsers.find((u) => u.id === id);
    if (user) {
      user.totpSecretEncrypted = totpSecretEncrypted;
      user.totpEnabled = totpEnabled;
    }
  }

  public async getOrCreateSecuritySecret(
    keyName: string,
    generator: () => string
  ): Promise<string> {
    const existing = this.securityConfig.get(keyName);
    if (existing) return existing;
    const generated = generator();
    this.securityConfig.set(keyName, generated);
    return generated;
  }

  public async createRefreshToken(input: {
    adminId: number;
    familyId: string;
    tokenHash: string;
    expiresAt: string;
    ipHash?: string | null;
    userAgent?: string | null;
  }) {
    const rec = {
      id: this.nextId(),
      adminId: input.adminId,
      familyId: input.familyId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      rotatedAt: null,
      revokedAt: null,
      replacedByHash: null,
      createdAt: new Date().toISOString(),
      ipHash: input.ipHash ?? null,
      userAgent: input.userAgent ?? null,
    };
    this.refreshTokens.push(rec);
    return { ...rec };
  }

  public async getRefreshTokenByHash(tokenHash: string) {
    const found = this.refreshTokens.find((t) => t.tokenHash === tokenHash);
    return found ? { ...found } : null;
  }

  public async rotateRefreshToken(input: {
    oldTokenHash: string;
    newTokenHash: string;
    newExpiresAt: string;
    ipHash?: string | null;
    userAgent?: string | null;
  }) {
    const existing = this.refreshTokens.find((t) => t.tokenHash === input.oldTokenHash);
    if (!existing || existing.rotatedAt || existing.revokedAt) {
      return null;
    }
    const now = new Date().toISOString();
    existing.rotatedAt = now;
    existing.replacedByHash = input.newTokenHash;
    return this.createRefreshToken({
      adminId: existing.adminId,
      familyId: existing.familyId,
      tokenHash: input.newTokenHash,
      expiresAt: input.newExpiresAt,
      ipHash: input.ipHash ?? existing.ipHash,
      userAgent: input.userAgent ?? existing.userAgent,
    });
  }

  public async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    const now = new Date().toISOString();
    for (const token of this.refreshTokens) {
      if (token.familyId === familyId && !token.revokedAt) {
        token.revokedAt = now;
      }
    }
  }

  public async revokeAllRefreshTokensForAdmin(adminId: number): Promise<void> {
    const now = new Date().toISOString();
    for (const token of this.refreshTokens) {
      if (token.adminId === adminId && !token.revokedAt) {
        token.revokedAt = now;
      }
    }
  }
}

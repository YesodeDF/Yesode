import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import type {
  AdminUserPublicSummary,
  AdminUserRecord,
  AnalyticsSummaryResponse,
  DailyRollupRecord,
  DbStatus,
  DeliveryStatus,
  EnvironmentName,
  ErrorEventInput,
  ErrorGroupRecord,
  ErrorInvestigationStatus,
  ErrorOccurrenceRecord,
  HealthCheckInsert,
  HealthCheckRecord,
  IncidentKind,
  IncidentRecord,
  IncidentSeverity,
  IncidentStatus,
  NotificationLogInsert,
  NotificationLogRecord,
  NotificationType,
  ObservatoryServiceRecord,
  ObservatorySettingsRecord,
  OriginChannel,
  RefreshTokenRecord,
  SchedulerRunRecord,
  SchedulerRunStatus,
  SchedulerSource,
  ServiceSlug,
  ServiceStatus,
  ServiceUptimeSummary,
  Severity,
  StorageStatus,
  TopMetricItem,
  TriggerType,
  VisitRecordInsert,
} from '../../domain/entities/ObservatoryTypes.ts';
import type {
  IObservatoryStoragePort,
  OpenOrConfirmIncidentInput,
  UpsertIncidentResult,
} from '../../domain/ObservatoryPorts.ts';

type Row = Record<string, unknown>;

function toNullableStr(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  return String(val);
}

function toIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Date) return val.toISOString();
  return new Date(String(val)).toISOString();
}

function toNullableIso(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  return new Date(String(val)).toISOString();
}

function mapService(row: Row): ObservatoryServiceRecord {
  const slug = row.slug as ServiceSlug;
  let baseUrl = String(row.base_url);
  let healthUrl = String(row.health_url);

  if (slug === 'moven' && process.env.MOVEN_BASE_URL?.trim()) {
    baseUrl = process.env.MOVEN_BASE_URL.trim().replace(/\/+$/, '');
    healthUrl = `${baseUrl}/api/health`;
  } else if (slug === 'see-you' && process.env.SEE_YOU_BASE_URL?.trim()) {
    baseUrl = process.env.SEE_YOU_BASE_URL.trim().replace(/\/+$/, '');
    healthUrl = `${baseUrl}/api/health`;
  } else if (slug === 'wedding-web' && process.env.WEDDING_BASE_URL?.trim()) {
    baseUrl = process.env.WEDDING_BASE_URL.trim().replace(/\/+$/, '');
    healthUrl = `${baseUrl}/api/health`;
  } else if (slug === 'wedding-photos' && process.env.WEDDING_BASE_URL?.trim()) {
    const root = process.env.WEDDING_BASE_URL.trim().replace(/\/+$/, '');
    baseUrl = `${root}/photos`;
    healthUrl = `${root}/photos/api/health`;
  } else if (slug === 'yesode' && process.env.YESODE_BASE_URL?.trim()) {
    baseUrl = process.env.YESODE_BASE_URL.trim().replace(/\/+$/, '');
    healthUrl = `${baseUrl}/api/health`;
  } else if (slug === 'yesode-labs' && process.env.LABS_BASE_URL?.trim()) {
    baseUrl = process.env.LABS_BASE_URL.trim().replace(/\/+$/, '');
    healthUrl = `${baseUrl}/api/health`;
  } else if (slug === 'yesode-console' && process.env.CONSOLE_BASE_URL?.trim()) {
    baseUrl = process.env.CONSOLE_BASE_URL.trim().replace(/\/+$/, '');
    healthUrl = `${baseUrl}/api/health`;
  } else if (slug === 'yesode-portal' && process.env.PORTAL_BASE_URL?.trim()) {
    baseUrl = process.env.PORTAL_BASE_URL.trim().replace(/\/+$/, '');
    healthUrl = `${baseUrl}/api/health`;
  }

  return {
    slug,
    displayName: String(row.display_name),
    baseUrl,
    healthUrl,
    hasRemoteDb: Boolean(row.has_remote_db),
    hasCloudStorage: Boolean(row.has_cloud_storage),
    currentStatus: row.current_status as ServiceStatus,
    consecutiveFailures: Number(row.consecutive_failures || 0),
    lastHttpLatencyMs: row.last_http_latency_ms !== null && row.last_http_latency_ms !== undefined ? Number(row.last_http_latency_ms) : null,
    lastDbLatencyMs: row.last_db_latency_ms !== null && row.last_db_latency_ms !== undefined ? Number(row.last_db_latency_ms) : null,
    lastReleaseVersion: toNullableStr(row.last_release_version),
    lastOperatingMode: toNullableStr(row.last_operating_mode),
    lastCheckedAt: toNullableIso(row.last_checked_at),
    isEnabled: Boolean(row.is_enabled),
    updatedAt: toIso(row.updated_at),
  };
}

function mapHealthCheck(row: Row): HealthCheckRecord {
  return {
    id: Number(row.id),
    serviceSlug: row.service_slug as ServiceSlug,
    triggerType: row.trigger_type as TriggerType,
    overallStatus: row.overall_status as Exclude<ServiceStatus, 'unknown'>,
    httpStatus: row.http_status !== null ? Number(row.http_status) : null,
    httpLatencyMs: row.http_latency_ms !== null ? Number(row.http_latency_ms) : null,
    dbStatus: row.db_status as DbStatus,
    dbLatencyMs: row.db_latency_ms !== null ? Number(row.db_latency_ms) : null,
    storageStatus: row.storage_status as StorageStatus,
    operatingMode: toNullableStr(row.operating_mode),
    releaseVersion: toNullableStr(row.release_version),
    failureReason: toNullableStr(row.failure_reason),
    checkedAt: toIso(row.checked_at),
  };
}

function mapSchedulerRun(row: Row): SchedulerRunRecord {
  return {
    id: Number(row.id),
    schedulerSource: row.scheduler_source as SchedulerSource,
    expectedAt: toIso(row.expected_at),
    startedAt: toIso(row.started_at),
    finishedAt: toNullableIso(row.finished_at),
    durationMs: row.duration_ms !== null ? Number(row.duration_ms) : null,
    runStatus: row.run_status as SchedulerRunStatus,
    servicesChecked: Number(row.services_checked || 0),
    failuresDetected: Number(row.failures_detected || 0),
    errorSummary: toNullableStr(row.error_summary),
  };
}

function mapErrorGroup(row: Row): ErrorGroupRecord {
  return {
    id: Number(row.id),
    fingerprint: String(row.fingerprint),
    serviceSlug: row.service_slug as ServiceSlug,
    originChannel: row.origin_channel as OriginChannel,
    severity: row.severity as Severity,
    errorName: String(row.error_name),
    normalizedMessage: String(row.normalized_message),
    primaryRoute: toNullableStr(row.primary_route),
    investigationStatus: row.investigation_status as ErrorInvestigationStatus,
    occurrencesCount: Number(row.occurrences_count || 0),
    firstReleaseVersion: toNullableStr(row.first_release_version),
    lastReleaseVersion: toNullableStr(row.last_release_version),
    firstSeenAt: toIso(row.first_seen_at),
    lastSeenAt: toIso(row.last_seen_at),
    resolvedAt: toNullableIso(row.resolved_at),
  };
}

function mapErrorOccurrence(row: Row): ErrorOccurrenceRecord {
  return {
    id: Number(row.id),
    groupId: Number(row.group_id),
    serviceSlug: row.service_slug as ServiceSlug,
    environment: row.environment as EnvironmentName,
    originChannel: row.origin_channel as OriginChannel,
    severity: row.severity as Severity,
    routePath: toNullableStr(row.route_path),
    sanitizedMessage: String(row.sanitized_message),
    sanitizedStack: toNullableStr(row.sanitized_stack),
    browserAgentSummary: toNullableStr(row.browser_agent_summary),
    releaseVersion: toNullableStr(row.release_version),
    diagnosticMeta: (row.diagnostic_meta as Record<string, unknown>) || {},
    occurredAt: toIso(row.occurred_at),
  };
}

function mapIncident(row: Row): IncidentRecord {
  return {
    id: Number(row.id),
    dedupKey: String(row.dedup_key),
    serviceSlug: row.service_slug as ServiceSlug,
    incidentKind: row.incident_kind as IncidentKind,
    severity: row.severity as IncidentSeverity,
    status: row.status as IncidentStatus,
    title: String(row.title),
    identifiedCause: String(row.identified_cause),
    relatedErrorGroupId: row.related_error_group_id !== null ? Number(row.related_error_group_id) : null,
    openedAt: toIso(row.opened_at),
    lastConfirmedAt: toIso(row.last_confirmed_at),
    resolvedAt: toNullableIso(row.resolved_at),
    durationSeconds: row.duration_seconds !== null ? Number(row.duration_seconds) : null,
    cooldownUntil: toNullableIso(row.cooldown_until),
    notificationsCount: Number(row.notifications_count || 0),
  };
}

function mapNotificationLog(row: Row): NotificationLogRecord {
  return {
    id: Number(row.id),
    incidentId: row.incident_id !== null ? Number(row.incident_id) : null,
    notificationType: row.notification_type as NotificationType,
    senderEmail: String(row.sender_email),
    recipientEmail: String(row.recipient_email),
    subject: String(row.subject),
    reason: String(row.reason),
    deliveryStatus: row.delivery_status as DeliveryStatus,
    providerMessageId: toNullableStr(row.provider_message_id),
    providerError: toNullableStr(row.provider_error),
    createdAt: toIso(row.created_at),
  };
}

function mapSettings(row: Row): ObservatorySettingsRecord {
  return {
    id: 'global',
    alertRecipients: Array.isArray(row.alert_recipients)
      ? row.alert_recipients.map(String)
      : [process.env.OBSERVATORY_ALERT_TO || 'filipe.nogueira@yesode.com'],
    cooldownMinutes: Number(row.cooldown_minutes ?? 60),
    dailyEmailBudget: Number(row.daily_email_budget ?? 25),
    httpLatencyWarnMs: Number(row.http_latency_warn_ms ?? 1500),
    httpLatencyCritMs: Number(row.http_latency_crit_ms ?? 4000),
    dbLatencyWarnMs: Number(row.db_latency_warn_ms ?? 800),
    dbLatencyCritMs: Number(row.db_latency_crit_ms ?? 2500),
    schedulerStaleMinutes: Number(row.scheduler_stale_minutes ?? 70),
    rawRetentionDays: Number(row.raw_retention_days ?? 30),
    weeklyReportEnabled: Boolean(row.weekly_report_enabled ?? true),
    updatedAt: toIso(row.updated_at),
  };
}

export class NeonHttpPostgresAdapter implements IObservatoryStoragePort {
  private readonly sql: NeonQueryFunction<false, false>;

  constructor(databaseUrl: string) {
    this.sql = neon(databaseUrl);
  }

  public async ping(): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
    const start = Date.now();
    try {
      await this.sql.query('SELECT 1 AS ok');
      return { ok: true, latencyMs: Date.now() - start };
    } catch (err: unknown) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        error: err instanceof Error ? err.message : 'Neon connection failed',
      };
    }
  }

  public async listServices(): Promise<ObservatoryServiceRecord[]> {
    const rows = await this.sql.query(
      `SELECT * FROM observatory_services ORDER BY CASE slug
        WHEN 'yesode' THEN 1
        WHEN 'yesode-labs' THEN 2
        WHEN 'yesode-console' THEN 3
        WHEN 'moven' THEN 4
        WHEN 'see-you' THEN 5
        WHEN 'wedding-web' THEN 6
        WHEN 'wedding-photos' THEN 7
        ELSE 99 END`
    );
    return rows.map(mapService);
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
    await this.sql.query(
      `UPDATE observatory_services
       SET current_status = $2,
           consecutive_failures = $3,
           last_http_latency_ms = $4,
           last_db_latency_ms = $5,
           last_release_version = COALESCE($6, last_release_version),
           last_operating_mode = COALESCE($7, last_operating_mode),
           last_checked_at = $8::timestamptz,
           updated_at = NOW()
       WHERE slug = $1`,
      [
        params.slug,
        params.status,
        params.consecutiveFailures,
        params.httpLatencyMs,
        params.dbLatencyMs,
        params.releaseVersion,
        params.operatingMode,
        params.checkedAt,
      ]
    );
  }

  public async recordHealthCheck(input: HealthCheckInsert): Promise<HealthCheckRecord> {
    const rows = await this.sql.query(
      `INSERT INTO observatory_health_checks (
         service_slug, trigger_type, overall_status, http_status, http_latency_ms,
         db_status, db_latency_ms, storage_status, operating_mode, release_version,
         failure_reason, checked_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,COALESCE($12::timestamptz, NOW()))
       RETURNING *`,
      [
        input.serviceSlug,
        input.triggerType,
        input.overallStatus,
        input.httpStatus,
        input.httpLatencyMs,
        input.dbStatus,
        input.dbLatencyMs,
        input.storageStatus,
        input.operatingMode,
        input.releaseVersion,
        input.failureReason,
        input.checkedAt || null,
      ]
    );
    return mapHealthCheck(rows[0]);
  }

  public async listRecentHealthChecks(limitPerService = 24): Promise<HealthCheckRecord[]> {
    const rows = await this.sql.query(
      `SELECT * FROM (
         SELECT *, ROW_NUMBER() OVER (PARTITION BY service_slug ORDER BY checked_at DESC) AS rn
         FROM observatory_health_checks
         WHERE checked_at >= NOW() - INTERVAL '7 days'
       ) sub
       WHERE rn <= $1
       ORDER BY checked_at DESC`,
      [limitPerService]
    );
    return rows.map(mapHealthCheck);
  }

  public async getUptimeSummaries30d(): Promise<ServiceUptimeSummary[]> {
    const rows = await this.sql.query(
      `SELECT
         s.slug AS service_slug,
         COALESCE(SUM(r.health_checks_total), 0)::int AS rollup_total,
         COALESCE(SUM(r.health_checks_ok), 0)::int AS rollup_ok,
         COALESCE(live.total_today, 0)::int AS live_total,
         COALESCE(live.ok_today, 0)::int AS live_ok
       FROM observatory_services s
       LEFT JOIN observatory_daily_rollups r
         ON r.service_slug = s.slug
         AND r.rollup_date >= (CURRENT_DATE - INTERVAL '30 days')
         AND r.rollup_date < CURRENT_DATE
       LEFT JOIN (
         SELECT
           service_slug,
           COUNT(*)::int AS total_today,
           COUNT(*) FILTER (WHERE overall_status IN ('online', 'degraded', 'maintenance'))::int AS ok_today
         FROM observatory_health_checks
         WHERE checked_at >= CURRENT_DATE
         GROUP BY service_slug
       ) live ON live.service_slug = s.slug
       GROUP BY s.slug, live.total_today, live.ok_today`
    );

    return rows.map((row) => {
      const total = Number(row.rollup_total || 0) + Number(row.live_total || 0);
      const ok = Number(row.rollup_ok || 0) + Number(row.live_ok || 0);
      return {
        serviceSlug: row.service_slug as ServiceSlug,
        totalChecks30d: total,
        okChecks30d: ok,
        uptimePercent30d: total > 0 ? Number(((ok / total) * 100).toFixed(2)) : null,
      };
    });
  }

  public async createSchedulerRun(source: SchedulerSource, expectedAt: string): Promise<SchedulerRunRecord> {
    const rows = await this.sql.query(
      `INSERT INTO observatory_scheduler_runs (scheduler_source, expected_at, run_status)
       VALUES ($1, $2::timestamptz, 'running')
       RETURNING *`,
      [source, expectedAt]
    );
    return mapSchedulerRun(rows[0]);
  }

  public async finishSchedulerRun(params: {
    id: number;
    status: SchedulerRunStatus;
    servicesChecked: number;
    failuresDetected: number;
    durationMs: number;
    errorSummary: string | null;
  }): Promise<void> {
    await this.sql.query(
      `UPDATE observatory_scheduler_runs
       SET finished_at = NOW(),
           duration_ms = $2,
           run_status = $3,
           services_checked = $4,
           failures_detected = $5,
           error_summary = $6
       WHERE id = $1`,
      [
        params.id,
        params.durationMs,
        params.status,
        params.servicesChecked,
        params.failuresDetected,
        params.errorSummary,
      ]
    );
  }

  public async getLastSchedulerRun(): Promise<SchedulerRunRecord | null> {
    const rows = await this.sql.query(
      `SELECT * FROM observatory_scheduler_runs
       WHERE scheduler_source IN ('github_actions', 'vercel_daily_cron')
       ORDER BY started_at DESC
       LIMIT 1`
    );
    return rows[0] ? mapSchedulerRun(rows[0]) : null;
  }

  public async listSchedulerRuns(limit = 20): Promise<SchedulerRunRecord[]> {
    const rows = await this.sql.query(
      `SELECT * FROM observatory_scheduler_runs ORDER BY started_at DESC LIMIT $1`,
      [limit]
    );
    return rows.map(mapSchedulerRun);
  }

  public async recordVisit(input: VisitRecordInsert): Promise<void> {
    await this.sql.query(
      `INSERT INTO observatory_visits (
         service_slug, visitor_day_hmac, route_path, referrer_domain,
         utm_source, utm_medium, utm_campaign, qr_code_ref, device_category, country_code, visited_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,COALESCE($11::timestamptz, NOW()))`,
      [
        input.serviceSlug,
        input.visitorDayHmac,
        input.routePath,
        input.referrerDomain,
        input.utmSource,
        input.utmMedium,
        input.utmCampaign,
        input.qrCodeRef,
        input.deviceCategory,
        input.countryCode,
        input.visitedAt || null,
      ]
    );
  }

  public async recordVisitsBatch(inputs: VisitRecordInsert[]): Promise<number> {
    if (inputs.length === 0) return 0;

    const serviceSlugs: string[] = [];
    const visitorHmacs: string[] = [];
    const routePaths: string[] = [];
    const referrerDomains: Array<string | null> = [];
    const utmSources: Array<string | null> = [];
    const utmMediums: Array<string | null> = [];
    const utmCampaigns: Array<string | null> = [];
    const qrRefs: Array<string | null> = [];
    const devices: string[] = [];
    const countries: Array<string | null> = [];
    const visitedAts: string[] = [];
    const nowIso = new Date().toISOString();

    for (const item of inputs) {
      serviceSlugs.push(item.serviceSlug);
      visitorHmacs.push(item.visitorDayHmac);
      routePaths.push(item.routePath);
      referrerDomains.push(item.referrerDomain);
      utmSources.push(item.utmSource);
      utmMediums.push(item.utmMedium);
      utmCampaigns.push(item.utmCampaign);
      qrRefs.push(item.qrCodeRef);
      devices.push(item.deviceCategory);
      countries.push(item.countryCode);
      visitedAts.push(item.visitedAt || nowIso);
    }

    await this.sql.query(
      `INSERT INTO observatory_visits (
         service_slug, visitor_day_hmac, route_path, referrer_domain,
         utm_source, utm_medium, utm_campaign, qr_code_ref, device_category, country_code, visited_at
       )
       SELECT * FROM UNNEST(
         $1::text[], $2::text[], $3::text[], $4::text[],
         $5::text[], $6::text[], $7::text[], $8::text[], $9::text[], $10::text[], $11::timestamptz[]
       )`,
      [
        serviceSlugs,
        visitorHmacs,
        routePaths,
        referrerDomains,
        utmSources,
        utmMediums,
        utmCampaigns,
        qrRefs,
        devices,
        countries,
        visitedAts,
      ]
    );

    return inputs.length;
  }

  public async upsertDailyRollup(rollup: Omit<DailyRollupRecord, 'updatedAt'>): Promise<void> {
    await this.sql.query(
      `INSERT INTO observatory_daily_rollups (
         service_slug, rollup_date, unique_visitors, pageviews, engaged_interest_count,
         mobile_pageviews, tablet_pageviews, desktop_pageviews,
         top_routes, top_sources, top_campaigns,
         health_checks_total, health_checks_ok, avg_http_latency_ms, avg_db_latency_ms, updated_at
       ) VALUES ($1,$2::date,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11::jsonb,$12,$13,$14,$15,NOW())
       ON CONFLICT (service_slug, rollup_date) DO UPDATE SET
         unique_visitors = GREATEST(observatory_daily_rollups.unique_visitors, EXCLUDED.unique_visitors),
         pageviews = CASE
           WHEN observatory_daily_rollups.pageviews IS NULL AND EXCLUDED.pageviews IS NULL THEN NULL
           ELSE GREATEST(COALESCE(observatory_daily_rollups.pageviews, 0), COALESCE(EXCLUDED.pageviews, 0))
         END,
         engaged_interest_count = GREATEST(observatory_daily_rollups.engaged_interest_count, EXCLUDED.engaged_interest_count),
         mobile_pageviews = CASE
           WHEN observatory_daily_rollups.mobile_pageviews IS NULL AND EXCLUDED.mobile_pageviews IS NULL THEN NULL
           ELSE GREATEST(COALESCE(observatory_daily_rollups.mobile_pageviews, 0), COALESCE(EXCLUDED.mobile_pageviews, 0))
         END,
         tablet_pageviews = CASE
           WHEN observatory_daily_rollups.tablet_pageviews IS NULL AND EXCLUDED.tablet_pageviews IS NULL THEN NULL
           ELSE GREATEST(COALESCE(observatory_daily_rollups.tablet_pageviews, 0), COALESCE(EXCLUDED.tablet_pageviews, 0))
         END,
         desktop_pageviews = CASE
           WHEN observatory_daily_rollups.desktop_pageviews IS NULL AND EXCLUDED.desktop_pageviews IS NULL THEN NULL
           ELSE GREATEST(COALESCE(observatory_daily_rollups.desktop_pageviews, 0), COALESCE(EXCLUDED.desktop_pageviews, 0))
         END,
         top_routes = CASE WHEN jsonb_array_length(EXCLUDED.top_routes) > 0 THEN EXCLUDED.top_routes ELSE observatory_daily_rollups.top_routes END,
         top_sources = CASE WHEN jsonb_array_length(EXCLUDED.top_sources) > 0 THEN EXCLUDED.top_sources ELSE observatory_daily_rollups.top_sources END,
         top_campaigns = CASE WHEN jsonb_array_length(EXCLUDED.top_campaigns) > 0 THEN EXCLUDED.top_campaigns ELSE observatory_daily_rollups.top_campaigns END,
         health_checks_total = GREATEST(observatory_daily_rollups.health_checks_total, EXCLUDED.health_checks_total),
         health_checks_ok = GREATEST(observatory_daily_rollups.health_checks_ok, EXCLUDED.health_checks_ok),
         avg_http_latency_ms = COALESCE(EXCLUDED.avg_http_latency_ms, observatory_daily_rollups.avg_http_latency_ms),
         avg_db_latency_ms = COALESCE(EXCLUDED.avg_db_latency_ms, observatory_daily_rollups.avg_db_latency_ms),
         updated_at = NOW()`,
      [
        rollup.serviceSlug,
        rollup.rollupDate,
        rollup.uniqueVisitors,
        rollup.pageviews,
        rollup.engagedInterestCount,
        rollup.mobilePageviews,
        rollup.tabletPageviews,
        rollup.desktopPageviews,
        JSON.stringify(rollup.topRoutes),
        JSON.stringify(rollup.topSources),
        JSON.stringify(rollup.topCampaigns),
        rollup.healthChecksTotal,
        rollup.healthChecksOk,
        rollup.avgHttpLatencyMs,
        rollup.avgDbLatencyMs,
      ]
    );
  }

  public async aggregateVisitsAndHealthForDate(dateIso: string): Promise<void> {
    const services = await this.listServices();
    for (const service of services) {
      const [visitAggRows, topRoutesRows, topSourcesRows, topCampaignsRows, healthAggRows] =
        await Promise.all([
          this.sql.query(
            `SELECT
               COUNT(*)::int AS pageviews,
               COUNT(DISTINCT visitor_day_hmac)::int AS unique_visitors,
               COUNT(*) FILTER (WHERE device_category = 'mobile')::int AS mobile_pageviews,
               COUNT(*) FILTER (WHERE device_category = 'tablet')::int AS tablet_pageviews,
               COUNT(*) FILTER (WHERE device_category = 'desktop')::int AS desktop_pageviews
             FROM observatory_visits
             WHERE service_slug = $1 AND visited_at::date = $2::date`,
            [service.slug, dateIso]
          ),
          this.sql.query(
            `SELECT route_path AS label, COUNT(*)::int AS count
             FROM observatory_visits
             WHERE service_slug = $1 AND visited_at::date = $2::date
             GROUP BY route_path ORDER BY count DESC LIMIT 10`,
            [service.slug, dateIso]
          ),
          this.sql.query(
            `SELECT COALESCE(referrer_domain, 'direct') AS label, COUNT(*)::int AS count
             FROM observatory_visits
             WHERE service_slug = $1 AND visited_at::date = $2::date
             GROUP BY 1 ORDER BY count DESC LIMIT 10`,
            [service.slug, dateIso]
          ),
          this.sql.query(
            `SELECT
               CASE
                 WHEN utm_medium = 'powered_by' AND NULLIF(utm_source, '') IS NOT NULL THEN 'powered_by:' || utm_source
                 ELSE COALESCE(qr_code_ref, utm_campaign, utm_source)
               END AS label,
               COUNT(*)::int AS count
             FROM observatory_visits
             WHERE service_slug = $1 AND visited_at::date = $2::date
               AND COALESCE(qr_code_ref, utm_campaign, utm_source) IS NOT NULL
             GROUP BY 1 ORDER BY count DESC LIMIT 10`,
            [service.slug, dateIso]
          ),
          this.sql.query(
            `SELECT
               COUNT(*)::int AS total_checks,
               COUNT(*) FILTER (WHERE overall_status IN ('online', 'degraded', 'maintenance'))::int AS ok_checks,
               ROUND(AVG(http_latency_ms))::int AS avg_http_ms,
               ROUND(AVG(db_latency_ms))::int AS avg_db_ms
             FROM observatory_health_checks
             WHERE service_slug = $1 AND checked_at::date = $2::date`,
            [service.slug, dateIso]
          ),
        ]);

      const v = visitAggRows[0] || {};
      const h = healthAggRows[0] || {};
      const pageviews = Number(v.pageviews || 0);
      const totalChecks = Number(h.total_checks || 0);

      if (pageviews === 0 && totalChecks === 0) continue;

      await this.upsertDailyRollup({
        serviceSlug: service.slug,
        rollupDate: dateIso,
        uniqueVisitors: Number(v.unique_visitors || 0),
        pageviews,
        engagedInterestCount: 0,
        mobilePageviews: Number(v.mobile_pageviews || 0),
        tabletPageviews: Number(v.tablet_pageviews || 0),
        desktopPageviews: Number(v.desktop_pageviews || 0),
        topRoutes: topRoutesRows.map((r) => ({ label: String(r.label), count: Number(r.count) })),
        topSources: topSourcesRows.map((r) => ({ label: String(r.label), count: Number(r.count) })),
        topCampaigns: topCampaignsRows.map((r) => ({ label: String(r.label), count: Number(r.count) })),
        healthChecksTotal: totalChecks,
        healthChecksOk: Number(h.ok_checks || 0),
        avgHttpLatencyMs: h.avg_http_ms !== null && h.avg_http_ms !== undefined ? Number(h.avg_http_ms) : null,
        avgDbLatencyMs: h.avg_db_ms !== null && h.avg_db_ms !== undefined ? Number(h.avg_db_ms) : null,
      });
    }
  }

  public async getAnalyticsSummary(
    periodDays: number,
    serviceSlug?: ServiceSlug
  ): Promise<AnalyticsSummaryResponse> {
    const safeDays = Math.max(1, Math.min(365, Math.floor(periodDays)));
    const serviceFilter = serviceSlug ? 'AND service_slug = $2' : '';
    const params = serviceSlug ? [safeDays, serviceSlug] : [safeDays];

    const [rollupRows, liveTodayRows, liveRoutesRows, liveSourcesRows, liveCampaignsRows, poweredByRows, poweredByRoutesRows] =
      await Promise.all([
        this.sql.query(
          `SELECT
             service_slug,
             rollup_date::text AS rollup_date,
             unique_visitors,
             pageviews,
             engaged_interest_count,
             mobile_pageviews,
             tablet_pageviews,
             desktop_pageviews,
             top_routes,
             top_sources,
             top_campaigns
           FROM observatory_daily_rollups
           WHERE rollup_date >= CURRENT_DATE - ($1::int - 1)
           ${serviceFilter}
           ORDER BY rollup_date ASC`,
          params
        ),
        this.sql.query(
          `SELECT
             service_slug,
             CURRENT_DATE::text AS rollup_date,
             COUNT(DISTINCT visitor_day_hmac)::int AS unique_visitors,
             COUNT(*)::int AS pageviews,
             COUNT(*) FILTER (WHERE device_category = 'mobile')::int AS mobile_pageviews,
             COUNT(*) FILTER (WHERE device_category = 'tablet')::int AS tablet_pageviews,
             COUNT(*) FILTER (WHERE device_category = 'desktop')::int AS desktop_pageviews
           FROM observatory_visits
           WHERE visited_at >= CURRENT_DATE
           ${serviceFilter}
           GROUP BY service_slug`,
          serviceSlug ? [safeDays, serviceSlug].slice(1) : []
        ),
        this.sql.query(
          `SELECT route_path AS label, COUNT(*)::int AS count
           FROM observatory_visits
           WHERE visited_at >= CURRENT_DATE - ($1::int - 1)
           ${serviceFilter}
           GROUP BY route_path ORDER BY count DESC LIMIT 12`,
          params
        ),
        this.sql.query(
          `SELECT COALESCE(referrer_domain, 'direct') AS label, COUNT(*)::int AS count
           FROM observatory_visits
           WHERE visited_at >= CURRENT_DATE - ($1::int - 1)
           ${serviceFilter}
           GROUP BY 1 ORDER BY count DESC LIMIT 12`,
          params
        ),
        this.sql.query(
          `SELECT
             CASE
               WHEN utm_medium = 'powered_by' AND NULLIF(utm_source, '') IS NOT NULL THEN 'powered_by:' || utm_source
               ELSE COALESCE(qr_code_ref, utm_campaign, utm_source)
             END AS label,
             COUNT(*)::int AS count
           FROM observatory_visits
           WHERE visited_at >= CURRENT_DATE - ($1::int - 1)
             AND COALESCE(qr_code_ref, utm_campaign, utm_source) IS NOT NULL
           ${serviceFilter}
           GROUP BY 1 ORDER BY count DESC LIMIT 12`,
          params
        ),
        this.sql.query(
          `SELECT
             COALESCE(
               NULLIF(utm_source, ''),
               CASE
                 WHEN qr_code_ref LIKE 'powered_by_%' THEN REPLACE(REPLACE(SUBSTRING(qr_code_ref FROM 12), '_admin', ''), '_', '-')
                 WHEN referrer_domain = 'moven-two.vercel.app' THEN 'moven'
                 WHEN referrer_domain = 'wedding-kohl-omega.vercel.app' THEN 'wedding-web'
                 WHEN referrer_domain = 'see-you-woad.vercel.app' THEN 'see-you'
                 ELSE NULL
               END
             ) AS origin_service,
             COUNT(*)::int AS clicks,
             COUNT(DISTINCT visitor_day_hmac)::int AS unique_visitors,
             MAX(visited_at)::text AS last_click_at
           FROM observatory_visits
           WHERE visited_at >= CURRENT_DATE - ($1::int - 1)
             ${serviceFilter}
             AND (
               utm_medium = 'powered_by'
               OR qr_code_ref LIKE 'powered_by_%'
               OR referrer_domain IN ('moven-two.vercel.app', 'wedding-kohl-omega.vercel.app', 'see-you-woad.vercel.app')
             )
           GROUP BY 1
           ORDER BY unique_visitors DESC, clicks DESC`,
          params
        ),
        this.sql.query(
          `SELECT
             COALESCE(
               NULLIF(utm_source, ''),
               CASE
                 WHEN qr_code_ref LIKE 'powered_by_%' THEN REPLACE(REPLACE(SUBSTRING(qr_code_ref FROM 12), '_admin', ''), '_', '-')
                 WHEN referrer_domain = 'moven-two.vercel.app' THEN 'moven'
                 WHEN referrer_domain = 'wedding-kohl-omega.vercel.app' THEN 'wedding-web'
                 WHEN referrer_domain = 'see-you-woad.vercel.app' THEN 'see-you'
                 ELSE NULL
               END
             ) AS origin_service,
             route_path AS label,
             COUNT(*)::int AS count
           FROM observatory_visits
           WHERE visited_at >= CURRENT_DATE - ($1::int - 1)
             ${serviceFilter}
             AND (
               utm_medium = 'powered_by'
               OR qr_code_ref LIKE 'powered_by_%'
               OR referrer_domain IN ('moven-two.vercel.app', 'wedding-kohl-omega.vercel.app', 'see-you-woad.vercel.app')
             )
           GROUP BY 1, route_path
           ORDER BY count DESC
           LIMIT 30`,
          params
        ),
      ]);

    const todayIso = new Date().toISOString().slice(0, 10);
    const mergedMap = new Map<
      string,
      {
        date: string;
        serviceSlug: ServiceSlug;
        uniqueVisitors: number;
        pageviews: number | null;
        engagedInterests: number;
        mobile: number | null;
        tablet: number | null;
        desktop: number | null;
      }
    >();

    const routeTotals = new Map<string, number>();
    const sourceTotals = new Map<string, number>();
    const campaignTotals = new Map<string, number>();

    const mergeList = (target: Map<string, number>, items: TopMetricItem[]) => {
      for (const item of items) {
        if (!item?.label) continue;
        target.set(item.label, (target.get(item.label) || 0) + Number(item.count || 0));
      }
    };

    const toNullableNum = (v: unknown): number | null =>
      v === null || v === undefined ? null : Number(v);

    for (const r of rollupRows) {
      const key = `${r.rollup_date}|${r.service_slug}`;
      mergedMap.set(key, {
        date: String(r.rollup_date),
        serviceSlug: r.service_slug as ServiceSlug,
        uniqueVisitors: Number(r.unique_visitors || 0),
        pageviews: toNullableNum(r.pageviews),
        engagedInterests: Number(r.engaged_interest_count || 0),
        mobile: toNullableNum(r.mobile_pageviews),
        tablet: toNullableNum(r.tablet_pageviews),
        desktop: toNullableNum(r.desktop_pageviews),
      });
      if (String(r.rollup_date) !== todayIso) {
        mergeList(routeTotals, Array.isArray(r.top_routes) ? r.top_routes : []);
        mergeList(sourceTotals, Array.isArray(r.top_sources) ? r.top_sources : []);
        mergeList(campaignTotals, Array.isArray(r.top_campaigns) ? r.top_campaigns : []);
      }
    }

    for (const live of liveTodayRows) {
      const key = `${live.rollup_date}|${live.service_slug}`;
      const existing = mergedMap.get(key);
      mergedMap.set(key, {
        date: String(live.rollup_date),
        serviceSlug: live.service_slug as ServiceSlug,
        uniqueVisitors: Math.max(existing?.uniqueVisitors || 0, Number(live.unique_visitors || 0)),
        pageviews: Math.max(existing?.pageviews ?? 0, Number(live.pageviews || 0)),
        engagedInterests: existing?.engagedInterests || 0,
        mobile: Math.max(existing?.mobile ?? 0, Number(live.mobile_pageviews || 0)),
        tablet: Math.max(existing?.tablet ?? 0, Number(live.tablet_pageviews || 0)),
        desktop: Math.max(existing?.desktop ?? 0, Number(live.desktop_pageviews || 0)),
      });
    }

    // If raw visits still exist within retention window, prefer exact live aggregation for routes/sources/campaigns
    if (liveRoutesRows.length > 0) {
      routeTotals.clear();
      mergeList(routeTotals, liveRoutesRows as TopMetricItem[]);
    }
    if (liveSourcesRows.length > 0) {
      sourceTotals.clear();
      mergeList(sourceTotals, liveSourcesRows as TopMetricItem[]);
    }
    if (liveCampaignsRows.length > 0) {
      campaignTotals.clear();
      mergeList(campaignTotals, liveCampaignsRows as TopMetricItem[]);
    }

    let knownPageviewsSum = 0;
    let hasKnownPageviews = false;
    let hasLegacyUnavailablePageviews = false;
    let totalUniqueVisitors = 0;
    let totalEngagedInterests = 0;
    let mobileSum = 0;
    let tabletSum = 0;
    let desktopSum = 0;
    let hasKnownDevices = false;

    const byServiceMap = new Map<
      ServiceSlug,
      { serviceSlug: ServiceSlug; pageviews: number | null; uniqueVisitors: number; engagedInterests: number }
    >();
    const dailySeries: AnalyticsSummaryResponse['dailySeries'] = [];

    for (const entry of mergedMap.values()) {
      if (entry.pageviews === null) {
        hasLegacyUnavailablePageviews = true;
      } else {
        hasKnownPageviews = true;
        knownPageviewsSum += entry.pageviews;
      }

      totalUniqueVisitors += entry.uniqueVisitors;
      totalEngagedInterests += entry.engagedInterests;

      if (entry.mobile !== null || entry.tablet !== null || entry.desktop !== null) {
        hasKnownDevices = true;
        mobileSum += entry.mobile ?? 0;
        tabletSum += entry.tablet ?? 0;
        desktopSum += entry.desktop ?? 0;
      }

      dailySeries.push({
        date: entry.date,
        serviceSlug: entry.serviceSlug,
        uniqueVisitors: entry.uniqueVisitors,
        pageviews: entry.pageviews,
      });

      const svc = byServiceMap.get(entry.serviceSlug) || {
        serviceSlug: entry.serviceSlug,
        pageviews: null,
        uniqueVisitors: 0,
        engagedInterests: 0,
      };
      if (entry.pageviews !== null) {
        svc.pageviews = (svc.pageviews ?? 0) + entry.pageviews;
      }
      svc.uniqueVisitors += entry.uniqueVisitors;
      svc.engagedInterests += entry.engagedInterests;
      byServiceMap.set(entry.serviceSlug, svc);
    }

    const sortTop = (map: Map<string, number>): TopMetricItem[] =>
      Array.from(map.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);

    const routesByOrigin = new Map<string, TopMetricItem[]>();
    for (const rr of poweredByRoutesRows) {
      const origin = String(rr.origin_service || '').trim();
      if (!origin) continue;
      const list = routesByOrigin.get(origin) || [];
      if (list.length < 5) {
        list.push({ label: String(rr.label || '/'), count: Number(rr.count || 0) });
        routesByOrigin.set(origin, list);
      }
    }

    let poweredByBreakdown = poweredByRows
      .filter((r) => Boolean(r.origin_service))
      .map((r) => {
        const originService = String(r.origin_service);
        return {
          originService,
          clicks: Number(r.clicks || 0),
          uniqueVisitors: Number(r.unique_visitors || 0),
          lastClickAt: toNullableIso(r.last_click_at),
          discoveredRoutes: routesByOrigin.get(originService) || [],
        };
      });

    if (poweredByBreakdown.length === 0) {
      poweredByBreakdown = Array.from(campaignTotals.entries())
        .filter(([label]) => label.startsWith('powered_by:'))
        .map(([label, count]) => ({
          originService: label.slice('powered_by:'.length),
          clicks: count,
          uniqueVisitors: count,
          lastClickAt: null,
          discoveredRoutes: [],
        }))
        .sort((a, b) => b.clicks - a.clicks);
    }

    return {
      periodDays: safeDays,
      totalPageviews: hasKnownPageviews ? knownPageviewsSum : null,
      hasLegacyUnavailablePageviews,
      totalUniqueVisitors,
      totalEngagedInterests,
      deviceBreakdown: hasKnownDevices
        ? { mobile: mobileSum, tablet: tabletSum, desktop: desktopSum }
        : { mobile: null, tablet: null, desktop: null },
      dailySeries: dailySeries.sort((a, b) => a.date.localeCompare(b.date)),
      topRoutes: sortTop(routeTotals),
      topSources: sortTop(sourceTotals),
      topCampaigns: sortTop(campaignTotals),
      byService: Array.from(byServiceMap.values()).sort(
        (a, b) => (b.pageviews ?? b.uniqueVisitors) - (a.pageviews ?? a.uniqueVisitors)
      ),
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
    const safeRetention = Math.max(7, Math.min(90, Math.floor(retentionDays)));
    const [visitsDel, checksDel, occDel, schedDel, guardDel] = await Promise.all([
      this.sql.query(
        `WITH d AS (
           DELETE FROM observatory_visits
           WHERE visited_at < NOW() - ($1::int || ' days')::interval
           RETURNING id
         ) SELECT COUNT(*)::int AS c FROM d`,
        [safeRetention]
      ),
      this.sql.query(
        `WITH d AS (
           DELETE FROM observatory_health_checks
           WHERE checked_at < NOW() - ($1::int || ' days')::interval
           RETURNING id
         ) SELECT COUNT(*)::int AS c FROM d`,
        [safeRetention]
      ),
      this.sql.query(
        `WITH d AS (
           DELETE FROM observatory_error_occurrences
           WHERE occurred_at < NOW() - ($1::int || ' days')::interval
           RETURNING id
         ) SELECT COUNT(*)::int AS c FROM d`,
        [safeRetention]
      ),
      this.sql.query(
        `WITH d AS (
           DELETE FROM observatory_scheduler_runs
           WHERE started_at < NOW() - INTERVAL '90 days'
           RETURNING id
         ) SELECT COUNT(*)::int AS c FROM d`
      ),
      this.sql.query(
        `WITH d AS (
           DELETE FROM observatory_security_guards
           WHERE expires_at < NOW()
           RETURNING guard_key
         ) SELECT COUNT(*)::int AS c FROM d`
      ),
    ]);

    return {
      deletedVisits: Number(visitsDel[0]?.c || 0),
      deletedHealthChecks: Number(checksDel[0]?.c || 0),
      deletedErrorOccurrences: Number(occDel[0]?.c || 0),
      deletedSchedulerRuns: Number(schedDel[0]?.c || 0),
      deletedGuards: Number(guardDel[0]?.c || 0),
    };
  }

  public async recordErrorEvent(input: ErrorEventInput): Promise<{
    group: ErrorGroupRecord;
    isNewGroup: boolean;
  }> {
    const existing = await this.sql.query(
      `SELECT id FROM observatory_error_groups WHERE fingerprint = $1 LIMIT 1`,
      [input.fingerprint]
    );
    const isNewGroup = existing.length === 0;

    const groupRows = await this.sql.query(
      `INSERT INTO observatory_error_groups (
         fingerprint, service_slug, origin_channel, severity, error_name,
         normalized_message, primary_route, investigation_status, occurrences_count,
         first_release_version, last_release_version, first_seen_at, last_seen_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,'open',1,$8,$8,NOW(),NOW())
       ON CONFLICT (fingerprint) DO UPDATE SET
         occurrences_count = observatory_error_groups.occurrences_count + 1,
         severity = CASE
           WHEN EXCLUDED.severity = 'critical' THEN 'critical'
           WHEN observatory_error_groups.severity = 'critical' THEN 'critical'
           WHEN EXCLUDED.severity = 'error' OR observatory_error_groups.severity = 'error' THEN 'error'
           WHEN EXCLUDED.severity = 'warning' OR observatory_error_groups.severity = 'warning' THEN 'warning'
           ELSE 'info'
         END,
         investigation_status = CASE
           WHEN observatory_error_groups.investigation_status = 'resolved' THEN 'open'
           ELSE observatory_error_groups.investigation_status
         END,
         last_release_version = COALESCE(EXCLUDED.last_release_version, observatory_error_groups.last_release_version),
         last_seen_at = NOW()
       RETURNING *`,
      [
        input.fingerprint,
        input.serviceSlug,
        input.originChannel,
        input.severity,
        input.errorName.slice(0, 120),
        input.normalizedMessage.slice(0, 400),
        input.routePath,
        input.releaseVersion,
      ]
    );

    const group = mapErrorGroup(groupRows[0]);

    await this.sql.query(
      `INSERT INTO observatory_error_occurrences (
         group_id, service_slug, environment, origin_channel, severity,
         route_path, sanitized_message, sanitized_stack, browser_agent_summary,
         release_version, diagnostic_meta
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)`,
      [
        group.id,
        input.serviceSlug,
        input.environment,
        input.originChannel,
        input.severity,
        input.routePath,
        input.sanitizedMessage,
        input.sanitizedStack,
        input.browserAgentSummary,
        input.releaseVersion,
        JSON.stringify(input.diagnosticMeta || {}),
      ]
    );

    // Keep at most 50 recent samples per group to preserve Neon storage
    await this.sql.query(
      `DELETE FROM observatory_error_occurrences
       WHERE group_id = $1
         AND id NOT IN (
           SELECT id FROM observatory_error_occurrences
           WHERE group_id = $1
           ORDER BY occurred_at DESC
           LIMIT 50
         )`,
      [group.id]
    );

    return { group, isNewGroup };
  }

  public async listErrorGroups(filters?: {
    serviceSlug?: ServiceSlug;
    status?: ErrorInvestigationStatus;
    severity?: string;
    limit?: number;
  }): Promise<ErrorGroupRecord[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (filters?.serviceSlug) {
      params.push(filters.serviceSlug);
      clauses.push(`service_slug = $${params.length}`);
    }
    if (filters?.status) {
      params.push(filters.status);
      clauses.push(`investigation_status = $${params.length}`);
    }
    if (filters?.severity) {
      params.push(filters.severity);
      clauses.push(`severity = $${params.length}`);
    }

    const limit = Math.min(200, Math.max(1, filters?.limit ?? 80));
    params.push(limit);
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

    const rows = await this.sql.query(
      `SELECT * FROM observatory_error_groups
       ${whereSql}
       ORDER BY
         CASE investigation_status WHEN 'open' THEN 1 WHEN 'investigating' THEN 2 WHEN 'resolved' THEN 3 ELSE 4 END,
         last_seen_at DESC
       LIMIT $${params.length}`,
      params
    );
    return rows.map(mapErrorGroup);
  }

  public async getErrorGroupDetail(groupId: number): Promise<{
    group: ErrorGroupRecord | null;
    occurrences: ErrorOccurrenceRecord[];
  }> {
    const [groupRows, occRows] = await Promise.all([
      this.sql.query(`SELECT * FROM observatory_error_groups WHERE id = $1 LIMIT 1`, [groupId]),
      this.sql.query(
        `SELECT * FROM observatory_error_occurrences WHERE group_id = $1 ORDER BY occurred_at DESC LIMIT 25`,
        [groupId]
      ),
    ]);
    return {
      group: groupRows[0] ? mapErrorGroup(groupRows[0]) : null,
      occurrences: occRows.map(mapErrorOccurrence),
    };
  }

  public async updateErrorGroupStatus(
    groupId: number,
    status: ErrorInvestigationStatus
  ): Promise<ErrorGroupRecord | null> {
    const rows = await this.sql.query(
      `UPDATE observatory_error_groups
       SET investigation_status = $2,
           resolved_at = CASE WHEN $2 = 'resolved' THEN NOW() ELSE NULL END
       WHERE id = $1
       RETURNING *`,
      [groupId, status]
    );
    return rows[0] ? mapErrorGroup(rows[0]) : null;
  }

  public async countOpenErrorGroups(): Promise<number> {
    const rows = await this.sql.query(
      `SELECT COUNT(*)::int AS c FROM observatory_error_groups WHERE investigation_status IN ('open', 'investigating')`
    );
    return Number(rows[0]?.c || 0);
  }

  public async openOrConfirmIncident(input: OpenOrConfirmIncidentInput): Promise<UpsertIncidentResult> {
    const existing = await this.sql.query(
      `SELECT * FROM observatory_incidents
       WHERE dedup_key = $1 AND status IN ('open', 'acknowledged')
       LIMIT 1`,
      [input.dedupKey]
    );

    if (existing[0]) {
      const updated = await this.sql.query(
        `UPDATE observatory_incidents
         SET last_confirmed_at = NOW(),
             identified_cause = $2,
             severity = CASE WHEN $3 = 'critical' THEN 'critical' ELSE severity END
         WHERE id = $1
         RETURNING *`,
        [existing[0].id, input.identifiedCause, input.severity]
      );
      return { incident: mapIncident(updated[0]), isNewlyOpened: false };
    }

    const inserted = await this.sql.query(
      `INSERT INTO observatory_incidents (
         dedup_key, service_slug, incident_kind, severity, status,
         title, identified_cause, related_error_group_id
       ) VALUES ($1,$2,$3,$4,'open',$5,$6,$7)
       ON CONFLICT (dedup_key) WHERE status IN ('open', 'acknowledged')
       DO UPDATE SET last_confirmed_at = NOW(), identified_cause = EXCLUDED.identified_cause
       RETURNING *`,
      [
        input.dedupKey,
        input.serviceSlug,
        input.incidentKind,
        input.severity,
        input.title,
        input.identifiedCause,
        input.relatedErrorGroupId ?? null,
      ]
    );

    return { incident: mapIncident(inserted[0]), isNewlyOpened: true };
  }

  public async resolveOpenIncidentsByKind(
    serviceSlug: ServiceSlug,
    kinds: IncidentKind[]
  ): Promise<IncidentRecord[]> {
    if (kinds.length === 0) return [];
    const rows = await this.sql.query(
      `UPDATE observatory_incidents
       SET status = 'resolved',
           resolved_at = NOW(),
           duration_seconds = GREATEST(0, EXTRACT(EPOCH FROM (NOW() - opened_at))::int)
       WHERE service_slug = $1
         AND incident_kind = ANY($2::text[])
         AND status IN ('open', 'acknowledged')
       RETURNING *`,
      [serviceSlug, kinds]
    );
    return rows.map(mapIncident);
  }

  public async acknowledgeIncident(incidentId: number): Promise<IncidentRecord | null> {
    const rows = await this.sql.query(
      `UPDATE observatory_incidents
       SET status = 'acknowledged'
       WHERE id = $1 AND status = 'open'
       RETURNING *`,
      [incidentId]
    );
    return rows[0] ? mapIncident(rows[0]) : null;
  }

  public async updateIncidentNotificationMeta(incidentId: number, cooldownUntil: string): Promise<void> {
    await this.sql.query(
      `UPDATE observatory_incidents
       SET cooldown_until = $2::timestamptz,
           notifications_count = notifications_count + 1
       WHERE id = $1`,
      [incidentId, cooldownUntil]
    );
  }

  public async listIncidents(limit = 50): Promise<IncidentRecord[]> {
    const rows = await this.sql.query(
      `SELECT * FROM observatory_incidents
       ORDER BY CASE status WHEN 'open' THEN 1 WHEN 'acknowledged' THEN 2 ELSE 3 END, opened_at DESC
       LIMIT $1`,
      [limit]
    );
    return rows.map(mapIncident);
  }

  public async logNotification(input: NotificationLogInsert): Promise<NotificationLogRecord> {
    const rows = await this.sql.query(
      `INSERT INTO observatory_notification_log (
         incident_id, notification_type, sender_email, recipient_email,
         subject, reason, delivery_status, provider_message_id, provider_error
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING *`,
      [
        input.incidentId,
        input.notificationType,
        input.senderEmail,
        input.recipientEmail,
        input.subject,
        input.reason,
        input.deliveryStatus,
        input.providerMessageId,
        input.providerError,
      ]
    );
    return mapNotificationLog(rows[0]);
  }

  public async listNotificationLogs(limit = 50): Promise<NotificationLogRecord[]> {
    const rows = await this.sql.query(
      `SELECT * FROM observatory_notification_log ORDER BY created_at DESC LIMIT $1`,
      [limit]
    );
    return rows.map(mapNotificationLog);
  }

  public async countSentNotificationsTodayUtc(): Promise<number> {
    const rows = await this.sql.query(
      `SELECT COUNT(*)::int AS c
       FROM observatory_notification_log
       WHERE delivery_status = 'sent'
         AND created_at >= DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC')`
    );
    return Number(rows[0]?.c || 0);
  }

  public async getSettings(): Promise<ObservatorySettingsRecord> {
    const rows = await this.sql.query(
      `SELECT * FROM observatory_settings WHERE id = 'global' LIMIT 1`
    );
    if (rows[0]) return mapSettings(rows[0]);

    const defaultRecipient = process.env.OBSERVATORY_ALERT_TO?.trim() || 'filipe.nogueira@yesode.com';
    await this.sql.query(
      `INSERT INTO observatory_settings (id, alert_recipients) VALUES ('global', $1::text[]) ON CONFLICT (id) DO NOTHING`,
      [[defaultRecipient]]
    );
    return {
      id: 'global',
      alertRecipients: [defaultRecipient],
      cooldownMinutes: 60,
      dailyEmailBudget: 25,
      httpLatencyWarnMs: 1500,
      httpLatencyCritMs: 4000,
      dbLatencyWarnMs: 800,
      dbLatencyCritMs: 2500,
      schedulerStaleMinutes: 70,
      rawRetentionDays: 30,
      weeklyReportEnabled: true,
      updatedAt: new Date().toISOString(),
    };
  }

  public async updateSettings(
    patch: Partial<Omit<ObservatorySettingsRecord, 'id' | 'updatedAt'>>
  ): Promise<ObservatorySettingsRecord> {
    const current = await this.getSettings();
    const merged: ObservatorySettingsRecord = {
      ...current,
      ...patch,
      id: 'global',
      updatedAt: new Date().toISOString(),
    };

    const rows = await this.sql.query(
      `UPDATE observatory_settings SET
         alert_recipients = $1::text[],
         cooldown_minutes = $2,
         daily_email_budget = $3,
         http_latency_warn_ms = $4,
         http_latency_crit_ms = $5,
         db_latency_warn_ms = $6,
         db_latency_crit_ms = $7,
         scheduler_stale_minutes = $8,
         raw_retention_days = $9,
         weekly_report_enabled = $10,
         updated_at = NOW()
       WHERE id = 'global'
       RETURNING *`,
      [
        merged.alertRecipients,
        merged.cooldownMinutes,
        merged.dailyEmailBudget,
        merged.httpLatencyWarnMs,
        merged.httpLatencyCritMs,
        merged.dbLatencyWarnMs,
        merged.dbLatencyCritMs,
        merged.schedulerStaleMinutes,
        merged.rawRetentionDays,
        merged.weeklyReportEnabled,
      ]
    );
    return mapSettings(rows[0]);
  }

  public async checkAndIncrementRateLimit(
    key: string,
    maxCount: number,
    windowSeconds: number
  ): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
    const rows = await this.sql.query(
      `INSERT INTO observatory_security_guards (guard_key, guard_kind, counter, expires_at)
       VALUES ($1, 'rate_limit', 1, NOW() + ($2::int || ' seconds')::interval)
       ON CONFLICT (guard_key) DO UPDATE SET
         counter = CASE
           WHEN observatory_security_guards.expires_at < NOW() THEN 1
           ELSE observatory_security_guards.counter + 1
         END,
         expires_at = CASE
           WHEN observatory_security_guards.expires_at < NOW() THEN NOW() + ($2::int || ' seconds')::interval
           ELSE observatory_security_guards.expires_at
         END
       RETURNING counter, GREATEST(1, EXTRACT(EPOCH FROM (expires_at - NOW()))::int) AS ttl_sec`,
      [key, windowSeconds]
    );

    const counter = Number(rows[0]?.counter || 1);
    const retryAfterSeconds = Number(rows[0]?.ttl_sec || windowSeconds);
    return {
      allowed: counter <= maxCount,
      remaining: Math.max(0, maxCount - counter),
      retryAfterSeconds,
    };
  }

  public async consumeReplayNonce(nonceKey: string, ttlSeconds: number): Promise<boolean> {
    // Cleanup expired collision if the same nonce key was previously expired
    await this.sql.query(
      `DELETE FROM observatory_security_guards WHERE guard_key = $1 AND expires_at < NOW()`,
      [nonceKey]
    );

    const rows = await this.sql.query(
      `INSERT INTO observatory_security_guards (guard_key, guard_kind, counter, expires_at)
       VALUES ($1, 'hmac_nonce', 1, NOW() + ($2::int || ' seconds')::interval)
       ON CONFLICT (guard_key) DO NOTHING
       RETURNING guard_key`,
      [nonceKey, ttlSeconds]
    );
    return rows.length > 0;
  }

  public async estimateDatabaseSizeMb(): Promise<number | null> {
    try {
      const rows = await this.sql.query(
        `SELECT ROUND((pg_database_size(current_database())::numeric / (1024 * 1024)), 2)::float AS size_mb`
      );
      return rows[0]?.size_mb !== undefined ? Number(rows[0].size_mb) : null;
    } catch {
      return null;
    }
  }

  private mapAdminUser(row: Row): AdminUserRecord {
    return {
      id: Number(row.id),
      username: String(row.username),
      email: String(row.email || 'filipe.nogueira@yesode.com'),
      passwordHash: String(row.password_hash),
      sessionVersion: Number(row.session_version || 1),
      isActive: Boolean(row.is_active),
      totpSecretEncrypted: row.totp_secret_encrypted ? String(row.totp_secret_encrypted) : null,
      totpEnabled: Boolean(row.totp_enabled),
      lastLoginAt: toNullableIso(row.last_login_at),
      passwordUpdatedAt: toIso(row.password_updated_at),
      createdAt: toIso(row.created_at),
    };
  }

  public async hasActiveAdminUser(): Promise<boolean> {
    const rows = await this.sql.query(
      `SELECT 1 FROM observatory_admin_users WHERE is_active = TRUE LIMIT 1`
    );
    return rows.length > 0;
  }

  public async getActiveAdminUser(username = 'admin'): Promise<AdminUserRecord | null> {
    const rows = await this.sql.query(
      `SELECT * FROM observatory_admin_users
       WHERE (LOWER(username) = LOWER($1) OR LOWER(email) = LOWER($1)) AND is_active = TRUE
       LIMIT 1`,
      [username]
    );
    if (rows[0]) return this.mapAdminUser(rows[0]);

    const fallbackRows = await this.sql.query(
      `SELECT * FROM observatory_admin_users
       WHERE is_active = TRUE
       ORDER BY id ASC
       LIMIT 1`
    );
    return fallbackRows[0] ? this.mapAdminUser(fallbackRows[0]) : null;
  }

  public async getActiveAdminByIdentifier(identifier: string): Promise<AdminUserRecord | null> {
    const normalized = identifier.trim().toLowerCase();
    if (!normalized) return null;
    const rows = await this.sql.query(
      `SELECT * FROM observatory_admin_users
       WHERE is_active = TRUE
         AND (LOWER(email) = $1 OR LOWER(username) = $1)
       LIMIT 1`,
      [normalized]
    );
    return rows[0] ? this.mapAdminUser(rows[0]) : null;
  }

  public async getActiveAdminById(id: number): Promise<AdminUserRecord | null> {
    const rows = await this.sql.query(
      `SELECT * FROM observatory_admin_users
       WHERE id = $1 AND is_active = TRUE
       LIMIT 1`,
      [id]
    );
    return rows[0] ? this.mapAdminUser(rows[0]) : null;
  }

  public async listAdminUsers(): Promise<AdminUserPublicSummary[]> {
    const rows = await this.sql.query(
      `SELECT id, username, email, session_version, is_active, last_login_at, password_updated_at, created_at
       FROM observatory_admin_users
       ORDER BY id ASC`
    );
    return rows.map((row) => ({
      id: Number(row.id),
      username: String(row.username),
      email: String(row.email),
      sessionVersion: Number(row.session_version || 1),
      isActive: Boolean(row.is_active),
      totpSecretEncrypted: row.totp_secret_encrypted ? String(row.totp_secret_encrypted) : null,
      totpEnabled: Boolean(row.totp_enabled),
      lastLoginAt: toNullableIso(row.last_login_at),
      passwordUpdatedAt: toIso(row.password_updated_at),
      createdAt: toIso(row.created_at),
    }));
  }

  public async createInitialAdminUser(input: {
    username: string;
    email: string;
    passwordHash: string;
  }): Promise<AdminUserRecord | null> {
    const emailNorm = input.email.trim().toLowerCase();
    const userNorm = input.username.trim().toLowerCase();
    const rows = await this.sql.query(
      `INSERT INTO observatory_admin_users (username, email, password_hash)
       SELECT $1, $2, $3
       WHERE NOT EXISTS (SELECT 1 FROM observatory_admin_users WHERE is_active = TRUE)
       RETURNING *`,
      [userNorm, emailNorm, input.passwordHash]
    );
    return rows[0] ? this.mapAdminUser(rows[0]) : null;
  }

  public async createInitialAdmins(
    users: Array<{ username: string; email: string; passwordHash: string }>
  ): Promise<AdminUserRecord[]> {
    if (users.length === 0) return [];
    const created: AdminUserRecord[] = [];
    const first = await this.createInitialAdminUser(users[0]);
    if (!first) {
      return [];
    }
    created.push(first);
    for (let i = 1; i < users.length; i++) {
      const next = await this.createAdminUser(users[i]);
      created.push(next);
    }
    return created;
  }

  public async createAdminUser(input: {
    username: string;
    email: string;
    passwordHash: string;
  }): Promise<AdminUserRecord> {
    const emailNorm = input.email.trim().toLowerCase();
    const userNorm = input.username.trim().toLowerCase();
    const rows = await this.sql.query(
      `INSERT INTO observatory_admin_users (username, email, password_hash, session_version, is_active, password_updated_at)
       VALUES ($1, $2, $3, 1, TRUE, NOW())
       RETURNING *`,
      [userNorm, emailNorm, input.passwordHash]
    );
    return this.mapAdminUser(rows[0]);
  }

  public async setAdminActiveStatus(id: number, isActive: boolean): Promise<AdminUserRecord | null> {
    const rows = await this.sql.query(
      `UPDATE observatory_admin_users
       SET is_active = $2,
           session_version = session_version + 1
       WHERE id = $1
       RETURNING *`,
      [id, isActive]
    );
    return rows[0] ? this.mapAdminUser(rows[0]) : null;
  }

  public async updateAdminPasswordHash(
    id: number,
    passwordHash: string
  ): Promise<AdminUserRecord | null> {
    const rows = await this.sql.query(
      `UPDATE observatory_admin_users
       SET password_hash = $2,
           session_version = session_version + 1,
           password_updated_at = NOW(),
           is_active = TRUE
       WHERE id = $1
       RETURNING *`,
      [id, passwordHash]
    );
    return rows[0] ? this.mapAdminUser(rows[0]) : null;
  }

  public async upsertAdminPassword(input: {
    username: string;
    email: string;
    passwordHash: string;
  }): Promise<AdminUserRecord> {
    const rows = await this.sql.query(
      `INSERT INTO observatory_admin_users (username, email, password_hash, session_version, is_active, password_updated_at)
       VALUES ($1, $2, $3, 1, TRUE, NOW())
       ON CONFLICT (username) DO UPDATE SET
         email = EXCLUDED.email,
         password_hash = EXCLUDED.password_hash,
         session_version = observatory_admin_users.session_version + 1,
         is_active = TRUE,
         password_updated_at = NOW()
       RETURNING *`,
      [input.username, input.email, input.passwordHash]
    );
    return this.mapAdminUser(rows[0]);
  }

  public async recordAdminLoginSuccess(id: number): Promise<void> {
    await this.sql.query(
      `UPDATE observatory_admin_users SET last_login_at = NOW() WHERE id = $1`,
      [id]
    );
  }

  public async updateAdminTotp(
    id: number,
    totpSecretEncrypted: string | null,
    totpEnabled: boolean
  ): Promise<void> {
    await this.sql.query(
      `UPDATE observatory_admin_users
       SET totp_secret_encrypted = $2, totp_enabled = $3
       WHERE id = $1`,
      [id, totpSecretEncrypted, totpEnabled]
    );
  }

  public async getOrCreateSecuritySecret(
    keyName: string,
    generator: () => string
  ): Promise<string> {
    const existing = await this.sql.query(
      `SELECT secret_value FROM observatory_security_config WHERE config_key = $1 LIMIT 1`,
      [keyName]
    );
    if (existing[0]?.secret_value) {
      return String(existing[0].secret_value);
    }

    const generated = generator();
    await this.sql.query(
      `INSERT INTO observatory_security_config (config_key, secret_value)
       VALUES ($1, $2)
       ON CONFLICT (config_key) DO NOTHING`,
      [keyName, generated]
    );

    const resolved = await this.sql.query(
      `SELECT secret_value FROM observatory_security_config WHERE config_key = $1 LIMIT 1`,
      [keyName]
    );
    if (!resolved[0]?.secret_value) {
      throw new Error(`Failed to resolve security secret '${keyName}' in Neon.`);
    }
    return String(resolved[0].secret_value);
  }

  private mapRefreshToken(row: Row): RefreshTokenRecord {
    return {
      id: Number(row.id),
      adminId: Number(row.admin_id),
      familyId: String(row.family_id),
      tokenHash: String(row.token_hash),
      expiresAt: toIso(row.expires_at),
      rotatedAt: toNullableIso(row.rotated_at),
      revokedAt: toNullableIso(row.revoked_at),
      replacedByHash: row.replaced_by_hash ? String(row.replaced_by_hash) : null,
      createdAt: toIso(row.created_at),
      ipHash: row.ip_hash ? String(row.ip_hash) : null,
      userAgent: row.user_agent ? String(row.user_agent) : null,
    };
  }

  public async createRefreshToken(input: {
    adminId: number;
    familyId: string;
    tokenHash: string;
    expiresAt: string;
    ipHash?: string | null;
    userAgent?: string | null;
  }): Promise<RefreshTokenRecord> {
    const rows = await this.sql.query(
      `INSERT INTO observatory_refresh_tokens
         (admin_id, family_id, token_hash, expires_at, ip_hash, user_agent)
       VALUES ($1, $2, $3, $4::timestamptz, $5, $6)
       RETURNING *`,
      [
        input.adminId,
        input.familyId,
        input.tokenHash,
        input.expiresAt,
        input.ipHash ?? null,
        input.userAgent ?? null,
      ]
    );
    return this.mapRefreshToken(rows[0]);
  }

  public async getRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    const rows = await this.sql.query(
      `SELECT * FROM observatory_refresh_tokens WHERE token_hash = $1 LIMIT 1`,
      [tokenHash]
    );
    return rows[0] ? this.mapRefreshToken(rows[0]) : null;
  }

  public async rotateRefreshToken(input: {
    oldTokenHash: string;
    newTokenHash: string;
    newExpiresAt: string;
    ipHash?: string | null;
    userAgent?: string | null;
  }): Promise<RefreshTokenRecord | null> {
    const updated = await this.sql.query(
      `UPDATE observatory_refresh_tokens
       SET rotated_at = NOW(), replaced_by_hash = $2
       WHERE token_hash = $1
         AND rotated_at IS NULL
         AND revoked_at IS NULL
         AND expires_at > NOW()
       RETURNING admin_id, family_id, ip_hash, user_agent`,
      [input.oldTokenHash, input.newTokenHash]
    );
    if (!updated[0]) return null;

    return this.createRefreshToken({
      adminId: Number(updated[0].admin_id),
      familyId: String(updated[0].family_id),
      tokenHash: input.newTokenHash,
      expiresAt: input.newExpiresAt,
      ipHash: input.ipHash ?? (updated[0].ip_hash ? String(updated[0].ip_hash) : null),
      userAgent: input.userAgent ?? (updated[0].user_agent ? String(updated[0].user_agent) : null),
    });
  }

  public async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await this.sql.query(
      `UPDATE observatory_refresh_tokens
       SET revoked_at = NOW()
       WHERE family_id = $1 AND revoked_at IS NULL`,
      [familyId]
    );
  }

  public async revokeAllRefreshTokensForAdmin(adminId: number): Promise<void> {
    await this.sql.query(
      `UPDATE observatory_refresh_tokens
       SET revoked_at = NOW()
       WHERE admin_id = $1 AND revoked_at IS NULL`,
      [adminId]
    );
  }
}

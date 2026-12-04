import type {
  AdminUserPublicSummary,
  AdminUserRecord,
  AnalyticsSummaryResponse,
  DailyRollupRecord,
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
  Severity,
  VisitRecordInsert,
} from './entities/ObservatoryTypes.ts';

export interface SendAlertEmailInput {
  from: string;
  to: string[];
  subject: string;
  html: string;
}

export interface SendAlertEmailResult {
  ok: boolean;
  providerMessageId: string | null;
  error: string | null;
}

export interface IAlertNotificationPort {
  sendEmail(input: SendAlertEmailInput): Promise<SendAlertEmailResult>;
}

export interface LegacyDailyMetric {
  rollupDate: string;
  uniqueVisitors: number;
  engagedInterestCount: number;
  topSources: Array<{ label: string; count: number }>;
}

export interface ILegacyAnalyticsSyncPort {
  fetchDailySummary(): Promise<LegacyDailyMetric[]>;
}

export interface OpenOrConfirmIncidentInput {
  dedupKey: string;
  serviceSlug: ServiceSlug;
  incidentKind: IncidentKind;
  severity: IncidentSeverity;
  title: string;
  identifiedCause: string;
  relatedErrorGroupId?: number | null;
}

export interface UpsertIncidentResult {
  incident: IncidentRecord;
  isNewlyOpened: boolean;
}

export interface IObservatoryStoragePort {
  ping(): Promise<{ ok: boolean; latencyMs: number; error?: string }>;
  listServices(): Promise<ObservatoryServiceRecord[]>;
  updateServiceSnapshot(params: {
    slug: ServiceSlug;
    status: ServiceStatus;
    consecutiveFailures: number;
    httpLatencyMs: number | null;
    dbLatencyMs: number | null;
    releaseVersion: string | null;
    operatingMode: string | null;
    checkedAt: string;
  }): Promise<void>;

  recordHealthCheck(input: HealthCheckInsert): Promise<HealthCheckRecord>;
  listRecentHealthChecks(limitPerService?: number): Promise<HealthCheckRecord[]>;
  getUptimeSummaries30d(): Promise<ServiceUptimeSummary[]>;

  createSchedulerRun(source: SchedulerSource, expectedAt: string): Promise<SchedulerRunRecord>;
  finishSchedulerRun(params: {
    id: number;
    status: SchedulerRunStatus;
    servicesChecked: number;
    failuresDetected: number;
    durationMs: number;
    errorSummary: string | null;
  }): Promise<void>;
  getLastSchedulerRun(): Promise<SchedulerRunRecord | null>;
  listSchedulerRuns(limit?: number): Promise<SchedulerRunRecord[]>;

  recordVisit(input: VisitRecordInsert): Promise<void>;
  recordVisitsBatch(inputs: VisitRecordInsert[]): Promise<number>;
  upsertDailyRollup(rollup: Omit<DailyRollupRecord, 'updatedAt'>): Promise<void>;
  aggregateVisitsAndHealthForDate(dateIso: string): Promise<void>;
  getAnalyticsSummary(periodDays: number, serviceSlug?: ServiceSlug): Promise<AnalyticsSummaryResponse>;
  purgeExpiredRawRecords(retentionDays: number): Promise<{
    deletedVisits: number;
    deletedHealthChecks: number;
    deletedErrorOccurrences: number;
    deletedSchedulerRuns: number;
    deletedGuards: number;
  }>;

  recordErrorEvent(input: ErrorEventInput): Promise<{
    group: ErrorGroupRecord;
    isNewGroup: boolean;
  }>;
  listErrorGroups(filters?: {
    serviceSlug?: ServiceSlug;
    status?: ErrorInvestigationStatus;
    severity?: string;
    limit?: number;
  }): Promise<ErrorGroupRecord[]>;
  getErrorGroupDetail(groupId: number): Promise<{
    group: ErrorGroupRecord | null;
    occurrences: ErrorOccurrenceRecord[];
  }>;
  updateErrorGroupStatus(groupId: number, status: ErrorInvestigationStatus): Promise<ErrorGroupRecord | null>;
  countOpenErrorGroups(): Promise<number>;

  openOrConfirmIncident(input: OpenOrConfirmIncidentInput): Promise<UpsertIncidentResult>;
  resolveOpenIncidentsByKind(serviceSlug: ServiceSlug, kinds: IncidentKind[]): Promise<IncidentRecord[]>;
  acknowledgeIncident(incidentId: number): Promise<IncidentRecord | null>;
  updateIncidentNotificationMeta(incidentId: number, cooldownUntil: string): Promise<void>;
  listIncidents(limit?: number): Promise<IncidentRecord[]>;

  logNotification(input: NotificationLogInsert): Promise<NotificationLogRecord>;
  listNotificationLogs(limit?: number): Promise<NotificationLogRecord[]>;
  countSentNotificationsTodayUtc(): Promise<number>;

  getSettings(): Promise<ObservatorySettingsRecord>;
  updateSettings(patch: Partial<Omit<ObservatorySettingsRecord, 'id' | 'updatedAt'>>): Promise<ObservatorySettingsRecord>;

  checkAndIncrementRateLimit(key: string, maxCount: number, windowSeconds: number): Promise<{
    allowed: boolean;
    remaining: number;
    retryAfterSeconds: number;
  }>;
  consumeReplayNonce(nonceKey: string, ttlSeconds: number): Promise<boolean>;
  estimateDatabaseSizeMb(): Promise<number | null>;

  hasActiveAdminUser(): Promise<boolean>;
  getActiveAdminUser(username?: string): Promise<AdminUserRecord | null>;
  getActiveAdminByIdentifier(identifier: string): Promise<AdminUserRecord | null>;
  getActiveAdminById(id: number): Promise<AdminUserRecord | null>;
  listAdminUsers(): Promise<AdminUserPublicSummary[]>;
  createInitialAdminUser(input: {
    username: string;
    email: string;
    passwordHash: string;
  }): Promise<AdminUserRecord | null>;
  createInitialAdmins(
    users: Array<{ username: string; email: string; passwordHash: string }>
  ): Promise<AdminUserRecord[]>;
  createAdminUser(input: {
    username: string;
    email: string;
    passwordHash: string;
  }): Promise<AdminUserRecord>;
  setAdminActiveStatus(id: number, isActive: boolean): Promise<AdminUserRecord | null>;
  updateAdminPasswordHash(id: number, passwordHash: string): Promise<AdminUserRecord | null>;
  upsertAdminPassword(input: {
    username: string;
    email: string;
    passwordHash: string;
  }): Promise<AdminUserRecord>;
  recordAdminLoginSuccess(id: number): Promise<void>;
  updateAdminTotp(
    id: number,
    totpSecretEncrypted: string | null,
    totpEnabled: boolean
  ): Promise<void>;
  getOrCreateSecuritySecret(keyName: string, generator: () => string): Promise<string>;
  createRefreshToken(input: {
    adminId: number;
    familyId: string;
    tokenHash: string;
    expiresAt: string;
    ipHash?: string | null;
    userAgent?: string | null;
  }): Promise<RefreshTokenRecord>;
  getRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  rotateRefreshToken(input: {
    oldTokenHash: string;
    newTokenHash: string;
    newExpiresAt: string;
    ipHash?: string | null;
    userAgent?: string | null;
  }): Promise<RefreshTokenRecord | null>;
  revokeRefreshTokenFamily(familyId: string): Promise<void>;
  revokeAllRefreshTokensForAdmin(adminId: number): Promise<void>;
}

export interface BufferedBrowserErrorEvent {
  kind: 'browser_error';
  serviceSlug: ServiceSlug;
  environment: EnvironmentName;
  severity: Severity;
  errorName: string;
  normalizedMessage: string;
  sanitizedMessage: string;
  sanitizedStack: string | null;
  routePath: string | null;
  browserAgentSummary: string | null;
  releaseVersion: string | null;
  fingerprint: string;
  diagnosticCode: string | null;
  diagnosticMeta: Record<string, string | number | boolean | null>;
  occurredAt: string;
}

export interface BufferedVisitEvent {
  kind: 'visit';
  visit: VisitRecordInsert;
}

export type BufferedCollectEvent = BufferedVisitEvent | BufferedBrowserErrorEvent;

export interface MonthlyBufferCounters {
  monthKey: string;
  upstashCommands: number;
  collectEvents: number;
  cronRuns: number;
  neonWakeupsEstimate: number;
}

export interface AtomicCollectIngestResult {
  status: 'enqueued' | 'rate_limited' | 'deduplicated';
  retryAfterSeconds?: number;
  counters: MonthlyBufferCounters;
}

export interface ITelemetryBufferPort {
  readonly backendKind: 'upstash_redis' | 'memory_fallback';
  isAvailable(): boolean;
  checkAndIncrementRateLimit(
    key: string,
    maxCount: number,
    windowSeconds: number
  ): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }>;
  ingestCollectEventAtomic(params: {
    rateLimitKey: string;
    maxRateCount: number;
    rateWindowSeconds: number;
    dedupHash: string;
    dedupTtlSeconds: number;
    event: BufferedCollectEvent;
    skipEnqueue?: boolean;
  }): Promise<AtomicCollectIngestResult>;
  consumeReplayNonce(nonceHash: string, ttlSeconds: number): Promise<boolean>;
  enqueueCollectEvent(event: BufferedCollectEvent): Promise<void>;
  drainCollectEvents(maxBatch?: number): Promise<BufferedCollectEvent[]>;
  setWatchdogHeartbeat(epochSeconds: number, ttlSeconds?: number): Promise<void>;
  getWatchdogHeartbeat(): Promise<number | null>;
  getLastDailyRollupDate(): Promise<string | null>;
  setLastDailyRollupDate(dateIso: string): Promise<void>;
  incrementMonthlyCounter(
    field: 'upstashCommands' | 'collectEvents' | 'cronRuns' | 'neonWakeupsEstimate',
    delta?: number
  ): Promise<void>;
  getMonthlyCounters(): Promise<MonthlyBufferCounters>;
  getCachedJson<T>(key: string): Promise<T | null>;
  setCachedJson<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
  wasBudgetAlertSent(monthKey: string): Promise<boolean>;
  markBudgetAlertSent(monthKey: string): Promise<void>;
}

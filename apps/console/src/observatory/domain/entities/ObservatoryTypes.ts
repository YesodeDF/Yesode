export const SERVICE_SLUGS = [
  'yesode',
  'yesode-labs',
  'yesode-console',
  'yesode-portal',
  'moven',
  'see-you',
  'wedding-web',
  'wedding-photos',
] as const;

export type ServiceSlug = (typeof SERVICE_SLUGS)[number];

export type ServiceStatus = 'unknown' | 'online' | 'degraded' | 'offline' | 'maintenance';
export type DbStatus = 'ok' | 'degraded' | 'error' | 'not_applicable';
export type StorageStatus = 'ok' | 'degraded' | 'error' | 'not_applicable';
export type TriggerType = 'scheduled' | 'manual';
export type SchedulerSource = 'github_actions' | 'vercel_daily_cron' | 'manual_admin';
export type SchedulerRunStatus = 'running' | 'success' | 'partial_failure' | 'failed';
export type DeviceCategory = 'mobile' | 'tablet' | 'desktop';
export type OriginChannel = 'browser' | 'server';
export type Severity = 'info' | 'warning' | 'error' | 'critical';
export type EnvironmentName = 'production' | 'preview' | 'development';
export type InvestigationStatus = 'open' | 'investigating' | 'resolved' | 'ignored';
export type ErrorInvestigationStatus = InvestigationStatus;
export type IncidentKind =
  | 'service_unavailable'
  | 'database_failure'
  | 'storage_failure'
  | 'high_latency'
  | 'critical_server_error'
  | 'scheduler_inactive';
export type IncidentSeverity = 'warning' | 'critical';
export type IncidentStatus = 'open' | 'acknowledged' | 'resolved';
export type NotificationType =
  | 'incident_alert'
  | 'incident_recovered'
  | 'scheduler_alert'
  | 'weekly_report'
  | 'manual_test';
export type DeliveryStatus =
  | 'sent'
  | 'failed_provider'
  | 'suppressed_cooldown'
  | 'suppressed_daily_budget';

export interface ObservatoryServiceRecord {
  slug: ServiceSlug;
  displayName: string;
  baseUrl: string;
  healthUrl: string;
  hasRemoteDb: boolean;
  hasCloudStorage: boolean;
  currentStatus: ServiceStatus;
  consecutiveFailures: number;
  lastHttpLatencyMs: number | null;
  lastDbLatencyMs: number | null;
  lastReleaseVersion: string | null;
  lastOperatingMode: string | null;
  lastCheckedAt: string | null;
  isEnabled: boolean;
  updatedAt: string;
}

export interface HealthCheckInsert {
  serviceSlug: ServiceSlug;
  triggerType: TriggerType;
  overallStatus: Exclude<ServiceStatus, 'unknown'>;
  httpStatus: number | null;
  httpLatencyMs: number | null;
  dbStatus: DbStatus;
  dbLatencyMs: number | null;
  storageStatus: StorageStatus;
  operatingMode: string | null;
  releaseVersion: string | null;
  failureReason: string | null;
  checkedAt?: string;
}

export interface HealthCheckRecord extends HealthCheckInsert {
  id: number;
  checkedAt: string;
}

export interface SchedulerRunRecord {
  id: number;
  schedulerSource: SchedulerSource;
  expectedAt: string;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
  runStatus: SchedulerRunStatus;
  servicesChecked: number;
  failuresDetected: number;
  errorSummary: string | null;
}

export interface VisitRecordInsert {
  serviceSlug: ServiceSlug;
  visitorDayHmac: string;
  routePath: string;
  referrerDomain: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  qrCodeRef: string | null;
  deviceCategory: DeviceCategory;
  countryCode: string | null;
  visitedAt?: string;
}

export interface TopMetricItem {
  label: string;
  count: number;
}

export interface DailyRollupRecord {
  serviceSlug: ServiceSlug;
  rollupDate: string;
  uniqueVisitors: number;
  pageviews: number | null;
  engagedInterestCount: number;
  mobilePageviews: number | null;
  tabletPageviews: number | null;
  desktopPageviews: number | null;
  topRoutes: TopMetricItem[];
  topSources: TopMetricItem[];
  topCampaigns: TopMetricItem[];
  healthChecksTotal: number;
  healthChecksOk: number;
  avgHttpLatencyMs: number | null;
  avgDbLatencyMs: number | null;
  updatedAt: string;
}

export interface ErrorEventInput {
  serviceSlug: ServiceSlug;
  environment: EnvironmentName;
  originChannel: OriginChannel;
  severity: Severity;
  errorName: string;
  normalizedMessage: string;
  sanitizedMessage: string;
  sanitizedStack: string | null;
  routePath: string | null;
  browserAgentSummary: string | null;
  releaseVersion: string | null;
  fingerprint: string;
  diagnosticMeta: Record<string, string | number | boolean | null>;
}

export interface ErrorGroupRecord {
  id: number;
  fingerprint: string;
  serviceSlug: ServiceSlug;
  originChannel: OriginChannel;
  severity: Severity;
  errorName: string;
  normalizedMessage: string;
  primaryRoute: string | null;
  investigationStatus: InvestigationStatus;
  occurrencesCount: number;
  firstReleaseVersion: string | null;
  lastReleaseVersion: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
}

export interface ErrorOccurrenceRecord {
  id: number;
  groupId: number;
  serviceSlug: ServiceSlug;
  environment: EnvironmentName;
  originChannel: OriginChannel;
  severity: Severity;
  routePath: string | null;
  sanitizedMessage: string;
  sanitizedStack: string | null;
  browserAgentSummary: string | null;
  releaseVersion: string | null;
  diagnosticMeta: Record<string, unknown>;
  occurredAt: string;
}

export interface IncidentRecord {
  id: number;
  dedupKey: string;
  serviceSlug: ServiceSlug;
  incidentKind: IncidentKind;
  severity: IncidentSeverity;
  status: IncidentStatus;
  title: string;
  identifiedCause: string;
  relatedErrorGroupId: number | null;
  openedAt: string;
  lastConfirmedAt: string;
  resolvedAt: string | null;
  durationSeconds: number | null;
  cooldownUntil: string | null;
  notificationsCount: number;
}

export interface NotificationLogInsert {
  incidentId: number | null;
  notificationType: NotificationType;
  senderEmail: string;
  recipientEmail: string;
  subject: string;
  reason: string;
  deliveryStatus: DeliveryStatus;
  providerMessageId: string | null;
  providerError: string | null;
}

export interface NotificationLogRecord extends NotificationLogInsert {
  id: number;
  createdAt: string;
}

export interface ObservatorySettingsRecord {
  id: 'global';
  alertRecipients: string[];
  cooldownMinutes: number;
  dailyEmailBudget: number;
  httpLatencyWarnMs: number;
  httpLatencyCritMs: number;
  dbLatencyWarnMs: number;
  dbLatencyCritMs: number;
  schedulerStaleMinutes: number;
  rawRetentionDays: number;
  weeklyReportEnabled: boolean;
  updatedAt: string;
}

export interface ServiceUptimeSummary {
  serviceSlug: ServiceSlug;
  uptimePercent30d: number | null;
  totalChecks30d: number;
  okChecks30d: number;
}

export interface PoweredByOriginSummary {
  originService: string;
  clicks: number;
  uniqueVisitors: number;
  lastClickAt: string | null;
  discoveredRoutes: TopMetricItem[];
}

export interface AnalyticsSummaryResponse {
  periodDays: number;
  totalPageviews: number | null;
  hasLegacyUnavailablePageviews: boolean;
  totalUniqueVisitors: number;
  totalEngagedInterests: number;
  deviceBreakdown: {
    mobile: number | null;
    tablet: number | null;
    desktop: number | null;
  };
  dailySeries: Array<{
    date: string;
    serviceSlug: ServiceSlug;
    uniqueVisitors: number;
    pageviews: number | null;
  }>;
  topRoutes: TopMetricItem[];
  topSources: TopMetricItem[];
  topCampaigns: TopMetricItem[];
  byService: Array<{
    serviceSlug: ServiceSlug;
    pageviews: number | null;
    uniqueVisitors: number;
    engagedInterests: number;
  }>;
  poweredByBreakdown: PoweredByOriginSummary[];
}

export type BudgetLevel = 'normal' | 'warning_50' | 'economic_75' | 'survival_90';

export interface BudgetStatusSummary {
  level: BudgetLevel;
  neonEstimatedCuhMonth: number;
  neonCuhLimit: number;
  upstashCommandsMonth: number;
  upstashCommandsLimit: number;
  neonStorageMb: number | null;
  neonStorageLimitMb: number;
  resendEmailsToday: number;
  resendDailyBudget: number;
  maxPercentUsed: number;
  bufferBackend: 'upstash_redis' | 'memory_fallback';
  activeProtections: string[];
}

export interface ObservatoryOverviewPayload {
  generatedAt: string;
  globalStatus: 'operational' | 'degraded' | 'critical';
  counts: {
    online: number;
    degraded: number;
    offline: number;
    maintenance: number;
    openIncidents: number;
    openErrorGroups: number;
  };
  services: ObservatoryServiceRecord[];
  uptimeSummaries: ServiceUptimeSummary[];
  recentHealthChecks: HealthCheckRecord[];
  lastSchedulerRun: SchedulerRunRecord | null;
  schedulerHistory: SchedulerRunRecord[];
  schedulerIsStale: boolean;
  openIncidents: IncidentRecord[];
  recentIncidents: IncidentRecord[];
  notifications: NotificationLogRecord[];
  settings: ObservatorySettingsRecord;
  storageEstimateMb: number | null;
  budgetStatus: BudgetStatusSummary;
}

export interface AdminUserRecord {
  id: number;
  username: string;
  email: string;
  passwordHash: string;
  sessionVersion: number;
  isActive: boolean;
  totpSecretEncrypted?: string | null;
  totpEnabled?: boolean;
  lastLoginAt: string | null;
  passwordUpdatedAt: string;
  createdAt: string;
}

export type AdminUserPublicSummary = Omit<AdminUserRecord, 'passwordHash' | 'totpSecretEncrypted'>;

export interface RefreshTokenRecord {
  id: number;
  adminId: number;
  familyId: string;
  tokenHash: string;
  expiresAt: string;
  rotatedAt: string | null;
  revokedAt: string | null;
  replacedByHash: string | null;
  createdAt: string;
  ipHash: string | null;
  userAgent: string | null;
}

export interface RefreshTokenRecord {
  id: number;
  adminId: number;
  familyId: string;
  tokenHash: string;
  expiresAt: string;
  rotatedAt: string | null;
  revokedAt: string | null;
  replacedByHash: string | null;
  createdAt: string;
  ipHash: string | null;
  userAgent: string | null;
}

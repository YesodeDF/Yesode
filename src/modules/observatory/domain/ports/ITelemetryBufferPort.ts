import type {
  EnvironmentName,
  ServiceSlug,
  Severity,
  VisitRecordInsert,
} from '../entities/ObservatoryTypes.ts';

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

export interface ITelemetryBufferPort {
  readonly backendKind: 'upstash_redis' | 'memory_fallback';
  isAvailable(): boolean;
  checkAndIncrementRateLimit(
    key: string,
    maxCount: number,
    windowSeconds: number
  ): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }>;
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

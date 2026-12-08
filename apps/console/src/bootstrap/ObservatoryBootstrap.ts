import type {
  IObservatoryStoragePort,
  ITelemetryBufferPort,
} from '../observatory/domain/ObservatoryPorts.ts';
import { InMemoryTelemetryBufferAdapter } from '../observatory/infrastructure/buffer/InMemoryTelemetryBufferAdapter.ts';
import { UpstashRestBufferAdapter } from '../observatory/infrastructure/buffer/UpstashRestBufferAdapter.ts';
import { NeonHttpPostgresAdapter } from '../observatory/infrastructure/db/NeonHttpPostgresAdapter.ts';
import { ensureObservatorySchema } from '../observatory/infrastructure/db/ObservatorySchemaBootstrap.ts';
import { ResendEmailNotificationAdapter } from '../observatory/infrastructure/notifications/ResendEmailNotificationAdapter.ts';
import { HmacRequestSignerAdapter } from '../observatory/infrastructure/security/HmacRequestSignerAdapter.ts';
import { MovenSignedAnalyticsAdapter } from '../observatory/infrastructure/sync/MovenSignedAnalyticsAdapter.ts';
import { AlertDispatcherService } from '../observatory/application/AlertDispatcherService.ts';
import { IngestBrowserTelemetryUseCase } from '../observatory/application/IngestBrowserTelemetryUseCase.ts';
import { IngestServerEventUseCase } from '../observatory/application/IngestServerEventUseCase.ts';
import { RunDailyRollupAndRetentionUseCase } from '../observatory/application/RunDailyRollupAndRetentionUseCase.ts';
import { RunScheduledChecksUseCase } from '../observatory/application/RunScheduledChecksUseCase.ts';

export interface ObservatoryRuntime {
  databaseUrl: string;
  storage: IObservatoryStoragePort;
  buffer: ITelemetryBufferPort;
  alerts: AlertDispatcherService;
  runScheduledChecks: RunScheduledChecksUseCase;
  ingestBrowser: IngestBrowserTelemetryUseCase;
  ingestServer: IngestServerEventUseCase;
  runDailyMaintenance: RunDailyRollupAndRetentionUseCase;
  ensureSchemaReady: () => Promise<void>;
}

let cachedRuntime: ObservatoryRuntime | null = null;
let cachedDbUrl: string | null = null;
let cachedBuffer: ITelemetryBufferPort | null = null;

export function detectNeonDatabaseEnvKey(): string {
  const directCandidates = [
    'OBSERVATORY_DATABASE_URL',
    'DATABASE_URL',
    'POSTGRES_URL',
    'POSTGRES_PRISMA_URL',
    'NEON_DATABASE_URL',
    'STORAGE_DATABASE_URL',
    'STORAGE_POSTGRES_URL',
    'DATABASE_URL_UNPOOLED',
    'POSTGRES_URL_NON_POOLING',
  ];

  for (const key of directCandidates) {
    const trimmed = (process.env[key] || '').trim();
    if (trimmed.startsWith('postgres://') || trimmed.startsWith('postgresql://')) {
      return key;
    }
  }

  for (const [key, val] of Object.entries(process.env)) {
    if (!val) continue;
    if (/_URL$/i.test(key)) {
      const trimmed = val.trim();
      if (trimmed.startsWith('postgres://') || trimmed.startsWith('postgresql://')) {
        return key;
      }
    }
  }

  return '';
}

export function resolveNeonDatabaseUrl(): string {
  const key = detectNeonDatabaseEnvKey();
  return key ? (process.env[key] || '').trim() : '';
}

export function getTelemetryBuffer(): ITelemetryBufferPort {
  const upstashUrl = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ''
  ).trim();
  const upstashToken = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ''
  ).trim();

  if (upstashUrl && upstashToken) {
    if (!(cachedBuffer instanceof UpstashRestBufferAdapter)) {
      cachedBuffer = new UpstashRestBufferAdapter(upstashUrl, upstashToken);
    }
    return cachedBuffer;
  }

  if (!cachedBuffer) {
    cachedBuffer = new InMemoryTelemetryBufferAdapter();
  }
  return cachedBuffer;
}

export function getObservatoryRuntime(): ObservatoryRuntime {
  const dbUrl = resolveNeonDatabaseUrl();
  if (!dbUrl) {
    throw new Error(
      'Neon database connection not found (set DATABASE_URL or OBSERVATORY_DATABASE_URL).',
    );
  }

  const buffer = getTelemetryBuffer();
  if (cachedRuntime && cachedDbUrl === dbUrl) {
    return cachedRuntime;
  }

  const storage = new NeonHttpPostgresAdapter(dbUrl);
  const notifier = new ResendEmailNotificationAdapter();
  const movenSync = new MovenSignedAnalyticsAdapter();
  const requestSigner = new HmacRequestSignerAdapter();
  const alerts = new AlertDispatcherService(storage, notifier);
  const runDailyMaintenance = new RunDailyRollupAndRetentionUseCase(storage, alerts, movenSync);

  cachedDbUrl = dbUrl;
  cachedRuntime = {
    databaseUrl: dbUrl,
    storage,
    buffer,
    alerts,
    runScheduledChecks: new RunScheduledChecksUseCase(
      storage,
      alerts,
      buffer,
      movenSync,
      runDailyMaintenance,
      requestSigner,
    ),
    ingestBrowser: new IngestBrowserTelemetryUseCase(buffer, storage),
    ingestServer: new IngestServerEventUseCase(storage, alerts),
    runDailyMaintenance,
    ensureSchemaReady: () => ensureObservatorySchema(dbUrl, buffer),
  };

  return cachedRuntime;
}

export function tryGetObservatoryStorage(): IObservatoryStoragePort | null {
  try {
    return getObservatoryRuntime().storage;
  } catch {
    return null;
  }
}

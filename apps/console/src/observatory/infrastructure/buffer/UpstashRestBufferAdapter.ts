import { Redis } from '@upstash/redis';
import type {
  AtomicCollectIngestResult,
  BufferedCollectEvent,
  ITelemetryBufferPort,
  MonthlyBufferCounters,
} from '../../domain/ObservatoryPorts.ts';

/**
 * Upstash Redis REST adapter powered by @upstash/redis (zero TCP connections, 0 Neon CU-h).
 * Uses pipeline batching + 30s counter cache to minimize free-tier command consumption (500k cmds/month).
 */
export class UpstashRestBufferAdapter implements ITelemetryBufferPort {
  public readonly backendKind = 'upstash_redis' as const;
  private readonly redis: Redis;
  private readonly configured: boolean;
  private cachedCounters: { value: MonthlyBufferCounters; expiresAtMs: number } | null = null;
  private enqueueCount = 0;

  constructor(restUrl: string, restToken: string) {
    const url = restUrl.trim().replace(/\/+$/, '');
    const token = restToken.trim();
    this.configured = Boolean(url && token);
    this.redis = new Redis({ url, token });
  }

  public isAvailable(): boolean {
    return this.configured;
  }

  private currentMonthKey(): string {
    return new Date().toISOString().slice(0, 7);
  }

  public async checkAndIncrementRateLimit(
    key: string,
    maxCount: number,
    windowSeconds: number
  ): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
    const redisKey = `obs:rl:${key}`;
    const monthKey = this.currentMonthKey();
    const pipe = this.redis.pipeline();
    pipe.incr(redisKey);
    pipe.expire(redisKey, windowSeconds, 'NX');
    pipe.ttl(redisKey);
    pipe.hincrby(`obs:metrics:${monthKey}`, 'upstashCommands', 4);
    const res = await pipe.exec<[number, number, number, number]>();

    const counter = Number(res[0] || 1);
    const ttl = Math.max(1, Number(res[2] || windowSeconds));
    return {
      allowed: counter <= maxCount,
      remaining: Math.max(0, maxCount - counter),
      retryAfterSeconds: ttl,
    };
  }

  public async enqueueCollectEvent(event: BufferedCollectEvent): Promise<void> {
    const monthKey = this.currentMonthKey();
    const pipe = this.redis.pipeline();
    pipe.lpush('obs:ingest_queue', JSON.stringify(event));
    pipe.ltrim('obs:ingest_queue', 0, 4999);
    pipe.hincrby(`obs:metrics:${monthKey}`, 'collectEvents', 1);
    pipe.hincrby(`obs:metrics:${monthKey}`, 'upstashCommands', 4);
    await pipe.exec();
  }

  public async ingestCollectEventAtomic(params: {
    rateLimitKey: string;
    maxRateCount: number;
    rateWindowSeconds: number;
    dedupHash: string;
    dedupTtlSeconds: number;
    event: BufferedCollectEvent;
    skipEnqueue?: boolean;
  }): Promise<AtomicCollectIngestResult> {
    const monthKey = this.currentMonthKey();
    const rlKey = `obs:rl:${params.rateLimitKey}`;
    const dedupKey = `obs:dedup:${params.dedupHash}`;

    const nowMs = Date.now();
    const needCountersFetch =
      !this.cachedCounters ||
      this.cachedCounters.expiresAtMs < nowMs ||
      this.cachedCounters.value.monthKey !== monthKey;

    const pipe1 = this.redis.pipeline();
    pipe1.incr(rlKey);
    pipe1.expire(rlKey, params.rateWindowSeconds, 'NX');
    pipe1.set(dedupKey, '1', { ex: params.dedupTtlSeconds, nx: true });
    if (needCountersFetch) {
      pipe1.hgetall<Record<string, string | number>>(`obs:metrics:${monthKey}`);
    }

    const res1 = await pipe1.exec<[number, number, string | null, Record<string, string | number>?]>();
    const counter = Number(res1[0] || 1);
    const dedupOk = res1[2] === 'OK';

    if (needCountersFetch) {
      const map = res1[3] || {};
      this.cachedCounters = {
        value: {
          monthKey,
          upstashCommands: Number(map.upstashCommands || 0),
          collectEvents: Number(map.collectEvents || 0),
          cronRuns: Number(map.cronRuns || 0),
          neonWakeupsEstimate: Number(map.neonWakeupsEstimate || 0),
        },
        expiresAtMs: nowMs + 30_000,
      };
    }

    const counters = this.cachedCounters!.value;

    if (counter > params.maxRateCount) {
      return {
        status: 'rate_limited',
        retryAfterSeconds: params.rateWindowSeconds,
        counters,
      };
    }

    if (!dedupOk) {
      return {
        status: 'deduplicated',
        counters,
      };
    }

    if (params.skipEnqueue) {
      return {
        status: 'enqueued',
        counters,
      };
    }

    this.enqueueCount += 1;
    const pipe2 = this.redis.pipeline();
    pipe2.lpush('obs:ingest_queue', JSON.stringify(params.event));
    if (this.enqueueCount % 10 === 1) {
      pipe2.ltrim('obs:ingest_queue', 0, 4999);
    }
    pipe2.hincrby(`obs:metrics:${monthKey}`, 'collectEvents', 1);
    pipe2.hincrby(`obs:metrics:${monthKey}`, 'upstashCommands', needCountersFetch ? 7 : 6);
    await pipe2.exec();

    counters.collectEvents += 1;
    counters.upstashCommands += needCountersFetch ? 7 : 6;

    return {
      status: 'enqueued',
      counters,
    };
  }

  public async consumeReplayNonce(nonceHash: string, ttlSeconds: number): Promise<boolean> {
    const res = await this.redis.set(`obs:nonce:${nonceHash}`, '1', {
      ex: ttlSeconds,
      nx: true,
    });
    return res === 'OK';
  }

  public async drainCollectEvents(maxBatch = 500): Promise<BufferedCollectEvent[]> {
    const safeLimit = Math.max(1, Math.min(1000, maxBatch));
    const monthKey = this.currentMonthKey();
    const pipe = this.redis.pipeline();
    pipe.lrange<string>('obs:ingest_queue', -safeLimit, -1);
    pipe.ltrim('obs:ingest_queue', 0, -(safeLimit + 1));
    pipe.hincrby(`obs:metrics:${monthKey}`, 'upstashCommands', 3);
    const res = await pipe.exec<[unknown[], string, number]>();

    const rawItems = Array.isArray(res[0]) ? res[0] : [];
    const parsed: BufferedCollectEvent[] = [];
    for (let i = rawItems.length - 1; i >= 0; i--) {
      try {
        const entry = rawItems[i];
        const obj = (typeof entry === 'string' ? JSON.parse(entry) : entry) as BufferedCollectEvent;
        if (obj && (obj.kind === 'visit' || obj.kind === 'browser_error')) {
          parsed.push(obj);
        }
      } catch {
        // Skip malformed entry
      }
    }
    return parsed;
  }

  public async setWatchdogHeartbeat(epochSeconds: number, ttlSeconds = 172800): Promise<void> {
    const monthKey = this.currentMonthKey();
    const pipe = this.redis.pipeline();
    pipe.set('obs:scheduler:last_ok_epoch', String(epochSeconds), { ex: ttlSeconds });
    pipe.hincrby(`obs:metrics:${monthKey}`, 'upstashCommands', 2);
    await pipe.exec();
  }

  public async getWatchdogHeartbeat(): Promise<number | null> {
    const raw = await this.redis.get<string | number>('obs:scheduler:last_ok_epoch');
    if (raw === null || raw === undefined) return null;
    const num = Number.parseInt(String(raw), 10);
    return Number.isFinite(num) ? num : null;
  }

  public async getLastDailyRollupDate(): Promise<string | null> {
    const raw = await this.redis.get<string>('obs:scheduler:last_rollup_date');
    return typeof raw === 'string' && raw ? raw : null;
  }

  public async setLastDailyRollupDate(dateIso: string): Promise<void> {
    await this.redis.set('obs:scheduler:last_rollup_date', dateIso, { ex: 60 * 60 * 24 * 10 });
  }

  public async incrementMonthlyCounter(
    field: 'upstashCommands' | 'collectEvents' | 'cronRuns' | 'neonWakeupsEstimate',
    delta = 1
  ): Promise<void> {
    const monthKey = this.currentMonthKey();
    const metricsKey = `obs:metrics:${monthKey}`;
    const pipe = this.redis.pipeline();
    pipe.hincrby(metricsKey, field, delta);
    pipe.expire(metricsKey, 60 * 60 * 24 * 45, 'NX');
    await pipe.exec();
  }

  public async getMonthlyCounters(): Promise<MonthlyBufferCounters> {
    const monthKey = this.currentMonthKey();
    const raw = await this.redis.hgetall<Record<string, string | number>>(`obs:metrics:${monthKey}`);
    const map = raw || {};
    return {
      monthKey,
      upstashCommands: Number(map.upstashCommands || 0),
      collectEvents: Number(map.collectEvents || 0),
      cronRuns: Number(map.cronRuns || 0),
      neonWakeupsEstimate: Number(map.neonWakeupsEstimate || 0),
    };
  }

  public async getCachedJson<T>(key: string): Promise<T | null> {
    const raw = await this.redis.get<T | string>(`obs:cache:${key}`);
    if (raw === null || raw === undefined) return null;
    if (typeof raw === 'string') {
      try {
        return JSON.parse(raw) as T;
      } catch {
        return null;
      }
    }
    return raw;
  }

  public async setCachedJson<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    await this.redis.set(`obs:cache:${key}`, JSON.stringify(value), { ex: ttlSeconds });
  }

  public async wasBudgetAlertSent(monthKey: string): Promise<boolean> {
    const val = await this.redis.get(`obs:budget_alert:${monthKey}`);
    return Boolean(val);
  }

  public async markBudgetAlertSent(monthKey: string): Promise<void> {
    await this.redis.set(`obs:budget_alert:${monthKey}`, '1', { ex: 60 * 60 * 24 * 35 });
  }
}

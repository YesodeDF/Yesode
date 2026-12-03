import type {
  AtomicCollectIngestResult,
  BufferedCollectEvent,
  ITelemetryBufferPort,
  MonthlyBufferCounters,
} from '../../domain/ObservatoryPorts.ts';

/**
 * In-memory buffer adapter for unit/integration tests and local development without Upstash Redis.
 */
export class InMemoryTelemetryBufferAdapter implements ITelemetryBufferPort {
  public readonly backendKind = 'memory_fallback' as const;
  public queue: BufferedCollectEvent[] = [];
  public watchdogHeartbeatEpoch: number | null = null;
  public lastRollupDate: string | null = null;
  public rateLimits = new Map<string, { counter: number; expiresAtMs: number }>();
  public dedupKeys = new Map<string, number>();
  public replayNonces = new Map<string, number>();
  public cache = new Map<string, { value: string; expiresAtMs: number }>();
  public budgetAlertsSent = new Set<string>();
  public counters: MonthlyBufferCounters = {
    monthKey: new Date().toISOString().slice(0, 7),
    upstashCommands: 0,
    collectEvents: 0,
    cronRuns: 0,
    neonWakeupsEstimate: 0,
  };

  public isAvailable(): boolean {
    return true;
  }

  public async checkAndIncrementRateLimit(
    key: string,
    maxCount: number,
    windowSeconds: number
  ): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
    const now = Date.now();
    const entry = this.rateLimits.get(key);
    if (!entry || entry.expiresAtMs < now) {
      this.rateLimits.set(key, { counter: 1, expiresAtMs: now + windowSeconds * 1000 });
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

  public async enqueueCollectEvent(event: BufferedCollectEvent): Promise<void> {
    this.queue.push(event);
    this.counters.collectEvents += 1;
    if (this.queue.length > 5000) {
      this.queue.shift();
    }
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
    const rl = await this.checkAndIncrementRateLimit(
      params.rateLimitKey,
      params.maxRateCount,
      params.rateWindowSeconds
    );
    if (!rl.allowed) {
      return {
        status: 'rate_limited',
        retryAfterSeconds: rl.retryAfterSeconds,
        counters: { ...this.counters },
      };
    }

    const now = Date.now();
    const existingDedup = this.dedupKeys.get(params.dedupHash);
    if (existingDedup && existingDedup > now) {
      return {
        status: 'deduplicated',
        counters: { ...this.counters },
      };
    }
    this.dedupKeys.set(params.dedupHash, now + params.dedupTtlSeconds * 1000);

    if (!params.skipEnqueue) {
      await this.enqueueCollectEvent(params.event);
    }

    return {
      status: 'enqueued',
      counters: { ...this.counters },
    };
  }

  public async consumeReplayNonce(nonceHash: string, ttlSeconds: number): Promise<boolean> {
    const now = Date.now();
    const existing = this.replayNonces.get(nonceHash);
    if (existing && existing > now) {
      return false;
    }
    this.replayNonces.set(nonceHash, now + ttlSeconds * 1000);
    return true;
  }

  public async drainCollectEvents(maxBatch = 500): Promise<BufferedCollectEvent[]> {
    return this.queue.splice(0, maxBatch);
  }

  public async setWatchdogHeartbeat(epochSeconds: number): Promise<void> {
    this.watchdogHeartbeatEpoch = epochSeconds;
  }

  public async getWatchdogHeartbeat(): Promise<number | null> {
    return this.watchdogHeartbeatEpoch;
  }

  public async getLastDailyRollupDate(): Promise<string | null> {
    return this.lastRollupDate;
  }

  public async setLastDailyRollupDate(dateIso: string): Promise<void> {
    this.lastRollupDate = dateIso;
  }

  public async incrementMonthlyCounter(
    field: 'upstashCommands' | 'collectEvents' | 'cronRuns' | 'neonWakeupsEstimate',
    delta = 1
  ): Promise<void> {
    this.counters[field] += delta;
  }

  public async getMonthlyCounters(): Promise<MonthlyBufferCounters> {
    return { ...this.counters };
  }

  public async getCachedJson<T>(key: string): Promise<T | null> {
    const hit = this.cache.get(key);
    if (!hit || hit.expiresAtMs < Date.now()) return null;
    return JSON.parse(hit.value) as T;
  }

  public async setCachedJson<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    this.cache.set(key, {
      value: JSON.stringify(value),
      expiresAtMs: Date.now() + ttlSeconds * 1000,
    });
  }

  public async wasBudgetAlertSent(monthKey: string): Promise<boolean> {
    return this.budgetAlertsSent.has(monthKey);
  }

  public async markBudgetAlertSent(monthKey: string): Promise<void> {
    this.budgetAlertsSent.add(monthKey);
  }
}

import type {
  BudgetLevel,
  BudgetStatusSummary,
  ObservatorySettingsRecord,
} from '../entities/ObservatoryTypes.ts';
import type { MonthlyBufferCounters } from '../ObservatoryPorts.ts';

export const FREE_TIER_LIMITS = {
  NEON_CU_HOURS_MONTH: 100,
  UPSTASH_COMMANDS_MONTH: 500_000,
  NEON_STORAGE_MB: 1024,
} as const;

export class BudgetGuardService {
  /**
   * Estimates Neon CU-hours for the current month on a fixed 0.25 CU instance:
   * - Each cron run keeps Neon awake ~5.06 min (~0.0211 CU-h)
   * - Each isolated wakeup (admin session / server event) averages ~5.05 min (~0.0210 CU-h)
   */
  public static evaluateBudget(params: {
    counters: MonthlyBufferCounters;
    storageEstimateMb: number | null;
    resendEmailsToday: number;
    settings: ObservatorySettingsRecord;
    bufferBackend: 'upstash_redis' | 'memory_fallback';
  }): BudgetStatusSummary {
    const cronCuh = params.counters.cronRuns * 0.0211;
    const extraWakeupCuh = params.counters.neonWakeupsEstimate * 0.021;
    const neonEstimatedCuhMonth = Number((cronCuh + extraWakeupCuh).toFixed(2));

    const neonPct = (neonEstimatedCuhMonth / FREE_TIER_LIMITS.NEON_CU_HOURS_MONTH) * 100;
    const upstashPct =
      params.bufferBackend === 'upstash_redis'
        ? (params.counters.upstashCommands / FREE_TIER_LIMITS.UPSTASH_COMMANDS_MONTH) * 100
        : 0;
    const storagePct =
      params.storageEstimateMb !== null
        ? (params.storageEstimateMb / FREE_TIER_LIMITS.NEON_STORAGE_MB) * 100
        : 0;
    const emailPct = (params.resendEmailsToday / Math.max(1, params.settings.dailyEmailBudget)) * 100;

    const maxPercentUsed = Number(Math.max(neonPct, upstashPct, storagePct, emailPct).toFixed(1));

    let level: BudgetLevel = 'normal';
    const activeProtections: string[] = [];

    if (maxPercentUsed >= 90) {
      level = 'survival_90';
      activeProtections.push(
        'Pageviews and info/warning diagnostics suspended on /collect (errors and health checks remain active)',
        'Legacy Moven historical sync paused',
        'Admin cache extended to 120s'
      );
    } else if (maxPercentUsed >= 75) {
      level = 'economic_75';
      activeProtections.push(
        '50% sampling applied to pageviews on /collect',
        'Browser events with info severity discarded',
        'Admin cache enabled (120s)'
      );
    } else if (maxPercentUsed >= 50) {
      level = 'warning_50';
      activeProtections.push('Preventive alert displayed in the admin dashboard');
    }

    return {
      level,
      neonEstimatedCuhMonth,
      neonCuhLimit: FREE_TIER_LIMITS.NEON_CU_HOURS_MONTH,
      upstashCommandsMonth: params.counters.upstashCommands,
      upstashCommandsLimit: FREE_TIER_LIMITS.UPSTASH_COMMANDS_MONTH,
      neonStorageMb: params.storageEstimateMb,
      neonStorageLimitMb: FREE_TIER_LIMITS.NEON_STORAGE_MB,
      resendEmailsToday: params.resendEmailsToday,
      resendDailyBudget: params.settings.dailyEmailBudget,
      maxPercentUsed,
      bufferBackend: params.bufferBackend,
      activeProtections,
    };
  }
}

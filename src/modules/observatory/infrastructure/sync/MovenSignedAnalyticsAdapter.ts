import type {
  ILegacyAnalyticsSyncPort,
  LegacyDailyMetric,
} from '../../domain/ports/ILegacyAnalyticsSyncPort.ts';
import { HmacRequestVerifier } from '../security/HmacRequestVerifier.ts';

export class MovenSignedAnalyticsAdapter implements ILegacyAnalyticsSyncPort {
  private readonly movenBaseUrl: string;
  private readonly movenSecret: string | null;

  constructor(movenBaseUrl?: string, movenSecret?: string | null) {
    this.movenBaseUrl = (
      movenBaseUrl ||
      process.env.MOVEN_BASE_URL ||
      'https://moven-two.vercel.app'
    )
      .trim()
      .replace(/\/+$/, '');
    this.movenSecret =
      movenSecret !== undefined
        ? movenSecret
        : HmacRequestVerifier.getServiceSecret('moven');
  }

  public async fetchDailySummary(): Promise<LegacyDailyMetric[]> {
    if (!this.movenSecret) return [];

    const headers = HmacRequestVerifier.signOutgoingHeaders('moven', this.movenSecret, '');
    const res = await fetch(`${this.movenBaseUrl}/api/internal/analytics-rollup`, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(7000),
    });

    if (!res.ok) {
      throw new Error(`Moven analytics rollup HTTP ${res.status}`);
    }

    interface RawDay {
      date?: string;
      firstTimeUniqueVisits?: number;
      uniqueVisits?: number;
      interestedCount?: number;
      topSources?: Array<{ label?: string; count?: number }>;
    }
    const data = (await res.json()) as { days?: RawDay[] };
    if (!Array.isArray(data?.days)) return [];

    return data.days.map((d) => ({
      rollupDate: String(d.date),
      uniqueVisitors: Number(d.firstTimeUniqueVisits ?? d.uniqueVisits ?? 0),
      engagedInterestCount: Number(d.interestedCount || 0),
      topSources: Array.isArray(d.topSources)
        ? d.topSources.map((s) => ({ label: String(s.label), count: Number(s.count) }))
        : [],
    }));
  }
}

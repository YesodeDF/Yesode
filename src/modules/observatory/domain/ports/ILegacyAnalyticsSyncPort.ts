export interface LegacyDailyMetric {
  rollupDate: string;
  uniqueVisitors: number;
  engagedInterestCount: number;
  topSources: Array<{ label: string; count: number }>;
}

export interface ILegacyAnalyticsSyncPort {
  fetchDailySummary(): Promise<LegacyDailyMetric[]>;
}

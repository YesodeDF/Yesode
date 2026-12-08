export const GEO_ENGINE_SURFACES = [
  'chatgpt',
  'gemini',
  'perplexity',
  'claude',
  'google_ai_overviews',
  'google_ai_mode',
] as const;

export type GeoEngineSurface = (typeof GEO_ENGINE_SURFACES)[number];

export type GeoEngineFamily = 'chatgpt' | 'gemini' | 'perplexity' | 'claude' | 'google_ai';

export type GeoCollectionStatus =
  | 'pending'
  | 'collected'
  | 'no_answer'
  | 'error'
  | 'unavailable';

export const GEO_SURFACE_LABELS: Record<GeoEngineSurface, string> = {
  chatgpt: 'ChatGPT',
  gemini: 'Gemini',
  perplexity: 'Perplexity',
  claude: 'Claude',
  google_ai_overviews: 'Google AI Overviews',
  google_ai_mode: 'Google AI Mode',
};

export function surfaceToEngineFamily(surface: GeoEngineSurface): GeoEngineFamily {
  if (surface === 'google_ai_overviews' || surface === 'google_ai_mode') {
    return 'google_ai';
  }
  return surface;
}

export function normalizeSourceUrl(rawUrl: string): { url: string; domain: string } | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    parsed.hash = '';
    const domain = parsed.hostname.toLowerCase().replace(/^www\./, '');
    return { url: parsed.toString(), domain };
  } catch {
    return null;
  }
}

export interface GeoObservationInput {
  engineSurface: GeoEngineSurface;
  collectionStatus: GeoCollectionStatus;
  mentionedBrand: boolean;
  citedDomain: boolean;
  brandAccurate: boolean;
  competitors: string[];
  sourceDomains: string[];
}

export interface GeoSurfaceMetrics {
  surface: GeoEngineSurface;
  label: string;
  validCollected: number;
  mentioned: number;
  cited: number;
  mentionRatePct: number;
  citationRatePct: number;
}

export interface GeoCohortMetrics {
  expectedObservations: number;
  completedObservations: number;
  validCollected: number;
  pendingCount: number;
  errorCount: number;
  coveragePct: number;
  mentionedCount: number;
  citedCount: number;
  accurateCount: number;
  mentionRatePct: number;
  citationRatePct: number;
  brandAccuracyPct: number;
  shareOfVoicePct: number;
  competitorMentionsCount: number;
  sourceSharePct: number;
  totalSourcesCount: number;
  ownSourcesCount: number;
  bySurface: GeoSurfaceMetrics[];
}

export function computeGeoCohortMetrics(
  observations: GeoObservationInput[],
  expectedObservations: number,
  ownHost: string,
): GeoCohortMetrics {
  const cleanOwnHost = ownHost.toLowerCase().replace(/^www\./, '');
  const validObs = observations.filter(
    (o) => o.collectionStatus === 'collected' || o.collectionStatus === 'no_answer',
  );
  const completedObservations = observations.filter((o) => o.collectionStatus !== 'pending').length;
  const pendingCount = Math.max(0, expectedObservations - completedObservations);
  const errorCount = observations.filter(
    (o) => o.collectionStatus === 'error' || o.collectionStatus === 'unavailable',
  ).length;

  const validCollected = validObs.length;
  const mentionedCount = validObs.filter((o) => o.mentionedBrand).length;
  const citedCount = validObs.filter((o) => o.citedDomain).length;
  const accurateCount = validObs.filter((o) => o.mentionedBrand && o.brandAccurate).length;

  const competitorMentionsCount = validObs.reduce(
    (acc, o) => acc + o.competitors.filter((c) => c.trim().length > 0).length,
    0,
  );
  const sovDenom = mentionedCount + competitorMentionsCount;

  const allSources = validObs.flatMap((o) => o.sourceDomains);
  const totalSourcesCount = allSources.length;
  const ownSourcesCount = cleanOwnHost
    ? allSources.filter((d) => d === cleanOwnHost || d.endsWith(`.${cleanOwnHost}`)).length
    : 0;

  const bySurface: GeoSurfaceMetrics[] = GEO_ENGINE_SURFACES.map((surface) => {
    const rows = validObs.filter((o) => o.engineSurface === surface);
    const sValid = rows.length;
    const sMentioned = rows.filter((o) => o.mentionedBrand).length;
    const sCited = rows.filter((o) => o.citedDomain).length;
    return {
      surface,
      label: GEO_SURFACE_LABELS[surface],
      validCollected: sValid,
      mentioned: sMentioned,
      cited: sCited,
      mentionRatePct: sValid > 0 ? Math.round((sMentioned / sValid) * 100) : 0,
      citationRatePct: sValid > 0 ? Math.round((sCited / sValid) * 100) : 0,
    };
  });

  return {
    expectedObservations,
    completedObservations,
    validCollected,
    pendingCount,
    errorCount,
    coveragePct:
      expectedObservations > 0
        ? Math.min(100, Math.round((completedObservations / expectedObservations) * 100))
        : 0,
    mentionedCount,
    citedCount,
    accurateCount,
    mentionRatePct: validCollected > 0 ? Math.round((mentionedCount / validCollected) * 100) : 0,
    citationRatePct: validCollected > 0 ? Math.round((citedCount / validCollected) * 100) : 0,
    brandAccuracyPct: mentionedCount > 0 ? Math.round((accurateCount / mentionedCount) * 100) : 0,
    shareOfVoicePct: sovDenom > 0 ? Math.round((mentionedCount / sovDenom) * 100) : 0,
    competitorMentionsCount,
    sourceSharePct: totalSourcesCount > 0 ? Math.round((ownSourcesCount / totalSourcesCount) * 100) : 0,
    totalSourcesCount,
    ownSourcesCount,
    bySurface,
  };
}

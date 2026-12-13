import {
  evaluateSeoAuditRules,
  extractHtmlSignals,
  parseRobotsTxt,
  type ExtractedPageSignals,
  type RuleInputSnapshot,
} from '../../../../../packages/seo-core/src/index.ts';

export interface GeoReadinessCheck {
  id: 'identity_schema' | 'service_clarity' | 'entity_signals' | 'crawl_access' | 'llms_txt_info';
  passed: boolean;
  informational?: boolean;
}

export interface PublicSearchFinding {
  id: string;
  title: string;
  category: 'seo' | 'indexability' | 'geo' | 'content' | 'security';
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
  explanation: string;
  recommendation: string;
  affectedUrls: string[];
}

export interface PublicSearchReport {
  id: string;
  methodologyVersion: 'yesode-public-v1';
  requestedUrl: string;
  finalUrl: string;
  checkedAt: string;
  pagesAnalyzed: number;
  checksCompleted: number;
  hasRobotsTxt: boolean;
  hasLlmsTxt: boolean;
  scores: {
    overall: number | null;
    coveragePct: number;
    seoTechnical: number;
    indexability: number;
    geoReadiness: number;
    content: number;
  };
  geoReadiness: GeoReadinessCheck[];
  findings: PublicSearchFinding[];
}

export interface FetchedPublicPage {
  url: string;
  finalUrl: string;
  status: number;
  headers: Record<string, string>;
  html: string;
  redirectChain: Array<{ url: string; status: number; location?: string }>;
}

export function evaluateGeoReadiness(
  signalsList: ExtractedPageSignals[],
  hasRobotsTxt: boolean,
  hasLlmsTxt: boolean,
): GeoReadinessCheck[] {
  const allTypes = new Set(signalsList.flatMap((s) => s.jsonLdBlocks.flatMap((b) => b.types)));
  const hasIdentitySchema = allTypes.has('Organization') || allTypes.has('LocalBusiness') || allTypes.has('WebSite');
  const hasServiceClarity = signalsList.some(
    (s) => s.h1List.length > 0 && s.metaDescription.trim().length >= 50 && s.htmlWordCount >= 120,
  );
  const hasEntitySignals =
    allTypes.has('Service') || allTypes.has('Product') || allTypes.has('Person') || allTypes.has('FAQPage');

  return [
    { id: 'identity_schema', passed: hasIdentitySchema },
    { id: 'service_clarity', passed: hasServiceClarity },
    { id: 'entity_signals', passed: hasEntitySignals },
    { id: 'crawl_access', passed: hasRobotsTxt },
    { id: 'llms_txt_info', passed: hasLlmsTxt, informational: true },
  ];
}

export function buildPublicSearchReport(input: {
  id: string;
  requestedUrl: string;
  pages: FetchedPublicPage[];
  robotsRaw: string | null;
  hasLlmsTxt: boolean;
}): PublicSearchReport {
  const parsedRobots = parseRobotsTxt(input.robotsRaw || '');
  const baseOrigin = new URL(input.pages[0]?.finalUrl || input.requestedUrl).origin;

  const signalsByUrl: Array<{ page: FetchedPublicPage; signals: ExtractedPageSignals }> = input.pages.map((page) => ({
    page,
    signals: extractHtmlSignals(page.html, page.finalUrl),
  }));

  const snapshots: RuleInputSnapshot[] = signalsByUrl.map(({ page, signals }, idx) => ({
    pageId: idx + 1,
    normalizedUrl: page.url,
    httpStatus: page.status,
    finalUrl: page.finalUrl,
    redirectChain: page.redirectChain,
    xRobotsTag: page.headers['x-robots-tag'] || null,
    metaRobots: signals.metaRobots || null,
    canonicalUrl: signals.canonicalUrl || null,
    title: signals.title || null,
    metaDescription: signals.metaDescription || null,
    h1List: signals.h1List,
    hreflangs: signals.hreflangs,
    jsonLdBlocks: signals.jsonLdBlocks,
    htmlWordCount: signals.htmlWordCount,
    domWordCount: null,
    htmlDomDiffScore: null,
    mainContentHash: signals.mainContentHash || null,
    internalLinksCount: signals.internalLinks.length,
    externalLinksCount: signals.externalLinks.length,
    expectedIndexation: 'indexable',
    isOrphan: false,
  }));

  const occurrences = evaluateSeoAuditRules({
    propertyId: 1,
    baseUrl: baseOrigin,
    defaultAccessPolicy: 'public',
    defaultExpectedIndexation: 'indexable',
    routePolicies: [],
    snapshots,
    pageLinks: [],
    sitemapEntries: [],
    robotsSnapshot: input.robotsRaw !== null
      ? { robotsUrl: `${baseOrigin}/robots.txt`, httpStatus: 200, parsedRules: parsedRobots }
      : null,
  });

  const grouped = new Map<string, PublicSearchFinding>();
  for (const occ of occurrences) {
    const existing = grouped.get(occ.issueCode);
    const pageUrl = snapshots.find((s) => s.pageId === occ.pageId)?.finalUrl || baseOrigin;
    if (existing) {
      if (!existing.affectedUrls.includes(pageUrl)) existing.affectedUrls.push(pageUrl);
    } else {
      grouped.set(occ.issueCode, {
        id: occ.issueCode,
        title: occ.issueCode.replace(/_/g, ' '),
        category: occ.issueCode.includes('ROBOTS') || occ.issueCode.includes('CANONICAL') || occ.issueCode.includes('NOINDEX')
          ? 'indexability'
          : 'seo',
        severity: occ.severity,
        explanation: occ.foundValue ? `Observed: ${occ.foundValue}` : 'Detected during deterministic HTML/HTTP inspection.',
        recommendation: occ.expectedValue ? `Recommended: ${occ.expectedValue}` : 'Review page metadata and indexation directives.',
        affectedUrls: [pageUrl],
      });
    }
  }

  const geoChecks = evaluateGeoReadiness(
    signalsByUrl.map((x) => x.signals),
    input.robotsRaw !== null,
    input.hasLlmsTxt,
  );

  for (const check of geoChecks) {
    if (!check.passed && !check.informational) {
      grouped.set(`GEO_${check.id}`, {
        id: `GEO_${check.id}`,
        title:
          check.id === 'identity_schema'
            ? 'Missing Organization / WebSite JSON-LD schema'
            : check.id === 'service_clarity'
              ? 'Insufficient H1, meta description, or semantic copy'
              : check.id === 'entity_signals'
                ? 'Missing Service / Product / FAQ structured entities'
                : 'robots.txt not found at origin',
        category: 'geo',
        severity: 'medium',
        explanation: 'AI search systems and crawlers rely on clear structured entities and semantic HTML.',
        recommendation: 'Publish valid JSON-LD (Organization, Service) and clear descriptive headings.',
        affectedUrls: [baseOrigin],
      });
    }
  }

  const findings = Array.from(grouped.values());
  const seoPenalty = findings.filter((f) => f.category === 'seo').length * 12;
  const idxPenalty = findings.filter((f) => f.category === 'indexability').length * 18;
  const geoPassed = geoChecks.filter((c) => !c.informational && c.passed).length;
  const geoTotal = geoChecks.filter((c) => !c.informational).length || 1;
  const geoReadiness = Math.round((geoPassed / geoTotal) * 100);
  const seoTechnical = Math.max(0, 100 - seoPenalty);
  const indexability = Math.max(0, 100 - idxPenalty);
  const avgWords =
    signalsByUrl.reduce((sum, x) => sum + x.signals.htmlWordCount, 0) / Math.max(1, signalsByUrl.length);
  const content = avgWords >= 250 ? 90 : avgWords >= 100 ? 70 : 45;

  // Explainable weighted score across evaluated categories (excludes unmeasured perf/a11y from denominator)
  const weightedNumerator = seoTechnical * 0.25 + indexability * 0.2 + geoReadiness * 0.2 + content * 0.1;
  const evaluatedWeight = 0.75;
  const overall = Math.round(weightedNumerator / evaluatedWeight);

  return {
    id: input.id,
    methodologyVersion: 'yesode-public-v1',
    requestedUrl: input.requestedUrl,
    finalUrl: input.pages[0]?.finalUrl || input.requestedUrl,
    checkedAt: new Date().toISOString(),
    pagesAnalyzed: input.pages.length,
    checksCompleted: 14,
    hasRobotsTxt: input.robotsRaw !== null,
    hasLlmsTxt: input.hasLlmsTxt,
    scores: {
      overall,
      coveragePct: 75,
      seoTechnical,
      indexability,
      geoReadiness,
      content,
    },
    geoReadiness: geoChecks,
    findings,
  };
}

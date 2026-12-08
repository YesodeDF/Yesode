import crypto from 'node:crypto';
import {
  getIssueDefinition,
  type SeoIssueClassification,
  type SeoIssueSeverity,
} from '../catalog/SeoIssueCatalog.ts';
import {
  resolveRoutePolicy,
  type AccessPolicy,
  type ExpectedIndexation,
  type RoutePolicyRule,
} from '../policy/RoutePolicyResolver.ts';
import type { HreflangEntry, JsonLdBlock } from '../extract/HtmlExtractor.ts';
import { isUrlAllowedByRobots, type ParsedRobotsTxt } from '../extract/RobotsTxtParser.ts';

export interface RulePageLinkInput {
  sourceUrl: string;
  targetUrl: string;
  linkType: 'internal' | 'external';
  targetHttpStatus: number | null;
}

export interface RuleSitemapEntryInput {
  sitemapUrl: string;
  locUrl: string;
  httpStatus: number | null;
}

export interface RuleRobotsSnapshotInput {
  robotsUrl: string;
  httpStatus: number;
  parsedRules: ParsedRobotsTxt;
}

export interface RuleInputSnapshot {
  pageId: number;
  normalizedUrl: string;
  httpStatus: number;
  finalUrl: string;
  redirectChain: Array<{ url: string; status: number; location?: string }>;
  redirectLoop?: boolean;
  xRobotsTag: string | null;
  metaRobots: string | null;
  canonicalUrl: string | null;
  title: string | null;
  metaDescription: string | null;
  h1List: string[];
  hreflangs: HreflangEntry[];
  jsonLdBlocks: JsonLdBlock[];
  htmlWordCount: number;
  domWordCount: number | null;
  htmlDomDiffScore: number | null;
  mainContentHash: string | null;
  isOrphan: boolean;
}

export interface DetectedIssueOccurrence {
  pageId: number | null;
  normalizedUrl: string;
  issueCode: string;
  classification: SeoIssueClassification;
  severity: SeoIssueSeverity;
  foundValue: string;
  expectedValue: string;
  evidence: Record<string, unknown>;
  fingerprint: string;
}

export interface GroupedRecommendation {
  issueCode: string;
  title: string;
  classification: SeoIssueClassification;
  severity: SeoIssueSeverity;
  architecturalRootCause: string;
  proposedFix: string;
  priorityScore: number;
  impact: 'high' | 'medium' | 'low';
  effort: 'S' | 'M' | 'L';
  affectedUrls: string[];
  fingerprints: string[];
}

export function buildOccurrenceFingerprint(
  propertyId: number,
  normalizedUrl: string,
  issueCode: string,
): string {
  return crypto
    .createHash('sha256')
    .update(`${propertyId}:${normalizedUrl}:${issueCode}`)
    .digest('hex');
}

function hasNoindexDirective(metaRobots: string | null, xRobotsTag: string | null): boolean {
  const combined = `${metaRobots || ''} ${xRobotsTag || ''}`.toLowerCase();
  return combined.includes('noindex');
}

function createOccurrence(
  propertyId: number,
  pageId: number | null,
  normalizedUrl: string,
  issueCode: string,
  foundValue: string,
  expectedValue: string,
  evidence: Record<string, unknown> = {},
): DetectedIssueOccurrence {
  const def = getIssueDefinition(issueCode);
  return {
    pageId,
    normalizedUrl,
    issueCode,
    classification: def?.classification ?? 'warning',
    severity: def?.defaultSeverity ?? 'medium',
    foundValue,
    expectedValue,
    evidence,
    fingerprint: buildOccurrenceFingerprint(propertyId, normalizedUrl, issueCode),
  };
}

export function evaluateSeoAuditRules(input: {
  propertyId: number;
  baseUrl: string;
  defaultAccessPolicy: AccessPolicy;
  defaultExpectedIndexation: ExpectedIndexation;
  routePolicies: RoutePolicyRule[];
  snapshots: RuleInputSnapshot[];
  pageLinks?: RulePageLinkInput[];
  sitemapEntries?: RuleSitemapEntryInput[];
  robotsSnapshot?: RuleRobotsSnapshotInput | null;
  fullCoverage?: boolean;
  soft404Detected?: boolean;
}): DetectedIssueOccurrence[] {
  const out: DetectedIssueOccurrence[] = [];
  const { propertyId, snapshots } = input;

  if (input.soft404Detected) {
    out.push(
      createOccurrence(
        propertyId,
        null,
        input.baseUrl,
        'SOFT_404_ON_INVALID_PATH',
        'HTTP 200 on nonexistent probe path',
        'HTTP 404 or 410 on invalid paths',
        { probe: 'Soft404Probe' },
      ),
    );
  }

  const titleBuckets = new Map<string, RuleInputSnapshot[]>();
  const contentBuckets = new Map<string, RuleInputSnapshot[]>();
  const byUrl = new Map<string, RuleInputSnapshot>();
  for (const s of snapshots) {
    byUrl.set(s.normalizedUrl, s);
  }

  for (const snap of snapshots) {
    const u = new URL(snap.normalizedUrl);
    const policy = resolveRoutePolicy(
      u.pathname,
      {
        accessPolicy: input.defaultAccessPolicy,
        expectedIndexation: input.defaultExpectedIndexation,
      },
      input.routePolicies,
    );

    if (snap.redirectLoop) {
      out.push(
        createOccurrence(
          propertyId,
          snap.pageId,
          snap.normalizedUrl,
          'REDIRECT_LOOP',
          `Loop across ${snap.redirectChain.length} hops`,
          'Direct HTTP 200 or single-hop 301',
          { redirectChain: snap.redirectChain },
        ),
      );
      continue;
    }

    if (snap.redirectChain.length > 1) {
      out.push(
        createOccurrence(
          propertyId,
          snap.pageId,
          snap.normalizedUrl,
          'REDIRECT_CHAIN_GT_1',
          `${snap.redirectChain.length} redirect hops`,
          'At most 1 redirect hop',
          { redirectChain: snap.redirectChain },
        ),
      );
    }

    if (u.pathname === '/' && snap.httpStatus === 200 && snap.htmlWordCount === 0 && snap.redirectChain.length === 0) {
      out.push(
        createOccurrence(
          propertyId,
          snap.pageId,
          snap.normalizedUrl,
          'ROOT_EMPTY_WITHOUT_REDIRECT',
          'Empty root HTML without redirect',
          'Permanent 301 redirect to /pt or full canonical root content',
        ),
      );
    }

    if (snap.httpStatus >= 500) {
      out.push(
        createOccurrence(
          propertyId,
          snap.pageId,
          snap.normalizedUrl,
          'HTTP_5XX',
          `HTTP ${snap.httpStatus}`,
          'HTTP 200',
        ),
      );
      continue;
    }

    if (snap.httpStatus >= 400 && snap.httpStatus < 500) {
      out.push(
        createOccurrence(
          propertyId,
          snap.pageId,
          snap.normalizedUrl,
          'HTTP_4XX',
          `HTTP ${snap.httpStatus}`,
          'HTTP 200 (or remove broken internal/sitemap links)',
        ),
      );
      continue;
    }

    const hasNoindex = hasNoindexDirective(snap.metaRobots, snap.xRobotsTag);
    if (policy.accessPolicy === 'public' && policy.expectedIndexation === 'indexable' && hasNoindex) {
      out.push(
        createOccurrence(
          propertyId,
          snap.pageId,
          snap.normalizedUrl,
          'UNEXPECTED_NOINDEX',
          `metaRobots=${snap.metaRobots || 'none'}, xRobots=${snap.xRobotsTag || 'none'}`,
          'index, follow',
        ),
      );
    }
    if (
      (policy.accessPolicy === 'restricted' || policy.expectedIndexation === 'noindex') &&
      !hasNoindex &&
      snap.httpStatus === 200
    ) {
      out.push(
        createOccurrence(
          propertyId,
          snap.pageId,
          snap.normalizedUrl,
          'MISSING_NOINDEX_ON_PRIVATE',
          'Missing noindex directive',
          'X-Robots-Tag: noindex, nofollow',
        ),
      );
    }

    const isPublicIndexable = policy.accessPolicy === 'public' && policy.expectedIndexation === 'indexable';
    if (!isPublicIndexable) continue;

    if (snap.htmlWordCount === 0 && snap.httpStatus === 200) {
      out.push(
        createOccurrence(
          propertyId,
          snap.pageId,
          snap.normalizedUrl,
          'EMPTY_INITIAL_HTML',
          '0 visible words in initial HTML',
          'Pre-rendered/SSR content in initial HTML',
        ),
      );
    } else if (snap.htmlWordCount > 0 && snap.htmlWordCount < 250) {
      out.push(
        createOccurrence(
          propertyId,
          snap.pageId,
          snap.normalizedUrl,
          'THIN_CONTENT_SIGNAL',
          `${snap.htmlWordCount} words in <main>`,
          'Verify whether page provides sufficient depth for user intent',
        ),
      );
    }

    if (
      snap.domWordCount !== null &&
      ((snap.htmlWordCount === 0 && snap.domWordCount > 20) || (snap.htmlDomDiffScore ?? 0) >= 0.35)
    ) {
      out.push(
        createOccurrence(
          propertyId,
          snap.pageId,
          snap.normalizedUrl,
          'JS_DEPENDENT_CRITICAL_CONTENT',
          `htmlWords=${snap.htmlWordCount}, domWords=${snap.domWordCount}, diff=${snap.htmlDomDiffScore}`,
          'Parity between initial HTML and rendered DOM',
        ),
      );
    }

    const title = (snap.title || '').trim();
    if (!title) {
      out.push(
        createOccurrence(
          propertyId,
          snap.pageId,
          snap.normalizedUrl,
          'MISSING_TITLE',
          '(empty)',
          'Unique descriptive <title>',
        ),
      );
    } else {
      const list = titleBuckets.get(title) || [];
      list.push(snap);
      titleBuckets.set(title, list);

      if (title.length > 60) {
        out.push(
          createOccurrence(
            propertyId,
            snap.pageId,
            snap.normalizedUrl,
            'TITLE_TOO_LONG',
            `${title.length} chars`,
            'Heurística: <= 60 chars',
            { title },
          ),
        );
      }
    }

    const desc = (snap.metaDescription || '').trim();
    if (!desc) {
      out.push(
        createOccurrence(
          propertyId,
          snap.pageId,
          snap.normalizedUrl,
          'MISSING_DESCRIPTION',
          '(empty)',
          'Concise <meta name="description">',
        ),
      );
    } else if (desc.length > 155) {
      out.push(
        createOccurrence(
          propertyId,
          snap.pageId,
          snap.normalizedUrl,
          'DESCRIPTION_TOO_LONG',
          `${desc.length} chars`,
          'Heurística: <= 155 chars',
        ),
      );
    }

    if (snap.h1List.length === 0) {
      out.push(
        createOccurrence(
          propertyId,
          snap.pageId,
          snap.normalizedUrl,
          'MISSING_H1',
          '0 <h1> tags',
          '1 <h1> tag in <main>',
        ),
      );
    } else if (snap.h1List.length > 1) {
      out.push(
        createOccurrence(
          propertyId,
          snap.pageId,
          snap.normalizedUrl,
          'MULTIPLE_H1',
          `${snap.h1List.length} <h1> tags`,
          '1 primary <h1> tag',
        ),
      );
    }

    if (snap.canonicalUrl) {
      const canonNormalized = snap.canonicalUrl.replace(/\/+$/, '');
      const urlNormalized = snap.finalUrl.replace(/\/+$/, '');
      if (canonNormalized !== urlNormalized) {
        out.push(
          createOccurrence(
            propertyId,
            snap.pageId,
            snap.normalizedUrl,
            'CANONICAL_MISMATCH',
            snap.canonicalUrl,
            snap.finalUrl,
          ),
        );
      }
    }

    for (const ld of snap.jsonLdBlocks) {
      if (!ld.valid) {
        out.push(
          createOccurrence(
            propertyId,
            snap.pageId,
            snap.normalizedUrl,
            'INVALID_JSONLD_SYNTAX',
            ld.error || 'Invalid JSON-LD',
            'Valid JSON-LD syntax',
          ),
        );
      }
    }

    if (snap.hreflangs.length > 0) {
      for (const alt of snap.hreflangs) {
        if (alt.lang.toLowerCase() === 'x-default') continue;
        const targetSnap = byUrl.get(alt.href.replace(/\/+$/, '')) || byUrl.get(alt.href);
        if (targetSnap && targetSnap.hreflangs.length > 0) {
          const hasReturn = targetSnap.hreflangs.some(
            (r) => r.href.replace(/\/+$/, '') === snap.finalUrl.replace(/\/+$/, ''),
          );
          if (!hasReturn) {
            out.push(
              createOccurrence(
                propertyId,
                snap.pageId,
                snap.normalizedUrl,
                'HREFLANG_MISSING_RETURN',
                `Missing return link from ${alt.href}`,
                `Mutual hreflang pointing back to ${snap.finalUrl}`,
              ),
            );
          }
        }
      }
    }

    if (snap.isOrphan) {
      out.push(
        createOccurrence(
          propertyId,
          snap.pageId,
          snap.normalizedUrl,
          'ORPHAN_PAGE',
          '0 internal inlinks',
          '>= 1 internal link from site navigation or related pages',
        ),
      );
    }

    if (snap.mainContentHash && snap.htmlWordCount > 0) {
      const list = contentBuckets.get(snap.mainContentHash) || [];
      list.push(snap);
      contentBuckets.set(snap.mainContentHash, list);
    }
  }

  for (const [title, group] of titleBuckets.entries()) {
    if (group.length > 1) {
      for (const snap of group) {
        out.push(
          createOccurrence(
            propertyId,
            snap.pageId,
            snap.normalizedUrl,
            'DUPLICATE_TITLE',
            title,
            'Unique <title> per indexable URL',
            { sharedWithCount: group.length },
          ),
        );
      }
    }
  }

  for (const [, group] of contentBuckets.entries()) {
    if (group.length > 1) {
      for (const snap of group) {
        out.push(
          createOccurrence(
            propertyId,
            snap.pageId,
            snap.normalizedUrl,
            'DUPLICATE_MAIN_CONTENT',
            `Matches ${group.length - 1} other URL(s)`,
            'Distinct primary <main> content or canonical consolidation',
            { sharedWith: group.map((g) => g.normalizedUrl) },
          ),
        );
      }
    }
  }

  // Link graph evidence: BROKEN_INTERNAL_LINK
  for (const link of input.pageLinks || []) {
    if (link.linkType !== 'internal') continue;
    const targetSnap = byUrl.get(link.targetUrl);
    const targetStatus = link.targetHttpStatus ?? targetSnap?.httpStatus ?? null;
    if (targetStatus !== null && targetStatus >= 400) {
      out.push(
        createOccurrence(
          propertyId,
          targetSnap?.pageId ?? null,
          link.sourceUrl,
          'BROKEN_INTERNAL_LINK',
          `Link to ${link.targetUrl} returned HTTP ${targetStatus}`,
          'HTTP 200 on internal link target',
          { sourceUrl: link.sourceUrl, targetUrl: link.targetUrl, targetStatus },
        ),
      );
    }
  }

  // Sitemap evidence: SITEMAP_NON_200_URL & INDEXABLE_URL_MISSING_FROM_SITEMAP
  const sitemapLocSet = new Set<string>();
  for (const entry of input.sitemapEntries || []) {
    const normLoc = entry.locUrl.replace(/\/+$/, '');
    sitemapLocSet.add(normLoc);
    const snap = byUrl.get(entry.locUrl) || byUrl.get(normLoc);
    const status = entry.httpStatus ?? snap?.httpStatus ?? null;
    if (status !== null && status !== 200) {
      out.push(
        createOccurrence(
          propertyId,
          snap?.pageId ?? null,
          entry.locUrl,
          'SITEMAP_NON_200_URL',
          `HTTP ${status} in ${entry.sitemapUrl}`,
          'HTTP 200 for all sitemap URLs',
          { sitemapUrl: entry.sitemapUrl, locUrl: entry.locUrl, status },
        ),
      );
    }
    if (input.robotsSnapshot && input.robotsSnapshot.httpStatus === 200) {
      try {
        const u = new URL(entry.locUrl);
        if (!isUrlAllowedByRobots(`${u.pathname}${u.search}`, input.robotsSnapshot.parsedRules)) {
          out.push(
            createOccurrence(
              propertyId,
              snap?.pageId ?? null,
              entry.locUrl,
              'ROBOTS_DISALLOW_CONFLICT',
              `Blocked by ${input.robotsSnapshot.robotsUrl} while listed in sitemap`,
              'Allow crawl in robots.txt or remove from sitemap.xml',
              { sitemapUrl: entry.sitemapUrl, robotsUrl: input.robotsSnapshot.robotsUrl },
            ),
          );
        }
      } catch {
        // Ignore malformed sitemap loc
      }
    }
  }

  if (input.fullCoverage && sitemapLocSet.size > 0) {
    for (const snap of snapshots) {
      if (snap.httpStatus !== 200) continue;
      const u = new URL(snap.normalizedUrl);
      const policy = resolveRoutePolicy(
        u.pathname,
        {
          accessPolicy: input.defaultAccessPolicy,
          expectedIndexation: input.defaultExpectedIndexation,
        },
        input.routePolicies,
      );
      if (policy.accessPolicy !== 'public' || policy.expectedIndexation !== 'indexable') continue;
      if (hasNoindexDirective(snap.metaRobots, snap.xRobotsTag)) continue;
      const norm = snap.normalizedUrl.replace(/\/+$/, '');
      if (!sitemapLocSet.has(norm)) {
        out.push(
          createOccurrence(
            propertyId,
            snap.pageId,
            snap.normalizedUrl,
            'INDEXABLE_URL_MISSING_FROM_SITEMAP',
            'Public indexable 200 URL absent from sitemap.xml',
            'Include canonical indexable URL in sitemap.xml',
          ),
        );
      }
    }
  }

  return out;
}

const SEVERITY_WEIGHT: Record<SeoIssueSeverity, number> = {
  critical: 100,
  high: 60,
  medium: 30,
  low: 10,
};

export function groupOccurrencesIntoRecommendations(
  occurrences: DetectedIssueOccurrence[],
): GroupedRecommendation[] {
  const byCode = new Map<string, DetectedIssueOccurrence[]>();
  for (const occ of occurrences) {
    const list = byCode.get(occ.issueCode) || [];
    list.push(occ);
    byCode.set(occ.issueCode, list);
  }

  const recs: GroupedRecommendation[] = [];
  for (const [issueCode, group] of byCode.entries()) {
    const def = getIssueDefinition(issueCode);
    const first = group[0];
    const affectedUrls = [...new Set(group.map((g) => g.normalizedUrl))];
    const fingerprints = [...new Set(group.map((g) => g.fingerprint))];
    const weight = SEVERITY_WEIGHT[first.severity] ?? 20;
    const priorityScore = Number((weight * Math.log2(affectedUrls.length + 1)).toFixed(2));
    const impact: 'high' | 'medium' | 'low' =
      first.severity === 'critical' || first.severity === 'high'
        ? 'high'
        : first.severity === 'medium'
          ? 'medium'
          : 'low';
    const effort: 'S' | 'M' | 'L' =
      affectedUrls.length <= 3 ? 'S' : affectedUrls.length <= 20 ? 'M' : 'L';

    recs.push({
      issueCode,
      title: def?.title || issueCode,
      classification: first.classification,
      severity: first.severity,
      architecturalRootCause:
        affectedUrls.length > 1
          ? `Padrão recorrente em ${affectedUrls.length} URL(s): ${def?.whyItMatters || issueCode}`
          : def?.whyItMatters || issueCode,
      proposedFix: def?.remediationGuide || 'Revisar configuração técnica da rota.',
      priorityScore,
      impact,
      effort,
      affectedUrls,
      fingerprints,
    });
  }

  return recs.sort((a, b) => b.priorityScore - a.priorityScore);
}

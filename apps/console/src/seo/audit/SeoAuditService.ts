import {
  evaluateSeoAuditRules,
  groupOccurrencesIntoRecommendations,
  type AccessPolicy,
  type ExpectedIndexation,
  type ParsedRobotsTxt,
  type RuleInputSnapshot,
  type RulePageLinkInput,
  type RuleRobotsSnapshotInput,
  type RuleSitemapEntryInput,
} from '@yesode/seo-core';
import type { InternalSqlRunner } from '../../internal-os/InternalOsDb.ts';

export type SeoTaskStatus =
  | 'detected'
  | 'triaged'
  | 'planned'
  | 'in_progress'
  | 'fixed'
  | 'verified'
  | 'reopened';

const ALLOWED_MANUAL_TRANSITIONS: Record<SeoTaskStatus, ReadonlyArray<SeoTaskStatus>> = {
  detected: ['triaged', 'planned'],
  triaged: ['planned', 'in_progress'],
  planned: ['in_progress', 'triaged'],
  in_progress: ['fixed', 'planned'],
  fixed: ['in_progress'],
  verified: ['reopened'],
  reopened: ['in_progress', 'planned'],
};

export function isManualTaskTransitionAllowed(from: SeoTaskStatus, to: SeoTaskStatus): boolean {
  if (from === to) return true;
  if (to === 'verified') return false; // verified is strictly machine-set after full-coverage crawl
  return (ALLOWED_MANUAL_TRANSITIONS[from] || []).includes(to);
}

export function escapeHtml(input: unknown): string {
  const cleaned = String(input ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  return cleaned
    .slice(0, 2000)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface AuditDiffSummary {
  currentRunId: number;
  baseRunId: number | null;
  newCount: number;
  persistingCount: number;
  resolvedCount: number;
  newFingerprints: string[];
  resolvedFingerprints: string[];
}

export class SeoAuditService {
  private readonly sql: InternalSqlRunner;

  constructor(sql: InternalSqlRunner) {
    this.sql = sql;
  }

  public async evaluateAndPersistRun(
    runId: number,
    soft404Detected = false,
  ): Promise<{
    occurrencesCount: number;
    recommendationsCount: number;
    verifiedTasksCount: number;
    recurrenceCount: number;
  }> {
    const runRows = await this.sql.query(
      `SELECT r.id, r.property_id, r.status, r.diff_base_run_id,
              p.base_url, p.default_access_policy, p.default_expected_indexation
       FROM seo_intelligence.seo_crawl_runs r
       JOIN seo_intelligence.seo_properties p ON p.id = r.property_id
       WHERE r.id = $1 LIMIT 1`,
      [runId],
    );
    if (!runRows[0]) throw new Error(`Crawl run ${runId} not found.`);

    const run = runRows[0];
    const propertyId = Number(run.property_id);
    const runStatus = String(run.status);
    const baseRunId = run.diff_base_run_id ? Number(run.diff_base_run_id) : null;

    const policyRows = await this.sql.query(
      `SELECT path_pattern, priority, access_policy, expected_indexation
       FROM seo_intelligence.seo_property_route_policies
       WHERE property_id = $1
       ORDER BY priority DESC`,
      [propertyId],
    );
    const routePolicies = policyRows.map((r) => ({
      pathPattern: String(r.path_pattern),
      priority: Number(r.priority),
      accessPolicy: String(r.access_policy) as AccessPolicy,
      expectedIndexation: String(r.expected_indexation) as ExpectedIndexation,
    }));

    const snapRows = await this.sql.query(
      `SELECT s.page_id, p.normalized_url, s.http_status, s.final_url, s.redirect_chain_json,
              s.x_robots_tag, s.meta_robots, s.canonical_url, s.title, s.meta_description,
              s.h1_list_json, s.hreflang_json, s.jsonld_json, s.html_word_count,
              s.dom_word_count, s.html_dom_diff_score, s.main_content_hash, p.is_orphan
       FROM seo_intelligence.seo_page_snapshots s
       JOIN seo_intelligence.seo_pages p ON p.id = s.page_id
       WHERE s.crawl_run_id = $1`,
      [runId],
    );

    const snapshots: RuleInputSnapshot[] = snapRows.map((s) => ({
      pageId: Number(s.page_id),
      normalizedUrl: String(s.normalized_url),
      httpStatus: Number(s.http_status),
      finalUrl: String(s.final_url),
      redirectChain: (s.redirect_chain_json as RuleInputSnapshot['redirectChain']) || [],
      xRobotsTag: s.x_robots_tag ? String(s.x_robots_tag) : null,
      metaRobots: s.meta_robots ? String(s.meta_robots) : null,
      canonicalUrl: s.canonical_url ? String(s.canonical_url) : null,
      title: s.title ? String(s.title) : null,
      metaDescription: s.meta_description ? String(s.meta_description) : null,
      h1List: (s.h1_list_json as string[]) || [],
      hreflangs: (s.hreflang_json as RuleInputSnapshot['hreflangs']) || [],
      jsonLdBlocks: (s.jsonld_json as RuleInputSnapshot['jsonLdBlocks']) || [],
      htmlWordCount: Number(s.html_word_count) || 0,
      domWordCount: s.dom_word_count === null ? null : Number(s.dom_word_count),
      htmlDomDiffScore: s.html_dom_diff_score === null ? null : Number(s.html_dom_diff_score),
      mainContentHash: s.main_content_hash ? String(s.main_content_hash) : null,
      isOrphan: Boolean(s.is_orphan),
    }));

    const linkRows = await this.sql.query(
      `SELECT p.normalized_url AS source_url, l.target_url, l.link_type, l.target_http_status
       FROM seo_intelligence.seo_page_links l
       JOIN seo_intelligence.seo_pages p ON p.id = l.source_page_id
       WHERE l.crawl_run_id = $1`,
      [runId],
    );
    const pageLinks: RulePageLinkInput[] = linkRows.map((r) => ({
      sourceUrl: String(r.source_url),
      targetUrl: String(r.target_url),
      linkType: String(r.link_type) as 'internal' | 'external',
      targetHttpStatus: r.target_http_status === null ? null : Number(r.target_http_status),
    }));

    const sitemapRows = await this.sql.query(
      `SELECT sitemap_url, loc_url, http_status FROM seo_intelligence.seo_sitemap_entries WHERE crawl_run_id = $1`,
      [runId],
    );
    const sitemapEntries: RuleSitemapEntryInput[] = sitemapRows.map((r) => ({
      sitemapUrl: String(r.sitemap_url),
      locUrl: String(r.loc_url),
      httpStatus: r.http_status === null ? null : Number(r.http_status),
    }));

    const robotsRows = await this.sql.query(
      `SELECT robots_url, http_status, parsed_rules_json FROM seo_intelligence.seo_robots_snapshots WHERE crawl_run_id = $1 LIMIT 1`,
      [runId],
    );
    const robotsSnapshot: RuleRobotsSnapshotInput | null = robotsRows[0]
      ? {
          robotsUrl: String(robotsRows[0].robots_url),
          httpStatus: Number(robotsRows[0].http_status),
          parsedRules: (robotsRows[0].parsed_rules_json as ParsedRobotsTxt) || { groups: [], sitemaps: [] },
        }
      : null;

    const frontierCounts = await this.sql.query(
      `SELECT COUNT(*) FILTER (WHERE status IN ('pending', 'processing', 'failed'))::int AS incomplete
       FROM seo_intelligence.seo_crawl_frontier WHERE crawl_run_id = $1`,
      [runId],
    );
    const fullCoverage =
      runStatus === 'completed' && Number(frontierCounts[0]?.incomplete || 0) === 0;

    const occurrences = evaluateSeoAuditRules({
      propertyId,
      baseUrl: String(run.base_url),
      defaultAccessPolicy: String(run.default_access_policy) as AccessPolicy,
      defaultExpectedIndexation: String(run.default_expected_indexation) as ExpectedIndexation,
      routePolicies,
      snapshots,
      pageLinks,
      sitemapEntries,
      robotsSnapshot,
      fullCoverage,
      soft404Detected,
    });

    await this.sql.query(
      `DELETE FROM seo_intelligence.seo_issue_occurrences WHERE crawl_run_id = $1`,
      [runId],
    );
    await this.sql.query(
      `DELETE FROM seo_intelligence.seo_recommendations WHERE crawl_run_id = $1`,
      [runId],
    );

    const prevFirstDetected = new Map<string, number>();
    if (baseRunId) {
      const prevRows = await this.sql.query(
        `SELECT fingerprint, COALESCE(first_detected_run_id, crawl_run_id) AS first_run
         FROM seo_intelligence.seo_issue_occurrences
         WHERE crawl_run_id = $1`,
        [baseRunId],
      );
      for (const r of prevRows) {
        prevFirstDetected.set(String(r.fingerprint), Number(r.first_run));
      }
    }

    for (const occ of occurrences) {
      const firstRunId = prevFirstDetected.get(occ.fingerprint) ?? runId;
      await this.sql.query(
        `INSERT INTO seo_intelligence.seo_issue_occurrences
           (crawl_run_id, property_id, page_id, issue_code, classification, severity,
            found_value, expected_value, evidence_json, fingerprint, first_detected_run_id, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, 'open')`,
        [
          runId,
          propertyId,
          occ.pageId,
          occ.issueCode,
          occ.classification,
          occ.severity,
          occ.foundValue,
          occ.expectedValue,
          JSON.stringify(occ.evidence),
          occ.fingerprint,
          firstRunId,
        ],
      );
    }

    const recommendations = groupOccurrencesIntoRecommendations(occurrences);
    for (const rec of recommendations) {
      await this.sql.query(
        `INSERT INTO seo_intelligence.seo_recommendations
           (property_id, crawl_run_id, issue_code, title, architectural_root_cause, proposed_fix,
            priority_score, impact, effort, affected_urls_count, source)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'yesode_rule_engine')`,
        [
          propertyId,
          runId,
          rec.issueCode,
          rec.title,
          rec.architecturalRootCause,
          rec.proposedFix,
          rec.priorityScore,
          rec.impact,
          rec.effort,
          rec.affectedUrls.length,
        ],
      );
    }

    // Never run Verified promotion on paused or failed runs
    let verifiedTasksCount = 0;
    let recurrenceCount = 0;
    if (runStatus === 'completed' || runStatus === 'completed_with_errors') {
      const res = await this.verifyFixedTasksWithFullCoverage(
        propertyId,
        runId,
        new Set(occurrences.map((o) => o.fingerprint)),
      );
      verifiedTasksCount = res.verifiedTasksCount;
      recurrenceCount = res.recurrenceCount;
    }

    return {
      occurrencesCount: occurrences.length,
      recommendationsCount: recommendations.length,
      verifiedTasksCount,
      recurrenceCount,
    };
  }

  private async verifyFixedTasksWithFullCoverage(
    propertyId: number,
    runId: number,
    currentFingerprints: Set<string>,
  ): Promise<{ verifiedTasksCount: number; recurrenceCount: number }> {
    const frontierRows = await this.sql.query(
      `SELECT normalized_url, status FROM seo_intelligence.seo_crawl_frontier WHERE crawl_run_id = $1`,
      [runId],
    );
    const completedUrls = new Set(
      frontierRows
        .filter((r) => String(r.status) === 'completed')
        .map((r) => String(r.normalized_url)),
    );

    const fixedTasks = await this.sql.query(
      `SELECT id, task_scope, affected_urls_json, affected_fingerprints_json
       FROM seo_intelligence.seo_tasks
       WHERE property_id = $1 AND status = 'fixed'`,
      [propertyId],
    );

    let verifiedTasksCount = 0;
    for (const task of fixedTasks) {
      const taskId = Number(task.id);
      const taskScope = String(task.task_scope || 'url_backed');
      const affectedUrls = (task.affected_urls_json as string[]) || [];
      const affectedFps = (task.affected_fingerprints_json as string[]) || [];

      // Global tasks or tasks without concrete URLs/fingerprints can never auto-verify
      if (taskScope === 'global' || affectedUrls.length === 0 || affectedFps.length === 0) {
        await this.sql.query(
          `UPDATE seo_intelligence.seo_tasks
           SET verification_evidence_json = $2::jsonb, updated_at = NOW()
           WHERE id = $1`,
          [
            taskId,
            JSON.stringify({
              verificationIncomplete: true,
              reason: 'Task has no URL-backed fingerprints for automatic verification.',
            }),
          ],
        );
        continue;
      }

      const missingUrls = affectedUrls.filter((u) => !completedUrls.has(u));
      if (missingUrls.length > 0) {
        await this.sql.query(
          `UPDATE seo_intelligence.seo_tasks
           SET verification_evidence_json = $2::jsonb, updated_at = NOW()
           WHERE id = $1`,
          [
            taskId,
            JSON.stringify({
              verificationIncomplete: true,
              checkedRunId: runId,
              missingUrls,
            }),
          ],
        );
        continue;
      }

      const stillPresent = affectedFps.filter((fp) => currentFingerprints.has(fp));
      if (stillPresent.length === 0) {
        await this.sql.query(
          `UPDATE seo_intelligence.seo_tasks
           SET status = 'verified',
               verified_run_id = $2,
               verification_evidence_json = $3::jsonb,
               updated_at = NOW()
           WHERE id = $1`,
          [
            taskId,
            runId,
            JSON.stringify({
              verificationIncomplete: false,
              verifiedRunId: runId,
              coveredUrlsCount: affectedUrls.length,
              verifiedAt: new Date().toISOString(),
            }),
          ],
        );
        verifiedTasksCount++;
      } else {
        await this.sql.query(
          `UPDATE seo_intelligence.seo_tasks
           SET verification_evidence_json = $2::jsonb, updated_at = NOW()
           WHERE id = $1`,
          [
            taskId,
            JSON.stringify({
              verificationIncomplete: false,
              checkedRunId: runId,
              remainingFingerprints: stillPresent,
            }),
          ],
        );
      }
    }

    const verifiedTasks = await this.sql.query(
      `SELECT id, affected_fingerprints_json FROM seo_intelligence.seo_tasks
       WHERE property_id = $1 AND status = 'verified'`,
      [propertyId],
    );
    let recurrenceCount = 0;
    for (const task of verifiedTasks) {
      const fps = (task.affected_fingerprints_json as string[]) || [];
      const returned = fps.filter((fp) => currentFingerprints.has(fp));
      if (returned.length > 0) {
        recurrenceCount++;
        await this.sql.query(
          `UPDATE seo_intelligence.seo_tasks
           SET status = 'reopened',
               verification_evidence_json = jsonb_set(
                 COALESCE(verification_evidence_json, '{}'::jsonb),
                 '{reopenedRecurrence}',
                 $2::jsonb,
                 true
               ),
               updated_at = NOW()
           WHERE id = $1`,
          [
            Number(task.id),
            JSON.stringify({ detectedAtRunId: runId, fingerprints: returned }),
          ],
        );
      }
    }

    return { verifiedTasksCount, recurrenceCount };
  }

  public async computeRunDiff(currentRunId: number): Promise<AuditDiffSummary> {
    const runRows = await this.sql.query(
      `SELECT diff_base_run_id FROM seo_intelligence.seo_crawl_runs WHERE id = $1 LIMIT 1`,
      [currentRunId],
    );
    const baseRunId = runRows[0]?.diff_base_run_id ? Number(runRows[0].diff_base_run_id) : null;

    const currentOccs = await this.sql.query(
      `SELECT DISTINCT fingerprint FROM seo_intelligence.seo_issue_occurrences WHERE crawl_run_id = $1`,
      [currentRunId],
    );
    const curSet = new Set(currentOccs.map((r) => String(r.fingerprint)));

    if (!baseRunId) {
      return {
        currentRunId,
        baseRunId: null,
        newCount: curSet.size,
        persistingCount: 0,
        resolvedCount: 0,
        newFingerprints: [...curSet],
        resolvedFingerprints: [],
      };
    }

    const completedUrlsRows = await this.sql.query(
      `SELECT normalized_url FROM seo_intelligence.seo_crawl_frontier
       WHERE crawl_run_id = $1 AND status = 'completed'`,
      [currentRunId],
    );
    const completedUrls = new Set(completedUrlsRows.map((r) => String(r.normalized_url)));

    const baseOccs = await this.sql.query(
      `SELECT DISTINCT o.fingerprint, p.normalized_url
       FROM seo_intelligence.seo_issue_occurrences o
       LEFT JOIN seo_intelligence.seo_pages p ON p.id = o.page_id
       WHERE o.crawl_run_id = $1`,
      [baseRunId],
    );

    const baseComparableSet = new Set<string>();
    for (const r of baseOccs) {
      const url = r.normalized_url ? String(r.normalized_url) : null;
      if (!url || completedUrls.has(url)) {
        baseComparableSet.add(String(r.fingerprint));
      }
    }

    const newFingerprints = [...curSet].filter((fp) => !baseComparableSet.has(fp));
    const persisting = [...curSet].filter((fp) => baseComparableSet.has(fp));
    const resolvedFingerprints = [...baseComparableSet].filter((fp) => !curSet.has(fp));

    return {
      currentRunId,
      baseRunId,
      newCount: newFingerprints.length,
      persistingCount: persisting.length,
      resolvedCount: resolvedFingerprints.length,
      newFingerprints,
      resolvedFingerprints,
    };
  }

  public async generateReportPayload(
    propertyId: number,
    crawlRunId: number,
    reportType: 'executive' | 'technical' | 'diff',
  ): Promise<{ reportId: number; json: Record<string, unknown>; csv: string; html: string }> {
    const propRows = await this.sql.query(
      `SELECT name, base_url FROM seo_intelligence.seo_properties WHERE id = $1`,
      [propertyId],
    );
    const propName = String(propRows[0]?.name || 'Property');
    const baseUrl = String(propRows[0]?.base_url || '');

    const occRows = await this.sql.query(
      `SELECT o.issue_code, o.classification, o.severity, o.found_value, o.expected_value,
              p.normalized_url
       FROM seo_intelligence.seo_issue_occurrences o
       LEFT JOIN seo_intelligence.seo_pages p ON p.id = o.page_id
       WHERE o.crawl_run_id = $1
       ORDER BY o.classification ASC, o.severity ASC`,
      [crawlRunId],
    );

    const diff = await this.computeRunDiff(crawlRunId);
    const summary = {
      propertyId,
      propertyName: propName,
      baseUrl,
      crawlRunId,
      reportType,
      generatedAt: new Date().toISOString(),
      source: 'yesode_crawler_and_rule_engine',
      totals: {
        error: occRows.filter((r) => String(r.classification) === 'error').length,
        warning: occRows.filter((r) => String(r.classification) === 'warning').length,
        opportunity: occRows.filter((r) => String(r.classification) === 'opportunity').length,
      },
      diff,
      occurrences: occRows,
    };

    const inserted = await this.sql.query(
      `INSERT INTO seo_intelligence.seo_reports
         (property_id, crawl_run_id, diff_base_run_id, report_type, summary_json)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       RETURNING id`,
      [propertyId, crawlRunId, diff.baseRunId, reportType, JSON.stringify(summary)],
    );
    const reportId = Number(inserted[0].id);

    const csvEscape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csvLines = [
      ['issue_code', 'classification', 'severity', 'url', 'found_value', 'expected_value'].join(','),
      ...occRows.map((r) =>
        [
          csvEscape(r.issue_code),
          csvEscape(r.classification),
          csvEscape(r.severity),
          csvEscape(r.normalized_url || baseUrl),
          csvEscape(r.found_value),
          csvEscape(r.expected_value),
        ].join(','),
      ),
    ];

    const htmlRows = occRows
      .map(
        (r) =>
          `<tr><td>${escapeHtml(r.issue_code)}</td><td>${escapeHtml(r.classification)}</td><td>${escapeHtml(r.severity)}</td><td>${escapeHtml(r.normalized_url || baseUrl)}</td><td>${escapeHtml(r.found_value || '')}</td><td>${escapeHtml(r.expected_value || '')}</td></tr>`,
      )
      .join('');

    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Yesode SEO Report — ${escapeHtml(propName)}</title><style>body{font-family:'Times New Roman',Times,serif;padding:24px;color:#0f172a}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left;font-size:13px;word-break:break-word}th{background:#f1f5f9}</style></head><body><h1>Yesode Search Intelligence — ${escapeHtml(propName)}</h1><p>Run #${escapeHtml(crawlRunId)} · Base: ${escapeHtml(baseUrl)} · Gerado em ${escapeHtml(summary.generatedAt)}</p><p>Erros: ${escapeHtml(summary.totals.error)} | Avisos: ${escapeHtml(summary.totals.warning)} | Oportunidades: ${escapeHtml(summary.totals.opportunity)} | Novos: ${escapeHtml(diff.newCount)} | Resolvidos: ${escapeHtml(diff.resolvedCount)}</p><table><thead><tr><th>Código</th><th>Classificação</th><th>Severidade</th><th>URL</th><th>Encontrado</th><th>Esperado</th></tr></thead><tbody>${htmlRows}</tbody></table></body></html>`;

    return { reportId, json: summary, csv: csvLines.join('\n'), html };
  }
}

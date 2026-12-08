import { adminFetch } from '@/auth/adminFetch';

export interface SeoPropertySummary {
  id: number;
  name: string;
  baseUrl: string;
  groupKey: string;
  defaultAccessPolicy: string;
  defaultExpectedIndexation: string;
  verificationStatus: string;
  verificationToken?: string | null;
}

export interface CrawlRunSummary {
  id: number;
  property_id: number;
  mode: string;
  status: string;
  pages_discovered: number;
  pages_crawled: number;
  pages_failed: number;
  dispatch_status?: string | null;
  dispatch_error?: string | null;
  worker_heartbeat_at?: string | null;
  created_at: string;
}

export interface AuditOccurrence {
  id: number;
  issue_code: string;
  classification: 'error' | 'warning' | 'opportunity';
  severity: string;
  found_value: string;
  expected_value: string;
  fingerprint: string;
  page_id: number | null;
  normalized_url: string | null;
  title: string;
  why_it_matters: string;
  remediation_guide: string;
}

export interface GroupedRecommendationItem {
  id: number;
  issue_code: string;
  title: string;
  architectural_root_cause: string;
  proposed_fix: string;
  priority_score: number;
  impact: string;
  effort: string;
  affected_urls_count: number;
}

export interface SeoTaskItem {
  id: number;
  property_id: number;
  property_name: string;
  title: string;
  status: string;
  affected_urls_json: string[];
  github_issue_url: string | null;
  verification_evidence_json: {
    verificationIncomplete?: boolean;
    missingUrls?: string[];
    reopenedRecurrence?: { detectedAtRunId: number };
  };
}

export interface CrawledPageItem {
  snapshot_id: number;
  page_id: number;
  normalized_url: string;
  http_status: number;
  title: string | null;
  canonical_url: string | null;
  html_word_count: number;
  dom_word_count: number | null;
  is_orphan: boolean;
}

export interface PageDetailData {
  snapshot: {
    normalized_url: string;
    http_status: number;
    final_url: string;
    redirect_chain_json: Array<{ url: string; status: number; location?: string }>;
    x_robots_tag: string | null;
    meta_robots: string | null;
    canonical_url: string | null;
    title: string | null;
    meta_description: string | null;
    h1_list_json: string[];
    hreflang_json: Array<{ lang: string; href: string }>;
    jsonld_json: Array<{ valid: boolean; error?: string; types: string[] }>;
    html_word_count: number;
    dom_word_count: number | null;
    html_dom_diff_score: number | null;
  };
  occurrences: AuditOccurrence[];
}

export const seoApiClient = {
  async fetchOverview() {
    const res = await adminFetch('/api/seo?action=overview');
    return { ok: res.ok, data: await res.json().catch(() => ({})) };
  },
  async fetchRunDetails(runId: number) {
    const [auditRes, pagesRes] = await Promise.all([
      adminFetch(`/api/seo?action=audit-summary&runId=${runId}`),
      adminFetch(`/api/seo?action=pages&runId=${runId}`),
    ]);
    return {
      auditOk: auditRes.ok,
      auditData: await auditRes.json().catch(() => ({})),
      pagesOk: pagesRes.ok,
      pagesData: await pagesRes.json().catch(() => ({})),
    };
  },
  async fetchTasks() {
    const res = await adminFetch('/api/seo?action=tasks');
    return { ok: res.ok, data: await res.json().catch(() => ({})) };
  },
};

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Layers,
  Play,
  RefreshCw,
  SearchCheck,
  ShieldCheck,
} from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';

type SeoTab = 'overview' | 'audit' | 'pages' | 'actions' | 'reports';

interface SeoPropertySummary {
  id: number;
  name: string;
  baseUrl: string;
  groupKey: string;
  defaultAccessPolicy: string;
  defaultExpectedIndexation: string;
}

interface CrawlRunSummary {
  id: number;
  property_id: number;
  mode: string;
  status: string;
  pages_discovered: number;
  pages_crawled: number;
  pages_failed: number;
  created_at: string;
}

interface AuditOccurrence {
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

interface SeoTaskItem {
  id: number;
  property_id: number;
  property_name: string;
  title: string;
  status: string;
  affected_urls_json: string[];
  github_issue_url: string | null;
  verification_evidence_json: Record<string, unknown>;
}

interface CrawledPageItem {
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

export const SeoRoutes: React.FC = () => {
  const [tab, setTab] = useState<SeoTab>('overview');
  const [properties, setProperties] = useState<SeoPropertySummary[]>([]);
  const [recentRuns, setRecentRuns] = useState<CrawlRunSummary[]>([]);
  const [openCounts, setOpenCounts] = useState({ error: 0, warning: 0, opportunity: 0 });
  const [verifiedCount, setVerifiedCount] = useState(0);
  const [selectedRunId, setSelectedRunId] = useState<number | null>(null);
  const [occurrences, setOccurrences] = useState<AuditOccurrence[]>([]);
  const [diff, setDiff] = useState<{ newCount: number; persistingCount: number; resolvedCount: number } | null>(null);
  const [pages, setPages] = useState<CrawledPageItem[]>([]);
  const [tasks, setTasks] = useState<SeoTaskItem[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await adminFetch('/api/seo?action=overview');
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        setProperties(data.properties || []);
        setRecentRuns(data.recentRuns || []);
        setOpenCounts(data.openCounts || { error: 0, warning: 0, opportunity: 0 });
        setVerifiedCount(Number(data.verifiedTasksCount || 0));
        const completed = (data.recentRuns || []).find((r: CrawlRunSummary) => r.status === 'completed');
        if (completed && !selectedRunId) {
          setSelectedRunId(completed.id);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const loadRunDetails = async (runId: number) => {
    const [auditRes, pagesRes] = await Promise.all([
      adminFetch(`/api/seo?action=audit-summary&runId=${runId}`),
      adminFetch(`/api/seo?action=pages&runId=${runId}`),
    ]);
    const auditData = await auditRes.json().catch(() => ({}));
    const pagesData = await pagesRes.json().catch(() => ({}));
    if (auditRes.ok && auditData?.ok) {
      setOccurrences(auditData.occurrences || []);
      setDiff(auditData.diff || null);
    }
    if (pagesRes.ok && pagesData?.ok) {
      setPages(pagesData.pages || []);
    }
  };

  const loadTasks = async () => {
    const res = await adminFetch('/api/seo?action=tasks');
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) setTasks(data.tasks || []);
  };

  useEffect(() => {
    void loadOverview();
    void loadTasks();
  }, []);

  useEffect(() => {
    if (selectedRunId) void loadRunDetails(selectedRunId);
  }, [selectedRunId]);

  const handleEnqueueCrawl = async (propertyId: number, name: string) => {
    setFeedback(null);
    const res = await adminFetch('/api/seo?action=crawls', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ propertyId, mode: 'http_only' }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      setFeedback(`Auditoria enfileirada para ${name} (Run #${data.runId}).`);
      await loadOverview();
    } else {
      setFeedback(data?.error || 'Erro ao enfileirar auditoria.');
    }
  };

  const handleCreateTaskFromOcc = async (occ: AuditOccurrence, propertyId: number) => {
    const res = await adminFetch('/api/seo?action=tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        propertyId,
        title: `${occ.issue_code}: ${occ.normalized_url || occ.title}`,
        fingerprints: [occ.fingerprint],
        affectedUrls: occ.normalized_url ? [occ.normalized_url] : [],
      }),
    });
    if (res.ok) {
      setFeedback(`Tarefa criada no Action Center para ${occ.issue_code}.`);
      await loadTasks();
      setTab('actions');
    }
  };

  const handleUpdateTaskStatus = async (id: number, status: string) => {
    const res = await adminFetch('/api/seo?action=tasks', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      await loadTasks();
    } else {
      setFeedback(data?.error || 'Falha ao atualizar status.');
    }
  };

  const handleExportReport = async (format: 'csv' | 'json' | 'html') => {
    if (!selectedRunId) return;
    const run = recentRuns.find((r) => r.id === selectedRunId);
    if (!run) return;
    const res = await adminFetch('/api/seo?action=reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ propertyId: run.property_id, crawlRunId: run.id, reportType: 'technical' }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) return;

    const content = format === 'csv' ? data.csv : format === 'html' ? data.html : JSON.stringify(data.json, null, 2);
    const mime = format === 'csv' ? 'text/csv' : format === 'html' ? 'text/html' : 'application/json';
    const blob = new Blob([content], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yesode-seo-run-${run.id}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const cardStyle: React.CSSProperties = {
    padding: '1rem',
    borderRadius: '10px',
    background: '#0b1120',
    border: '1px solid #1e293b',
  };

  return (
    <div style={{ padding: '2rem', maxWidth: '1240px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.3rem' }}>
            <SearchCheck size={22} color="#38bdf8" />
            <h1 style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>Yesode Search Intelligence</h1>
          </div>
          <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.9rem' }}>
            Diagnóstico determinístico, comparação entre execuções e comprovação pós-deploy.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void loadOverview();
            void loadTasks();
            if (selectedRunId) void loadRunDetails(selectedRunId);
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.55rem 0.9rem',
            borderRadius: '8px',
            border: '1px solid #1e293b',
            background: '#0f172a',
            color: '#e2e8f0',
            cursor: 'pointer',
          }}
        >
          <RefreshCw size={15} />
          Atualizar
        </button>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', borderBottom: '1px solid #1e293b', paddingBottom: '0.75rem', flexWrap: 'wrap' }}>
        {(
          [
            ['overview', 'Overview'],
            ['audit', 'Site Audit'],
            ['pages', 'Pages & Diff'],
            ['actions', `Actions (${tasks.length})`],
            ['reports', 'Reports'],
          ] as Array<[SeoTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            style={{
              padding: '0.5rem 0.9rem',
              borderRadius: '8px',
              border: tab === id ? '1px solid rgba(56, 189, 248, 0.45)' : '1px solid transparent',
              background: tab === id ? 'rgba(56, 189, 248, 0.14)' : 'transparent',
              color: tab === id ? '#f8fafc' : '#94a3b8',
              cursor: 'pointer',
              fontSize: '0.88rem',
              fontWeight: 600,
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {feedback && (
        <div style={{ marginBottom: '1rem', padding: '0.75rem 1rem', borderRadius: '8px', background: 'rgba(56, 189, 248, 0.12)', border: '1px solid rgba(56, 189, 248, 0.35)', color: '#e0f2fe', fontSize: '0.9rem' }}>
          {feedback}
        </div>
      )}

      {tab === 'overview' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
            <div style={cardStyle}>
              <div style={{ fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase' }}>Propriedades</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 700, marginTop: '0.25rem' }}>{properties.length}</div>
            </div>
            <div style={cardStyle}>
              <div style={{ fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase' }}>Erros / Avisos / Oport.</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: '0.35rem' }}>
                <span style={{ color: '#f87171' }}>{openCounts.error}</span> ·{' '}
                <span style={{ color: '#fbbf24' }}>{openCounts.warning}</span> ·{' '}
                <span style={{ color: '#38bdf8' }}>{openCounts.opportunity}</span>
              </div>
            </div>
            <div style={cardStyle}>
              <div style={{ fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase' }}>Diff último run</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 600, marginTop: '0.45rem' }}>
                {diff ? `+${diff.newCount} novos · ${diff.resolvedCount} resolvidos` : '--'}
              </div>
            </div>
            <div style={cardStyle}>
              <div style={{ fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase' }}>Verified (comprovados)</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.35rem', color: '#34d399', fontSize: '1.5rem', fontWeight: 700 }}>
                <CheckCircle2 size={20} />
                {verifiedCount}
              </div>
            </div>
          </div>

          <h2 style={{ fontSize: '1.05rem', fontWeight: 600, marginBottom: '0.75rem' }}>Propriedades Monitoradas</h2>
          {loading ? (
            <p style={{ color: '#94a3b8' }}>Carregando propriedades...</p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
              {properties.map((prop) => (
                <div key={prop.id} style={{ ...cardStyle, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '0.8rem' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
                      <Globe size={16} color="#38bdf8" />
                      {prop.name}
                    </div>
                    <div style={{ color: '#94a3b8', fontSize: '0.85rem', marginTop: '0.25rem' }}>{prop.baseUrl}</div>
                    <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.6rem', fontSize: '0.75rem' }}>
                      <span style={{ padding: '0.18rem 0.5rem', borderRadius: '999px', background: '#1e293b', color: '#cbd5e1' }}>{prop.defaultAccessPolicy}</span>
                      <span style={{ padding: '0.18rem 0.5rem', borderRadius: '999px', background: '#1e293b', color: '#cbd5e1' }}>{prop.defaultExpectedIndexation}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleEnqueueCrawl(prop.id, prop.name)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.45rem',
                      padding: '0.5rem 0.85rem',
                      borderRadius: '8px',
                      border: '1px solid rgba(56, 189, 248, 0.35)',
                      background: 'rgba(56, 189, 248, 0.14)',
                      color: '#e0f2fe',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <Play size={14} />
                    Enfileirar Auditoria
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'audit' && (
        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h2 style={{ fontSize: '1.05rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AlertTriangle size={17} color="#fbbf24" />
              Ocorrências Auditadas {selectedRunId ? `(Run #${selectedRunId})` : ''}
            </h2>
          </div>
          {occurrences.length === 0 ? (
            <p style={{ color: '#94a3b8' }}>Nenhuma ocorrência registrada para a execução selecionada.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {occurrences.map((occ) => (
                <div key={occ.id} style={{ padding: '0.9rem', borderRadius: '8px', background: '#070b14', border: '1px solid #1e293b', display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: '280px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
                      <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', padding: '0.15rem 0.45rem', borderRadius: '4px', background: occ.classification === 'error' ? 'rgba(248,113,113,0.18)' : occ.classification === 'warning' ? 'rgba(251,191,36,0.18)' : 'rgba(56,189,248,0.18)', color: occ.classification === 'error' ? '#fca5a5' : occ.classification === 'warning' ? '#fde68a' : '#bae6fd' }}>
                        {occ.classification}
                      </span>
                      <span>{occ.title}</span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginTop: '0.35rem' }}>
                      {occ.normalized_url || 'Propriedade'} · Encontrado: <code>{occ.found_value}</code> · Esperado: <code>{occ.expected_value}</code>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: '#cbd5e1', marginTop: '0.3rem' }}>{occ.why_it_matters}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const run = recentRuns.find((r) => r.id === selectedRunId);
                      if (run) void handleCreateTaskFromOcc(occ, run.property_id);
                    }}
                    style={{ alignSelf: 'center', padding: '0.45rem 0.75rem', borderRadius: '6px', border: '1px solid #334155', background: '#0f172a', color: '#e2e8f0', cursor: 'pointer', fontSize: '0.8rem' }}
                  >
                    Enviar p/ Action Center
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'pages' && (
        <div style={cardStyle}>
          <h2 style={{ fontSize: '1.05rem', margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Layers size={17} color="#38bdf8" />
            Páginas Rastreadas ({pages.length})
          </h2>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #1e293b', color: '#94a3b8', textAlign: 'left' }}>
                  <th style={{ padding: '0.6rem' }}>URL</th>
                  <th style={{ padding: '0.6rem' }}>HTTP</th>
                  <th style={{ padding: '0.6rem' }}>Palavras HTML</th>
                  <th style={{ padding: '0.6rem' }}>Título</th>
                </tr>
              </thead>
              <tbody>
                {pages.map((p) => (
                  <tr key={p.snapshot_id} style={{ borderBottom: '1px solid #0f172a' }}>
                    <td style={{ padding: '0.6rem', color: '#e2e8f0' }}>{p.normalized_url}</td>
                    <td style={{ padding: '0.6rem' }}>{p.http_status}</td>
                    <td style={{ padding: '0.6rem' }}>{p.html_word_count}</td>
                    <td style={{ padding: '0.6rem', color: '#94a3b8' }}>{p.title || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'actions' && (
        <div style={cardStyle}>
          <h2 style={{ fontSize: '1.05rem', margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldCheck size={17} color="#34d399" />
            Action Center (Detected → Verified)
          </h2>
          {tasks.length === 0 ? (
            <p style={{ color: '#94a3b8' }}>Nenhuma tarefa criada no Action Center.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {tasks.map((t) => (
                <div key={t.id} style={{ padding: '0.9rem', borderRadius: '8px', background: '#070b14', border: '1px solid #1e293b', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>#{t.id} · {t.title}</div>
                    <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginTop: '0.25rem' }}>
                      {t.property_name} · Status: <strong>{t.status}</strong>
                      {t.github_issue_url && (
                        <> · <a href={t.github_issue_url} target="_blank" rel="noopener noreferrer" style={{ color: '#38bdf8' }}>GitHub Issue <ExternalLink size={12} /></a></>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    {(['planned', 'in_progress', 'fixed'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => void handleUpdateTaskStatus(t.id, st)}
                        style={{ padding: '0.35rem 0.65rem', borderRadius: '6px', border: '1px solid #334155', background: t.status === st ? 'rgba(56,189,248,0.2)' : '#0f172a', color: '#e2e8f0', cursor: 'pointer', fontSize: '0.78rem' }}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'reports' && (
        <div style={cardStyle}>
          <h2 style={{ fontSize: '1.05rem', margin: '0 0 0.75rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileText size={17} color="#38bdf8" />
            Exportação de Relatórios
          </h2>
          <p style={{ color: '#94a3b8', fontSize: '0.88rem', marginBottom: '1rem' }}>
            Exporte o relatório técnico completo do Run #{selectedRunId || '--'} com evidências, valor encontrado vs. esperado e diff entre auditorias.
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            {(['csv', 'json', 'html'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                disabled={!selectedRunId}
                onClick={() => void handleExportReport(fmt)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.55rem 0.9rem',
                  borderRadius: '8px',
                  border: '1px solid rgba(56, 189, 248, 0.35)',
                  background: 'rgba(56, 189, 248, 0.14)',
                  color: '#e0f2fe',
                  cursor: selectedRunId ? 'pointer' : 'not-allowed',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                }}
              >
                <Download size={14} />
                Exportar {fmt.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

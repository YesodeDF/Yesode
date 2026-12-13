import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  GitBranch,
  Globe,
  Layers,
  Play,
  Plus,
  RefreshCw,
  SearchCheck,
  ShieldCheck,
  Trash2,
  Zap,
} from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import { ConfirmActionDialog } from '@/presentation/components/ConfirmActionDialog';
import { useToast } from '@/presentation/components/ToastProvider';
import { translateConsoleApiError, useConsoleLang } from '@/i18n/consoleLocale';
import { FieldError } from '@/presentation/forms/FieldError';
import {
  getValidationSummaryTitle,
  hasValidationErrors,
  validateRequiredText,
  validateUrl,
} from '@/presentation/forms/formValidation';
import { GeoVisibilityTab } from './GeoVisibilityTab';
import { CustomerAccessPanel } from './CustomerAccessPanel';
import type {
  AuditOccurrence,
  CrawlRunSummary,
  CrawledPageItem,
  GroupedRecommendationItem,
  PageDetailData,
  SeoPropertySummary,
  SeoTaskItem,
} from './seoApiClient';

type SeoTab = 'overview' | 'audit' | 'pages' | 'actions' | 'reports' | 'geo' | 'customers';

export const SeoRoutes: React.FC = () => {
  const toast = useToast();
  const { lang } = useConsoleLang();
  const [tab, setTab] = useState<SeoTab>('overview');
  const [properties, setProperties] = useState<SeoPropertySummary[]>([]);
  const [recentRuns, setRecentRuns] = useState<CrawlRunSummary[]>([]);
  const [openCounts, setOpenCounts] = useState({ error: 0, warning: 0, opportunity: 0 });
  const [verifiedCount, setVerifiedCount] = useState(0);
  const [selectedRunId, setSelectedRunId] = useState<number | null>(null);
  const [occurrences, setOccurrences] = useState<AuditOccurrence[]>([]);
  const [recommendations, setRecommendations] = useState<GroupedRecommendationItem[]>([]);
  const [diff, setDiff] = useState<{ newCount: number; persistingCount: number; resolvedCount: number } | null>(null);
  const [pages, setPages] = useState<CrawledPageItem[]>([]);
  const [pageDetail, setPageDetail] = useState<PageDetailData | null>(null);
  const [tasks, setTasks] = useState<SeoTaskItem[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningId, setRunningId] = useState<number | null>(null);
  const [crawlMode, setCrawlMode] = useState<'http_only' | 'http_plus_js'>('http_only');

  // Add site form state
  const [showAddSite, setShowAddSite] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newGroup, setNewGroup] = useState('external');
  const [newAccess, setNewAccess] = useState('public');
  const [newIndexation, setNewIndexation] = useState('indexable');
  const [addSiteErrors, setAddSiteErrors] = useState<{ name?: string | null; url?: string | null }>({});

  // Accessible URL Probe dialog state
  const [probeDialog, setProbeDialog] = useState<{ propertyId: number; url: string } | null>(null);
  const [probing, setProbing] = useState(false);
  const [probeError, setProbeError] = useState<{ title: string; hint?: string } | null>(null);
  const [probeResult, setProbeResult] = useState<{
    requestedUrl: string;
    finalUrl: string;
    httpStatus: number;
    redirectChain: string[];
    contentType: string | null;
    xRobotsTag: string | null;
  } | null>(null);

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
        const completed = (data.recentRuns || []).find(
          (r: CrawlRunSummary) => r.status === 'completed' || r.status === 'completed_with_errors',
        );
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
      setRecommendations(auditData.recommendations || []);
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
    const hasActiveRun = recentRuns.some((r) => ['queued', 'running', 'paused'].includes(r.status));
    if (!hasActiveRun) return;
    const timer = window.setInterval(() => {
      void loadOverview();
    }, 6000);
    return () => window.clearInterval(timer);
  }, [recentRuns]);

  useEffect(() => {
    if (selectedRunId) {
      setPageDetail(null);
      void loadRunDetails(selectedRunId);
    }
  }, [selectedRunId]);

  const handleAddProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const errs = {
      name: validateRequiredText(newName, 'o nome do site', lang),
      url: validateUrl(newUrl, lang, true),
    };
    setAddSiteErrors(errs);
    if (hasValidationErrors(errs)) {
      toast.warning(getValidationSummaryTitle(lang), errs.name || errs.url || undefined);
      return;
    }
    const res = await adminFetch('/api/seo?action=properties', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newName.trim(),
        baseUrl: newUrl.trim(),
        groupKey: newGroup,
        defaultAccessPolicy: newAccess,
        defaultExpectedIndexation: newIndexation,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      const msg = `Site "${newName}" (${data.baseUrl}) adicionado com sucesso.`;
      setFeedback(msg);
      toast.success('Site adicionado', msg);
      setNewName('');
      setNewUrl('');
      setShowAddSite(false);
      await loadOverview();
    } else {
      const translated = translateConsoleApiError(lang, data, 'Erro ao adicionar site.');
      setFeedback(translated.title);
      toast.error(translated.title, undefined, translated.hint);
    }
  };

  const handleDeleteProperty = async (id: number, name: string) => {
    setFeedback(null);
    const res = await adminFetch(`/api/seo?action=properties&id=${id}`, {
      method: 'DELETE',
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      const msg = `Propriedade "${name}" removida.`;
      setFeedback(msg);
      toast.success('Propriedade removida', msg);
      await loadOverview();
    } else {
      const translated = translateConsoleApiError(lang, data, 'Erro ao remover propriedade.');
      setFeedback(translated.title);
      toast.error(translated.title, undefined, translated.hint);
    }
  };

  const handleRunCrawl = async (propertyId: number, name: string) => {
    setFeedback(null);
    setRunningId(propertyId);
    try {
      const res = await adminFetch('/api/seo?action=crawls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propertyId, mode: crawlMode }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        const msg = `Auditoria enfileirada para ${name} (Run #${data.runId})${
          data.workerDispatched
            ? ' — worker acionado.'
            : ` — dispatch pendente/falhou (${data.dispatchError || 'use Reenviar Dispatch'}).`
        }`;
        setFeedback(msg);
        if (data.workerDispatched) {
          toast.success('Auditoria iniciada', msg);
        } else {
          toast.warning('Auditoria na fila (dispatch pendente)', msg);
        }
        await loadOverview();
      } else {
        const translated = translateConsoleApiError(lang, data, 'Erro ao enfileirar auditoria.');
        setFeedback(translated.title);
        toast.error(translated.title, undefined, translated.hint);
      }
    } finally {
      setRunningId(null);
    }
  };

  const handleVerifyProperty = async (
    propertyId: number,
    method: 'owner_override' | 'meta_tag' | 'dns_txt',
  ) => {
    setFeedback(null);
    const res = await adminFetch('/api/seo?action=property-verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ propertyId, method }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      setFeedback(`Domínio verificado (${data.verificationStatus}).`);
      await loadOverview();
    } else {
      setFeedback(data?.error || 'Falha na verificação do domínio.');
    }
  };

  const handleCancelRun = async (runId: number) => {
    setFeedback(null);
    const res = await adminFetch('/api/seo?action=crawl-cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ runId }),
    });
    if (res.ok) {
      setFeedback(`Run #${runId} cancelado.`);
      await loadOverview();
    }
  };

  const handleRetryDispatch = async (runId: number) => {
    setFeedback(null);
    const res = await adminFetch('/api/seo?action=crawl-dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ runId }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      setFeedback(
        data.workerDispatched
          ? `Dispatch reenviado com sucesso para Run #${runId}.`
          : `Dispatch falhou: ${data.dispatchError || 'verifique SEO_GITHUB_TOKEN'}.`,
      );
      await loadOverview();
    } else {
      setFeedback(data?.error || 'Erro ao reenviar dispatch.');
    }
  };

  const handleUrlProbe = (propertyId: number, baseUrl: string) => {
    setProbeError(null);
    setProbeResult(null);
    setProbeDialog({ propertyId, url: baseUrl });
  };

  const submitUrlProbe = async () => {
    const urlErr = validateUrl(probeDialog?.url || '', lang, true);
    if (urlErr) {
      setProbeError({ title: urlErr });
      toast.warning(getValidationSummaryTitle(lang), urlErr);
      return;
    }
    if (!probeDialog) return;
    setProbing(true);
    setProbeError(null);
    setProbeResult(null);
    setFeedback(null);
    try {
      const res = await adminFetch('/api/seo?action=url-probe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propertyId: probeDialog.propertyId, url: probeDialog.url.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok && data.probe) {
        const summary = `HTTP ${data.probe.httpStatus} · Final: ${data.probe.finalUrl} · X-Robots: ${data.probe.xRobotsTag || '—'}`;
        setProbeResult(data.probe);
        setFeedback(`URL Probe: ${summary}`);
        toast.success('URL Probe concluído', summary);
      } else {
        const translated = translateConsoleApiError(lang, data, 'Erro ao inspecionar URL.');
        setProbeError(translated);
        setFeedback(translated.title);
        toast.error(translated.title, undefined, translated.hint);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha de rede ao executar URL Probe.';
      setProbeError({ title: msg });
      toast.error('Erro de conexão no URL Probe', msg);
    } finally {
      setProbing(false);
    }
  };

  const handleInspectPage = async (pageId: number) => {
    if (!selectedRunId) return;
    const res = await adminFetch(`/api/seo?action=page-detail&runId=${selectedRunId}&pageId=${pageId}`);
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      setPageDetail({ snapshot: data.snapshot, occurrences: data.occurrences || [] });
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

  const handleOpenGithubIssue = async (taskId: number) => {
    setFeedback(null);
    const res = await adminFetch('/api/seo?action=task-github-issue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      setFeedback(`GitHub Issue aberta: ${data.issueUrl}`);
      await loadTasks();
    } else {
      setFeedback(data?.error || 'Erro ao abrir GitHub Issue.');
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
    background: 'var(--bg-elevated)',
    border: '1px solid var(--border-subtle)',
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '0.5rem 0.7rem',
    borderRadius: '6px',
    border: '1px solid var(--border-strong)',
    background: 'var(--bg-canvas)',
    color: 'var(--text-primary)',
    fontSize: '0.85rem',
    boxSizing: 'border-box',
  };

  return (
    <div style={{ maxWidth: '1240px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.3rem' }}>
            <SearchCheck size={22} color="var(--accent-primary)" />
            <h1 style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>Yesode Search Intelligence</h1>
          </div>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Diagnóstico determinístico, auditoria de qualquer site público e comprovação pós-deploy.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setShowAddSite((v) => !v)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 0.9rem',
              borderRadius: '8px',
              border: '1px solid rgba(56, 189, 248, 0.45)',
              background: 'rgba(56, 189, 248, 0.16)',
              color: '#e0f2fe',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.85rem',
            }}
          >
            <Plus size={15} />
            Adicionar Site
          </button>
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
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={15} />
            Atualizar
          </button>
        </div>
      </div>

      {showAddSite && (
        <form noValidate onSubmit={(e) => void handleAddProperty(e)} style={{ ...cardStyle, marginBottom: '1.25rem' }}>
          <h2 style={{ fontSize: '1rem', margin: '0 0 0.8rem 0' }}>Cadastrar Novo Site para Auditoria SEO</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Nome do Site</label>
              <input value={newName} onChange={(e) => { setNewName(e.target.value); if (addSiteErrors.name) setAddSiteErrors((p) => ({ ...p, name: null })); }} placeholder="Ex: Cliente X" style={{ ...inputStyle, borderColor: addSiteErrors.name ? 'var(--color-danger)' : 'var(--border-strong)' }} />
              <FieldError message={addSiteErrors.name} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>URL Base (https://...)</label>
              <input value={newUrl} onChange={(e) => { setNewUrl(e.target.value); if (addSiteErrors.url) setAddSiteErrors((p) => ({ ...p, url: null })); }} placeholder="https://exemplo.com" style={{ ...inputStyle, borderColor: addSiteErrors.url ? 'var(--color-danger)' : 'var(--border-strong)' }} />
              <FieldError message={addSiteErrors.url} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Grupo</label>
              <input value={newGroup} onChange={(e) => setNewGroup(e.target.value)} placeholder="external" style={inputStyle} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Acesso</label>
              <select value={newAccess} onChange={(e) => setNewAccess(e.target.value)} style={inputStyle}>
                <option value="public">public</option>
                <option value="authenticated">authenticated</option>
                <option value="restricted">restricted</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Indexação Esperada</label>
              <select value={newIndexation} onChange={(e) => setNewIndexation(e.target.value)} style={inputStyle}>
                <option value="indexable">indexable</option>
                <option value="noindex">noindex</option>
                <option value="not_applicable">not_applicable</option>
              </select>
            </div>
          </div>
          <div style={{ marginTop: '0.85rem', display: 'flex', gap: '0.5rem' }}>
            <button type="submit" style={{ padding: '0.5rem 1rem', borderRadius: '6px', border: 'none', background: 'var(--accent-primary)', color: '#fff', fontWeight: 600, cursor: 'pointer' }}>
              Salvar Propriedade
            </button>
            <button type="button" onClick={() => setShowAddSite(false)} style={{ padding: '0.5rem 0.9rem', borderRadius: '6px', border: '1px solid var(--border-strong)', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer' }}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.75rem', flexWrap: 'wrap' }}>
        <div className="ys-tabs-scroll">
          {(
            [
              ['overview', 'Overview'],
              ['audit', 'Site Audit'],
              ['pages', 'Pages & Diff'],
              ['actions', `Actions (${tasks.length})`],
              ['reports', 'Reports'],
              ['geo', 'GEO / AI Visibility'],
              ['customers', 'Clientes / Portal'],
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
                background: tab === id ? 'var(--accent-primary-bg)' : 'transparent',
                color: tab === id ? 'var(--text-primary)' : 'var(--text-muted)',
                cursor: 'pointer',
                fontSize: '0.88rem',
                fontWeight: 600,
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {recentRuns.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            <span>Execução ativa:</span>
            <select
              value={selectedRunId || ''}
              onChange={(e) => setSelectedRunId(Number(e.target.value) || null)}
              style={{ ...inputStyle, width: 'auto', padding: '0.35rem 0.6rem' }}
            >
              {recentRuns.map((r) => {
                const propName = properties.find((p) => p.id === r.property_id)?.name || `Prop #${r.property_id}`;
                return (
                  <option key={r.id} value={r.id}>
                    Run #{r.id} · {propName} ({r.status} · {r.pages_crawled} págs)
                  </option>
                );
              })}
            </select>
          </div>
        )}
      </div>

      {feedback && (
        <div style={{ marginBottom: '1rem', padding: '0.75rem 1rem', borderRadius: '8px', background: 'rgba(56, 189, 248, 0.12)', border: '1px solid var(--accent-primary-border)', color: '#e0f2fe', fontSize: '0.9rem' }}>
          {feedback}
        </div>
      )}

      {(() => {
        const activeRuns = recentRuns.filter((r) => ['queued', 'running', 'paused'].includes(r.status));
        if (activeRuns.length === 0) return null;
        return (
          <div style={{ marginBottom: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {activeRuns.map((run) => {
              const propName = properties.find((p) => p.id === run.property_id)?.name || `Site #${run.property_id}`;
              const statusLabel =
                run.status === 'queued'
                  ? 'Na fila (aguardando worker)'
                  : run.status === 'running'
                  ? 'Rastreando páginas...'
                  : 'Pausado';
              return (
                <div
                  key={run.id}
                  style={{
                    padding: '0.9rem 1rem',
                    borderRadius: '10px',
                    background: 'rgba(14, 165, 233, 0.1)',
                    border: '1px solid var(--accent-primary-border)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <Zap size={15} color="var(--accent-primary)" />
                      Auditoria em Execução · {propName} (Run #{run.id})
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                      Status: <strong>{statusLabel}</strong> · {run.pages_crawled} páginas coletadas · Atualização automática a cada 6s
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => void loadOverview()}
                      style={{ padding: '0.4rem 0.7rem', borderRadius: '6px', border: '1px solid rgba(56, 189, 248, 0.4)', background: 'transparent', color: '#e0f2fe', fontSize: '0.78rem', cursor: 'pointer' }}
                    >
                      Atualizar Status
                    </button>
                    {run.dispatch_status !== 'dispatched' && (
                      <button
                        type="button"
                        onClick={() => void handleRetryDispatch(run.id)}
                        style={{ padding: '0.4rem 0.7rem', borderRadius: '6px', border: 'none', background: 'var(--accent-primary)', color: '#fff', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                      >
                        Reenviar Worker
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCancelRun(run.id)}
                      style={{ padding: '0.4rem 0.7rem', borderRadius: '6px', border: '1px solid rgba(248,113,113,0.4)', background: 'transparent', color: 'var(--color-danger)', fontSize: '0.78rem', cursor: 'pointer' }}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}

      {tab === 'overview' && (
        <>
          <div className="ys-grid-kpis" style={{ marginBottom: '1.5rem' }}>
            <div style={cardStyle}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Propriedades</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 700, marginTop: '0.25rem' }}>{properties.length}</div>
            </div>
            <div style={cardStyle}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Erros / Avisos / Oport.</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: '0.35rem' }}>
                <span style={{ color: 'var(--color-danger)' }}>{openCounts.error}</span> ·{' '}
                <span style={{ color: '#b45309' }}>{openCounts.warning}</span> ·{' '}
                <span style={{ color: 'var(--accent-primary)' }}>{openCounts.opportunity}</span>
              </div>
            </div>
            <div style={cardStyle}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Diff último run</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 600, marginTop: '0.45rem' }}>
                {diff ? `+${diff.newCount} novos · ${diff.resolvedCount} resolvidos` : '--'}
              </div>
            </div>
            <div style={cardStyle}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Verified (comprovados)</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.35rem', color: 'var(--color-success)', fontSize: '1.5rem', fontWeight: 700 }}>
                <CheckCircle2 size={20} />
                {verifiedCount}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.75rem' }}>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 600, margin: 0 }}>Propriedades Monitoradas</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              <span>Modo de auditoria:</span>
              <select
                aria-label="Modo de auditoria"
                value={crawlMode}
                onChange={(e) => setCrawlMode(e.target.value as 'http_only' | 'http_plus_js')}
                style={{ ...inputStyle, width: 'auto', padding: '0.32rem 0.6rem' }}
              >
                <option value="http_only">HTTP Rápido (HTML inicial)</option>
                <option value="http_plus_js">Renderizado (Playwright JS)</option>
              </select>
            </div>
          </div>
          {loading ? (
            <p style={{ color: 'var(--text-muted)' }}>Carregando propriedades...</p>
          ) : (
            <div className="ys-grid-cards">
              {properties.map((prop) => {
                const isRunning = runningId === prop.id;
                const isPending = prop.verificationStatus === 'pending';
                const activeRun = recentRuns.find(
                  (r) => r.property_id === prop.id && ['queued', 'running', 'paused'].includes(r.status),
                );
                return (
                  <div key={prop.id} style={{ ...cardStyle, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '0.8rem' }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
                          <Globe size={16} color="var(--accent-primary)" />
                          {prop.name}
                        </div>
                        {prop.groupKey !== 'yesode-core' && (
                          <button
                            type="button"
                            title="Remover propriedade"
                            onClick={() => void handleDeleteProperty(prop.id, prop.name)}
                            style={{ border: 'none', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer', padding: '0.2rem' }}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                      <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.25rem' }}>{prop.baseUrl}</div>
                      <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.6rem', fontSize: '0.75rem' }}>
                        <span style={{ padding: '0.18rem 0.5rem', borderRadius: '999px', background: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>{prop.defaultAccessPolicy}</span>
                        <span style={{ padding: '0.18rem 0.5rem', borderRadius: '999px', background: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>{prop.defaultExpectedIndexation}</span>
                        <span
                          style={{
                            padding: '0.18rem 0.5rem',
                            borderRadius: '999px',
                            background: isPending ? 'rgba(251,191,36,0.18)' : 'rgba(52,211,153,0.18)',
                            color: isPending ? '#fde68a' : '#6ee7b7',
                          }}
                        >
                          {isPending ? 'Pendente Verificação' : prop.verificationStatus}
                        </span>
                      </div>
                      {isPending && prop.verificationToken && (
                        <div style={{ marginTop: '0.5rem', fontSize: '0.72rem', color: 'var(--text-muted)', wordBreak: 'break-all' }}>
                          Token: <code>{prop.verificationToken}</code>
                        </div>
                      )}
                      {activeRun && (
                        <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: 'var(--accent-primary)' }}>
                          Run #{activeRun.id}: <strong>{activeRun.status}</strong> · {activeRun.pages_crawled}/{activeRun.pages_discovered} págs
                          {activeRun.dispatch_status === 'failed' && ' · Dispatch falhou'}
                        </div>
                      )}
                    </div>
                    {isPending ? (
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => void handleVerifyProperty(prop.id, 'owner_override')}
                          style={{ flex: 1, padding: '0.45rem 0.65rem', borderRadius: '8px', border: '1px solid rgba(52,211,153,0.45)', background: 'rgba(52,211,153,0.14)', color: '#6ee7b7', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                        >
                          Aprovar (Owner)
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleVerifyProperty(prop.id, 'meta_tag')}
                          style={{ padding: '0.45rem 0.6rem', borderRadius: '8px', border: '1px solid var(--border-strong)', background: 'var(--bg-surface)', color: 'var(--text-secondary)', fontSize: '0.75rem', cursor: 'pointer' }}
                        >
                          Meta Tag
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleVerifyProperty(prop.id, 'dns_txt')}
                          style={{ padding: '0.45rem 0.6rem', borderRadius: '8px', border: '1px solid var(--border-strong)', background: 'var(--bg-surface)', color: 'var(--text-secondary)', fontSize: '0.75rem', cursor: 'pointer' }}
                        >
                          DNS TXT
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          disabled={isRunning || Boolean(activeRun)}
                          onClick={() => void handleRunCrawl(prop.id, prop.name)}
                          style={{
                            flex: 1,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.4rem',
                            padding: '0.5rem 0.75rem',
                            borderRadius: '8px',
                            border: '1px solid rgba(56, 189, 248, 0.4)',
                            background: 'rgba(56, 189, 248, 0.16)',
                            color: '#e0f2fe',
                            fontSize: '0.82rem',
                            fontWeight: 600,
                            cursor: isRunning || activeRun ? 'not-allowed' : 'pointer',
                          }}
                        >
                          <Play size={14} />
                          {activeRun ? `Em andamento (${activeRun.status})` : isRunning ? 'Enfileirando...' : 'Enfileirar Auditoria'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleUrlProbe(prop.id, prop.baseUrl)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.35rem',
                            padding: '0.5rem 0.7rem',
                            borderRadius: '8px',
                            border: '1px solid var(--border-strong)',
                            background: 'var(--bg-surface)',
                            color: 'var(--text-secondary)',
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                          }}
                        >
                          <Zap size={13} />
                          URL Probe
                        </button>
                        {activeRun && activeRun.dispatch_status === 'failed' && (
                          <button
                            type="button"
                            onClick={() => void handleRetryDispatch(activeRun.id)}
                            style={{ padding: '0.45rem 0.65rem', borderRadius: '8px', border: '1px solid rgba(251,191,36,0.4)', background: 'rgba(251,191,36,0.14)', color: '#fde68a', fontSize: '0.75rem', cursor: 'pointer' }}
                          >
                            Reenviar Dispatch
                          </button>
                        )}
                        {activeRun && (
                          <button
                            type="button"
                            onClick={() => void handleCancelRun(activeRun.id)}
                            style={{ padding: '0.45rem 0.65rem', borderRadius: '8px', border: '1px solid rgba(248,113,113,0.4)', background: 'rgba(248,113,113,0.12)', color: 'var(--color-danger)', fontSize: '0.75rem', cursor: 'pointer' }}
                          >
                            Cancelar
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {tab === 'audit' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {recommendations.length > 0 && (
            <div style={cardStyle}>
              <h2 style={{ fontSize: '1.05rem', margin: '0 0 0.8rem 0' }}>Prioridades Agrupadas por Causa-Raiz</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.75rem' }}>
                {recommendations.slice(0, 6).map((rec) => (
                  <div key={rec.id} style={{ padding: '0.8rem', borderRadius: '8px', background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{rec.title}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--accent-primary)', marginTop: '0.2rem' }}>
                      {rec.affected_urls_count} URL(s) · Impacto: {rec.impact} · Esforço: {rec.effort}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>{rec.proposed_fix}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={cardStyle}>
            <h2 style={{ fontSize: '1.05rem', margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AlertTriangle size={17} color="#b45309" />
              Ocorrências Auditadas {selectedRunId ? `(Run #${selectedRunId})` : ''}
            </h2>
            {occurrences.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>Nenhuma ocorrência registrada para a execução selecionada.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {occurrences.map((occ) => (
                  <div key={occ.id} style={{ padding: '0.9rem', borderRadius: '8px', background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: '280px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
                        <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', padding: '0.15rem 0.45rem', borderRadius: '4px', background: occ.classification === 'error' ? 'rgba(248,113,113,0.18)' : occ.classification === 'warning' ? 'rgba(251,191,36,0.18)' : 'rgba(56,189,248,0.18)', color: occ.classification === 'error' ? 'var(--color-danger)' : occ.classification === 'warning' ? '#fde68a' : '#bae6fd' }}>
                          {occ.classification}
                        </span>
                        <span>{occ.title}</span>
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                        {occ.normalized_url || 'Propriedade'} · Encontrado: <code>{occ.found_value}</code> · Esperado: <code>{occ.expected_value}</code>
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.3rem' }}>{occ.why_it_matters}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const run = recentRuns.find((r) => r.id === selectedRunId);
                        if (run) void handleCreateTaskFromOcc(occ, run.property_id);
                      }}
                      style={{ alignSelf: 'center', padding: '0.45rem 0.75rem', borderRadius: '6px', border: '1px solid var(--border-strong)', background: 'var(--bg-surface)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.8rem' }}
                    >
                      Enviar p/ Action Center
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'pages' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {pageDetail && (
            <div style={cardStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <h3 style={{ margin: 0, fontSize: '1rem' }}>Page Inspector — {pageDetail.snapshot.normalized_url}</h3>
                <button type="button" onClick={() => setPageDetail(null)} style={{ border: 'none', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer' }}>
                  Fechar
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                <div><strong>HTTP Status:</strong> {pageDetail.snapshot.http_status}</div>
                <div><strong>Title:</strong> {pageDetail.snapshot.title || '—'}</div>
                <div><strong>Canonical:</strong> {pageDetail.snapshot.canonical_url || '—'}</div>
                <div><strong>X-Robots-Tag:</strong> {pageDetail.snapshot.x_robots_tag || '—'}</div>
                <div><strong>Meta Robots:</strong> {pageDetail.snapshot.meta_robots || '—'}</div>
                <div><strong>Palavras HTML / DOM:</strong> {pageDetail.snapshot.html_word_count} / {pageDetail.snapshot.dom_word_count ?? 'N/A'}</div>
                <div><strong>H1s:</strong> {(pageDetail.snapshot.h1_list_json || []).join(' | ') || 'Nenhum'}</div>
                <div><strong>Hreflangs:</strong> {(pageDetail.snapshot.hreflang_json || []).length}</div>
                <div><strong>JSON-LD Blocos:</strong> {(pageDetail.snapshot.jsonld_json || []).length}</div>
                <div><strong>Redirects:</strong> {(pageDetail.snapshot.redirect_chain_json || []).length}</div>
              </div>
            </div>
          )}

          <div style={cardStyle}>
            <h2 style={{ fontSize: '1.05rem', margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Layers size={17} color="var(--accent-primary)" />
              Páginas Rastreadas ({pages.length})
            </h2>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', textAlign: 'left' }}>
                    <th style={{ padding: '0.6rem' }}>URL</th>
                    <th style={{ padding: '0.6rem' }}>HTTP</th>
                    <th style={{ padding: '0.6rem' }}>Palavras HTML</th>
                    <th style={{ padding: '0.6rem' }}>Título</th>
                    <th style={{ padding: '0.6rem' }}>Inspecionar</th>
                  </tr>
                </thead>
                <tbody>
                  {pages.map((p) => (
                    <tr key={p.snapshot_id} style={{ borderBottom: '1px solid var(--bg-surface)' }}>
                      <td style={{ padding: '0.6rem', color: 'var(--text-primary)' }}>{p.normalized_url}</td>
                      <td style={{ padding: '0.6rem' }}>{p.http_status}</td>
                      <td style={{ padding: '0.6rem' }}>{p.html_word_count}</td>
                      <td style={{ padding: '0.6rem', color: 'var(--text-muted)' }}>{p.title || '—'}</td>
                      <td style={{ padding: '0.6rem' }}>
                        <button
                          type="button"
                          onClick={() => void handleInspectPage(p.page_id)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.3rem 0.6rem', borderRadius: '6px', border: '1px solid var(--border-strong)', background: 'var(--bg-surface)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.78rem' }}
                        >
                          <Eye size={12} />
                          Detalhes
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'actions' && (
        <div style={cardStyle}>
          <h2 style={{ fontSize: '1.05rem', margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldCheck size={17} color="var(--color-success)" />
            Action Center (Detected → Verified)
          </h2>
          {tasks.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>Nenhuma tarefa criada no Action Center.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {tasks.map((t) => (
                <div key={t.id} style={{ padding: '0.9rem', borderRadius: '8px', background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span>#{t.id} · {t.title}</span>
                      {t.verification_evidence_json?.verificationIncomplete && (
                        <span style={{ fontSize: '0.72rem', padding: '0.12rem 0.45rem', borderRadius: '4px', background: 'rgba(251,191,36,0.2)', color: '#fde68a' }}>
                          Cobertura Incompleta
                        </span>
                      )}
                      {t.verification_evidence_json?.reopenedRecurrence && (
                        <span style={{ fontSize: '0.72rem', padding: '0.12rem 0.45rem', borderRadius: '4px', background: 'rgba(248,113,113,0.2)', color: 'var(--color-danger)' }}>
                          Reincidente
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      {t.property_name} · Status: <strong>{t.status}</strong>
                      {t.github_issue_url && (
                        <> · <a href={t.github_issue_url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-primary)' }}>GitHub Issue <ExternalLink size={12} /></a></>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    {!t.github_issue_url && (
                      <button
                        type="button"
                        onClick={() => void handleOpenGithubIssue(t.id)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.35rem 0.65rem', borderRadius: '6px', border: '1px solid var(--border-strong)', background: 'var(--bg-surface)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.78rem' }}
                      >
                        <GitBranch size={12} />
                        Abrir GitHub Issue
                      </button>
                    )}
                    {(['planned', 'in_progress', 'fixed'] as const).map((st) => {
                      const allowedMap: Record<string, string[]> = {
                        detected: ['triaged', 'planned'],
                        triaged: ['planned', 'in_progress'],
                        planned: ['in_progress', 'triaged'],
                        in_progress: ['fixed', 'planned'],
                        fixed: ['in_progress'],
                        reopened: ['triaged', 'planned', 'in_progress'],
                        verified: [],
                      };
                      const canTransition = (allowedMap[t.status] || []).includes(st);
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={!canTransition}
                          onClick={() => void handleUpdateTaskStatus(t.id, st)}
                          style={{
                            padding: '0.35rem 0.65rem',
                            borderRadius: '6px',
                            border: '1px solid var(--border-strong)',
                            background: t.status === st ? 'rgba(56,189,248,0.2)' : 'var(--bg-surface)',
                            color: canTransition ? 'var(--text-primary)' : 'var(--text-muted)',
                            cursor: canTransition ? 'pointer' : 'not-allowed',
                            fontSize: '0.78rem',
                          }}
                        >
                          {st}
                        </button>
                      );
                    })}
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
            <FileText size={17} color="var(--accent-primary)" />
            Exportação de Relatórios
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '1rem' }}>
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
                  border: '1px solid var(--accent-primary-border)',
                  background: 'var(--accent-primary-bg)',
                  color: '#e0f2fe',
                  cursor: selectedRunId ? 'pointer' : 'not-allowed',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                }}
              >
                <Download size={14} />
                Exportar {fmt === 'html' ? 'HTML Imprimível' : fmt.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'geo' && <GeoVisibilityTab properties={properties} />}
      {tab === 'customers' && <CustomerAccessPanel />}

      <ConfirmActionDialog
        open={Boolean(probeDialog)}
        title="Inspecionar URL (URL Probe)"
        description="Informe uma URL pertencente à propriedade selecionada para verificar HTTP status, redirects e X-Robots-Tag."
        confirmLabel={probing ? 'Inspecionando...' : probeResult ? 'Testar Novamente' : 'Executar URL Probe'}
        cancelLabel={probeResult ? 'Fechar' : 'Cancelar'}
        loading={probing}
        onCancel={() => {
          if (!probing) {
            setProbeDialog(null);
            setProbeError(null);
            setProbeResult(null);
          }
        }}
        onConfirm={() => void submitUrlProbe()}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <label htmlFor="ys-seo-probe-url" style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.3rem' }}>
              URL para inspeção
            </label>
            <input
              id="ys-seo-probe-url"
              type="url"
              inputMode="url"
              value={probeDialog?.url || ''}
              onChange={(e) => {
                setProbeError(null);
                setProbeDialog((prev) => (prev ? { ...prev, url: e.target.value } : null));
              }}
              className="ys-input"
              required
            />
          </div>

          {probeError && (
            <div style={{ padding: '0.7rem 0.85rem', borderRadius: '8px', background: 'rgba(248, 113, 113, 0.14)', border: '1px solid rgba(248, 113, 113, 0.45)', color: '#fecaca', fontSize: '0.82rem' }}>
              <div style={{ fontWeight: 700 }}>{probeError.title}</div>
              {probeError.hint && <div style={{ marginTop: '0.25rem', color: 'var(--color-danger)' }}>{probeError.hint}</div>}
            </div>
          )}

          {probeResult && (
            <div style={{ padding: '0.75rem 0.9rem', borderRadius: '8px', background: 'rgba(52, 211, 153, 0.1)', border: '1px solid rgba(52, 211, 153, 0.35)', fontSize: '0.8rem', color: 'var(--text-primary)', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              <div><strong>HTTP Status:</strong> {probeResult.httpStatus}</div>
              <div style={{ wordBreak: 'break-all' }}><strong>URL Final:</strong> {probeResult.finalUrl}</div>
              <div><strong>Content-Type:</strong> {probeResult.contentType || '—'}</div>
              <div><strong>X-Robots-Tag:</strong> {probeResult.xRobotsTag || '—'}</div>
              <div><strong>Redirects:</strong> {probeResult.redirectChain.length}</div>
            </div>
          )}
        </div>
      </ConfirmActionDialog>
    </div>
  );
};

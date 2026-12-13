import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Play, RefreshCw, ShieldAlert } from 'lucide-react';

type Lang = 'pt' | 'en' | 'es';

type Project = { id: number; name: string; base_url: string; verification_status: string };
type Run = { id: number; status: string; pages_crawled: number; pages_failed: number; finished_at: string };
type Finding = { issue_code: string; classification: string; severity: string; title: string; affected_count: number };
type Recommendation = {
  issue_code: string;
  title: string;
  priority_score: number;
  affected_urls_count: number;
  remediation_guide: string;
  status: string;
};
type Entitlement = {
  planTier: string;
  maxProjects: number;
  monthlyAuditLimit: number;
  maxPagesPerAudit: number;
  auditsUsedCurrentPeriod: number;
};
type AuditRequest = {
  id: number;
  property_id: number;
  property_name: string;
  status: string;
  created_at: string;
};

const COPY: Record<
  Lang,
  {
    title: string;
    subtitle: string;
    loading: string;
    retry: string;
    notEnabledTitle: string;
    notEnabledBody: string;
    noProjects: string;
    selectProjectLabel: string;
    selectProjectOpt: string;
    selectRunLabel: string;
    selectRunOpt: string;
    requestAudit: string;
    requesting: string;
    quotaLabel: string;
    pendingRequestsTitle: string;
    executiveSummary: string;
    recommendationsTitle: string;
    findingsTitle: string;
    noFindings: string;
    pagesLabel: string;
    failuresLabel: string;
    occurrencesLabel: string;
    severities: Record<string, string>;
    requestStatuses: Record<string, string>;
    errors: Record<string, string>;
  }
> = {
  pt: {
    title: 'Search Intelligence',
    subtitle: 'Auditorias técnicas e histórico dos projetos contratados. Os resultados refletem observações do crawler, não garantias de posição no Google.',
    loading: 'Carregando workspace...',
    retry: 'Tentar novamente',
    notEnabledTitle: 'Produto não contratado ou indisponível',
    notEnabledBody: 'Sua empresa ainda não possui acesso ativo ao Search Intelligence. Solicite a habilitação pelo atendimento da Yesode.',
    noProjects: 'Nenhum projeto verificado e público disponível para sua empresa no momento.',
    selectProjectLabel: 'Projeto verificado',
    selectProjectOpt: 'Selecione um projeto',
    selectRunLabel: 'Auditoria concluída',
    selectRunOpt: 'Selecione uma auditoria',
    requestAudit: 'Solicitar nova auditoria',
    requesting: 'Enviando solicitação...',
    quotaLabel: 'Auditorias no período',
    pendingRequestsTitle: 'Solicitações recentes (fila distinta de auditorias concluídas)',
    executiveSummary: 'Resumo executivo da auditoria',
    recommendationsTitle: 'Recomendações priorizadas',
    findingsTitle: 'Achados técnicos agrupados',
    noFindings: 'Nenhum achado técnico registrado para esta auditoria.',
    pagesLabel: 'páginas',
    failuresLabel: 'falhas',
    occurrencesLabel: 'ocorrências',
    severities: { critical: 'Crítica', high: 'Alta', medium: 'Média', low: 'Baixa' },
    requestStatuses: { requested: 'Solicitada', queued: 'Na fila', running: 'Em execução', completed: 'Concluída', failed: 'Falhou', cancelled: 'Cancelada' },
    errors: {
      forbidden: 'Produto ainda não contratado ou permissão insuficiente.',
      unavailable: 'Workspace temporariamente indisponível.',
      quota_exceeded: 'Limite mensal de auditorias atingido para o plano atual.',
      active_request: 'Já existe uma solicitação em andamento para este projeto.',
      generic: 'Não foi possível carregar os dados do Search Intelligence.',
    },
  },
  en: {
    title: 'Search Intelligence',
    subtitle: 'Technical audits and history for contracted projects. Results reflect crawler observations, not Google ranking guarantees.',
    loading: 'Loading workspace...',
    retry: 'Try again',
    notEnabledTitle: 'Product not enabled or unavailable',
    notEnabledBody: 'Your organization does not have active access to Search Intelligence yet. Contact Yesode support to enable it.',
    noProjects: 'No verified public projects available for your organization yet.',
    selectProjectLabel: 'Verified project',
    selectProjectOpt: 'Select a project',
    selectRunLabel: 'Completed audit',
    selectRunOpt: 'Select an audit',
    requestAudit: 'Request new audit',
    requesting: 'Submitting request...',
    quotaLabel: 'Audits this period',
    pendingRequestsTitle: 'Recent audit requests (separate from completed runs)',
    executiveSummary: 'Audit executive summary',
    recommendationsTitle: 'Prioritized recommendations',
    findingsTitle: 'Grouped technical findings',
    noFindings: 'No technical findings recorded for this audit.',
    pagesLabel: 'pages',
    failuresLabel: 'failures',
    occurrencesLabel: 'occurrences',
    severities: { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' },
    requestStatuses: { requested: 'Requested', queued: 'Queued', running: 'Running', completed: 'Completed', failed: 'Failed', cancelled: 'Cancelled' },
    errors: {
      forbidden: 'Product not contracted yet or insufficient permission.',
      unavailable: 'Workspace temporarily unavailable.',
      quota_exceeded: 'Monthly audit quota reached for your current plan.',
      active_request: 'An audit request is already in progress for this project.',
      generic: 'Could not load Search Intelligence data.',
    },
  },
  es: {
    title: 'Search Intelligence',
    subtitle: 'Auditorías técnicas e historial de proyectos contratados. Los resultados reflejan observaciones del crawler, no garantías de posición en Google.',
    loading: 'Cargando workspace...',
    retry: 'Reintentar',
    notEnabledTitle: 'Producto no contratado o no disponible',
    notEnabledBody: 'Su empresa aún no tiene acceso activo a Search Intelligence. Solicite la habilitación con el equipo de Yesode.',
    noProjects: 'No hay proyectos verificados y públicos disponibles para su empresa.',
    selectProjectLabel: 'Proyecto verificado',
    selectProjectOpt: 'Seleccione un proyecto',
    selectRunLabel: 'Auditoría finalizada',
    selectRunOpt: 'Seleccione una auditoría',
    requestAudit: 'Solicitar nueva auditoría',
    requesting: 'Enviando solicitud...',
    quotaLabel: 'Auditorías en el período',
    pendingRequestsTitle: 'Solicitudes recientes (separadas de auditorías finalizadas)',
    executiveSummary: 'Resumen ejecutivo de la auditoría',
    recommendationsTitle: 'Recomendaciones priorizadas',
    findingsTitle: 'Hallazgos técnicos agrupados',
    noFindings: 'No se registraron hallazgos técnicos en esta auditoría.',
    pagesLabel: 'páginas',
    failuresLabel: 'fallos',
    occurrencesLabel: 'ocurrencias',
    severities: { critical: 'Crítica', high: 'Alta', medium: 'Media', low: 'Baja' },
    requestStatuses: { requested: 'Solicitada', queued: 'En cola', running: 'En ejecución', completed: 'Finalizada', failed: 'Falló', cancelled: 'Cancelada' },
    errors: {
      forbidden: 'Producto aún no contratado o permiso insuficiente.',
      unavailable: 'Workspace temporalmente no disponible.',
      quota_exceeded: 'Límite mensual de auditorías alcanzado para el plan actual.',
      active_request: 'Ya existe una solicitud en curso para este proyecto.',
      generic: 'No se pudieron cargar los datos de Search Intelligence.',
    },
  },
};

function detectLang(): Lang {
  if (typeof navigator === 'undefined') return 'pt';
  const raw = (navigator.language || 'pt').toLowerCase();
  if (raw.startsWith('es')) return 'es';
  if (raw.startsWith('en')) return 'en';
  return 'pt';
}

function formatLocalizedDate(value: string, lang: Lang): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const locale = lang === 'en' ? 'en-US' : lang === 'es' ? 'es-ES' : 'pt-BR';
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function SearchWorkspace() {
  const lang = detectLang();
  const t = COPY[lang];

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState(0);
  const [runs, setRuns] = useState<Run[]>([]);
  const [runId, setRunId] = useState(0);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [entitlement, setEntitlement] = useState<Entitlement | null>(null);
  const [requests, setRequests] = useState<AuditRequest[]>([]);
  const [error, setError] = useState('');
  const [notEnabled, setNotEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [requestFeedback, setRequestFeedback] = useState('');

  const loadWorkspace = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    setNotEnabled(false);
    try {
      const [projRes, entRes] = await Promise.all([
        fetch('/api/portal?resource=search-intelligence&action=projects', { signal }),
        fetch('/api/portal?resource=search-intelligence&action=entitlement', { signal }),
      ]);
      if (projRes.status === 403 || projRes.status === 503) {
        setNotEnabled(true);
        setError(projRes.status === 403 ? t.errors.forbidden : t.errors.unavailable);
        return;
      }
      if (!projRes.ok) {
        throw new Error(t.errors.generic);
      }
      const projData = await projRes.json();
      setProjects(Array.isArray(projData.items) ? projData.items : []);
      if (entRes.ok) {
        const entData = await entRes.json();
        setEntitlement(entData.entitlement || null);
        setRequests(Array.isArray(entData.requests) ? entData.requests : []);
      }
    } catch (e) {
      if (!signal?.aborted) {
        setError(e instanceof Error ? e.message : t.errors.generic);
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [t.errors.forbidden, t.errors.generic, t.errors.unavailable]);

  useEffect(() => {
    const controller = new AbortController();
    void loadWorkspace(controller.signal);
    return () => controller.abort();
  }, [loadWorkspace]);

  useEffect(() => {
    if (!projectId) return;
    const controller = new AbortController();
    fetch(`/api/portal?resource=search-intelligence&action=runs&id=${projectId}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(t.errors.generic);
        return res.json();
      })
      .then((data) => {
        if (!controller.signal.aborted) setRuns(Array.isArray(data.items) ? data.items : []);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e instanceof Error ? e.message : t.errors.generic);
      });
    return () => controller.abort();
  }, [projectId, t.errors.generic]);

  useEffect(() => {
    if (!runId) return;
    const controller = new AbortController();
    Promise.all([
      fetch(`/api/portal?resource=search-intelligence&action=findings&id=${runId}`, { signal: controller.signal }),
      fetch(`/api/portal?resource=search-intelligence&action=recommendations&id=${runId}`, { signal: controller.signal }),
    ])
      .then(async ([findRes, recRes]) => {
        if (!findRes.ok) throw new Error(t.errors.generic);
        const findData = await findRes.json();
        const recData = recRes.ok ? await recRes.json() : { items: [] };
        if (!controller.signal.aborted) {
          setFindings(Array.isArray(findData.items) ? findData.items : []);
          setRecommendations(Array.isArray(recData.items) ? recData.items : []);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e instanceof Error ? e.message : t.errors.generic);
      });
    return () => controller.abort();
  }, [runId, t.errors.generic]);

  const handleRequestAudit = async () => {
    if (!projectId) return;
    setRequesting(true);
    setRequestFeedback('');
    setError('');
    try {
      const res = await fetch('/api/portal?resource=search-intelligence&action=request-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propertyId: projectId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const code = String(data?.error || 'generic');
        setError(t.errors[code] || t.errors.generic);
        return;
      }
      setRequestFeedback(t.requestStatuses.requested);
      await loadWorkspace();
    } catch {
      setError(t.errors.generic);
    } finally {
      setRequesting(false);
    }
  };

  const selectedRun = runs.find((r) => Number(r.id) === Number(runId)) || null;
  const errorCount = findings.filter((f) => f.classification === 'error').reduce((acc, f) => acc + Number(f.affected_count || 0), 0);
  const warningCount = findings.filter((f) => f.classification === 'warning').reduce((acc, f) => acc + Number(f.affected_count || 0), 0);

  return (
    <section className="space-y-6" aria-labelledby="search-workspace-title">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 id="search-workspace-title" className="text-2xl font-semibold text-brand-ink">
            {t.title}
          </h1>
          <p className="text-sm text-brand-muted mt-1">{t.subtitle}</p>
        </div>
        {entitlement && !notEnabled && (
          <div className="rounded-lg border border-brand-border bg-brand-surface px-3.5 py-2 text-xs text-brand-ink shrink-0">
            <span className="font-semibold uppercase tracking-wide">{entitlement.planTier}</span>
            <span className="mx-2 text-brand-muted">·</span>
            <span>
              {t.quotaLabel}: <strong>{entitlement.auditsUsedCurrentPeriod}</strong>/{entitlement.monthlyAuditLimit}
            </span>
          </div>
        )}
      </div>

      {loading && (
        <p role="status" className="text-sm text-brand-muted">
          {t.loading}
        </p>
      )}

      {notEnabled && !loading && (
        <div role="status" className="rounded-xl border border-brand-border bg-brand-surface p-6 space-y-2">
          <div className="flex items-center gap-2 text-brand-ink font-semibold">
            <ShieldAlert className="w-5 h-5 text-brand-accent" />
            <h2>{t.notEnabledTitle}</h2>
          </div>
          <p className="text-sm text-brand-muted">{t.notEnabledBody}</p>
        </div>
      )}

      {error && !notEnabled && (
        <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadWorkspace()}
            className="inline-flex items-center gap-1.5 rounded-md border border-brand-border bg-brand-surface px-3 py-1.5 text-xs font-medium text-brand-ink hover:bg-brand-sand"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {t.retry}
          </button>
        </div>
      )}

      {requestFeedback && (
        <div role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{requestFeedback}</span>
        </div>
      )}

      {!loading && !notEnabled && !error && projects.length === 0 && (
        <p className="text-sm text-brand-muted">{t.noProjects}</p>
      )}

      {!notEnabled && projects.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block space-y-1.5 text-sm font-medium text-brand-ink">
            <span>{t.selectProjectLabel}</span>
            <select
              className="block w-full rounded-lg border border-brand-border bg-brand-surface p-3 text-sm text-brand-ink"
              value={projectId}
              onChange={(e) => {
                setProjectId(Number(e.target.value));
                setRunId(0);
                setRuns([]);
                setFindings([]);
                setRecommendations([]);
                setError('');
              }}
            >
              <option value={0}>{t.selectProjectOpt}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.base_url}
                </option>
              ))}
            </select>
          </label>

          {projectId > 0 && (
            <div className="flex flex-col justify-end gap-2">
              <label className="block space-y-1.5 text-sm font-medium text-brand-ink">
                <span>{t.selectRunLabel}</span>
                <select
                  className="block w-full rounded-lg border border-brand-border bg-brand-surface p-3 text-sm text-brand-ink"
                  value={runId}
                  onChange={(e) => {
                    setRunId(Number(e.target.value));
                    setFindings([]);
                    setRecommendations([]);
                    setError('');
                  }}
                >
                  <option value={0}>{t.selectRunOpt}</option>
                  {runs.map((r) => (
                    <option key={r.id} value={r.id}>
                      #{r.id} · {formatLocalizedDate(r.finished_at, lang)} · {r.pages_crawled} {t.pagesLabel} · {r.pages_failed} {t.failuresLabel}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                disabled={requesting}
                onClick={() => void handleRequestAudit()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-accent px-4 py-2.5 text-sm font-medium text-brand-on-accent hover:opacity-90 disabled:opacity-60"
              >
                <Play className="w-4 h-4" />
                {requesting ? t.requesting : t.requestAudit}
              </button>
            </div>
          )}
        </div>
      )}

      {!notEnabled && requests.length > 0 && (
        <div className="rounded-xl border border-brand-border bg-brand-surface p-4 space-y-2">
          <h2 className="text-sm font-semibold text-brand-ink">{t.pendingRequestsTitle}</h2>
          <ul className="space-y-1.5 text-xs text-brand-muted">
            {requests.slice(0, 5).map((req) => (
              <li key={req.id} className="flex items-center justify-between gap-2">
                <span>
                  #{req.id} · {req.property_name} · {formatLocalizedDate(req.created_at, lang)}
                </span>
                <span className="font-semibold text-brand-ink">
                  {t.requestStatuses[req.status] || req.status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {runId > 0 && selectedRun && (
        <div className="space-y-6">
          <div className="rounded-xl border border-brand-border bg-brand-surface p-4">
            <h2 className="text-base font-semibold text-brand-ink mb-3">{t.executiveSummary}</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <div className="rounded-lg border border-brand-border p-3">
                <div className="text-xs text-brand-muted">{t.pagesLabel}</div>
                <div className="text-xl font-bold text-brand-ink">{selectedRun.pages_crawled}</div>
              </div>
              <div className="rounded-lg border border-brand-border p-3">
                <div className="text-xs text-brand-muted">{t.failuresLabel}</div>
                <div className="text-xl font-bold text-brand-ink">{selectedRun.pages_failed}</div>
              </div>
              <div className="rounded-lg border border-brand-border p-3">
                <div className="text-xs text-brand-muted">Errors</div>
                <div className="text-xl font-bold text-rose-600">{errorCount}</div>
              </div>
              <div className="rounded-lg border border-brand-border p-3">
                <div className="text-xs text-brand-muted">Warnings</div>
                <div className="text-xl font-bold text-amber-600">{warningCount}</div>
              </div>
            </div>
          </div>

          {recommendations.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-lg font-semibold text-brand-ink">{t.recommendationsTitle}</h2>
              {recommendations.map((rec) => (
                <article key={rec.issue_code} className="rounded-lg border border-brand-border bg-brand-surface p-4 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-medium text-brand-ink">{rec.title}</h3>
                    <span className="text-xs text-brand-muted">
                      {rec.affected_urls_count} {t.occurrencesLabel}
                    </span>
                  </div>
                  <p className="text-sm text-brand-muted">{rec.remediation_guide}</p>
                </article>
              ))}
            </div>
          )}

          <div className="space-y-3">
            <h2 className="text-lg font-semibold text-brand-ink">{t.findingsTitle}</h2>
            {findings.length === 0 ? (
              <p className="text-sm text-brand-muted">{t.noFindings}</p>
            ) : (
              findings.map((f) => (
                <article
                  key={`${f.issue_code}:${f.classification}:${f.severity}`}
                  className="rounded-lg border border-brand-border bg-brand-surface p-4"
                >
                  <h3 className="font-medium text-brand-ink">{f.title}</h3>
                  <p className="text-sm text-brand-muted">
                    {t.severities[f.severity] || f.severity} · {f.classification} · {f.affected_count} {t.occurrencesLabel}
                  </p>
                </article>
              ))
            )}
          </div>
        </div>
      )}
    </section>
  );
}

import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getLocaleCode, normalizeLang, type SupportedLang } from '@yesode/shared/i18n/routes';
import { resolveMediaUrl } from '@yesode/shared/media';
import { getLabsAlternates, getLabsPath, LABS_BASE_URL } from '../../catalog/LabsPublicRoutes';
import {
  DiagnosticProgress,
  ErrorState,
  FindingCard,
  LabsShell,
  MetricCard,
  PrivacyNotice,
  StatusIndicator,
  type ProgressStepItem,
} from '../../ui/LabsPrimitives';
import type { PublicSearchReport } from '../domain/PublicSearchAudit';

type ReportTab = 'summary' | 'seo' | 'geo' | 'actions';

const COPY: Record<
  SupportedLang,
  {
    seoTitle: string;
    seoDesc: string;
    backLabs: string;
    heading: string;
    subtitle: string;
    urlLabel: string;
    analyzeBtn: string;
    analyzingBtn: string;
    privacy: string;
    unavailable: string;
    limit: string;
    genericError: string;
    tabs: Record<ReportTab, string>;
    geoNotice: string;
    methodologyNote: string;
    freeVsProTitle: string;
    leadTitle: string;
    leadSubtitle: string;
    leadName: string;
    leadEmail: string;
    leadCompany: string;
    leadConsent: string;
    leadSubmit: string;
    leadSuccess: string;
    leadError: string;
    progressLabels: [string, string, string, string];
  }
> = {
  pt: {
    seoTitle: 'Auditoria SEO e GEO Gratuita | Yesode Search Intelligence',
    seoDesc: 'Analise SEO técnico, indexabilidade e preparação GEO (IA) de qualquer site público gratuitamente, sem cadastro.',
    backLabs: 'Voltar ao Yesode Labs',
    heading: 'Search Intelligence — Auditoria SEO & GEO',
    subtitle: 'Descubra problemas técnicos de indexação, estrutura e preparação para mecanismos de IA em até 5 páginas públicas.',
    urlLabel: 'URL pública do site',
    analyzeBtn: 'Analisar site',
    analyzingBtn: 'Analisando...',
    privacy: 'Apenas páginas públicas são inspecionadas. Nenhuma credencial ou dado privado é coletado.',
    unavailable: 'Auditoria pública temporariamente indisponível.',
    limit: 'Limite de auditorias gratuitas atingido. Tente novamente mais tarde.',
    genericError: 'Não foi possível auditar esta URL. Verifique o endereço e tente novamente.',
    tabs: { summary: 'Resumo', seo: 'SEO Técnico', geo: 'GEO Readiness', actions: 'Prioridades' },
    geoNotice: 'GEO Readiness mede preparação estrutural do HTML/JSON-LD público. Não afirma presença efetiva em respostas do ChatGPT, Gemini ou Perplexity (AI Visibility).',
    methodologyNote: 'Pontuação própria Yesode (v1), baseada nas dimensões avaliadas. Não representa métrica oficial do Google.',
    freeVsProTitle: 'Diagnóstico gratuito vs. Auditoria profissional Yesode',
    leadTitle: 'Solicitar auditoria completa',
    leadSubtitle: 'Receba análise aprofundada, benchmark real de visibilidade em IAs e roadmap técnico priorizado.',
    leadName: 'Seu nome',
    leadEmail: 'E-mail corporativo',
    leadCompany: 'Empresa',
    leadConsent: 'Concordo com o contato comercial da Yesode sobre este diagnóstico.',
    leadSubmit: 'Solicitar auditoria completa',
    leadSuccess: 'Solicitação registrada com o ID do diagnóstico. Nossa equipe entrará em contato.',
    leadError: 'Não foi possível enviar a solicitação agora. Tente pelo contato em yesode.com.',
    progressLabels: [
      'Validando endereço e segurança SSRF',
      'Consultando robots.txt e até 5 páginas públicas',
      'Executando regras SEO e GEO Readiness',
      'Consolidando relatório explicável',
    ],
  },
  en: {
    seoTitle: 'Free SEO & GEO Audit | Yesode Search Intelligence',
    seoDesc: 'Analyze technical SEO, indexability and AI search readiness (GEO) for any public website without sign-up.',
    backLabs: 'Back to Yesode Labs',
    heading: 'Search Intelligence — SEO & GEO Audit',
    subtitle: 'Uncover technical indexation, structure and AI-readiness issues across up to 5 public pages.',
    urlLabel: 'Public website URL',
    analyzeBtn: 'Analyze website',
    analyzingBtn: 'Analyzing...',
    privacy: 'Only public pages are inspected. No credentials or private customer data are collected.',
    unavailable: 'Public search audit is temporarily unavailable.',
    limit: 'Free audit rate limit reached. Please try again later.',
    genericError: 'Could not audit this URL. Check the address and try again.',
    tabs: { summary: 'Summary', seo: 'Technical SEO', geo: 'GEO Readiness', actions: 'Priorities' },
    geoNotice: 'GEO Readiness measures structural HTML/JSON-LD readiness. It does not claim actual presence in ChatGPT, Gemini or Perplexity answers (AI Visibility).',
    methodologyNote: 'Yesode proprietary score (v1) across evaluated checks. Not an official search engine score.',
    freeVsProTitle: 'Free diagnostic vs. Yesode Professional Audit',
    leadTitle: 'Request full professional audit',
    leadSubtitle: 'Get deep crawling, real AI visibility benchmarking and a prioritized engineering roadmap.',
    leadName: 'Your name',
    leadEmail: 'Work email',
    leadCompany: 'Company',
    leadConsent: 'I agree to be contacted by Yesode regarding this diagnostic.',
    leadSubmit: 'Request full audit',
    leadSuccess: 'Request submitted with your diagnostic ID. Our team will reach out.',
    leadError: 'Could not submit request right now. Please contact us via yesode.com.',
    progressLabels: [
      'Validating URL & SSRF security',
      'Fetching robots.txt & up to 5 public pages',
      'Running deterministic SEO & GEO rules',
      'Building explainable report',
    ],
  },
  es: {
    seoTitle: 'Auditoría SEO y GEO Gratuita | Yesode Search Intelligence',
    seoDesc: 'Analiza SEO técnico, indexabilidad y preparación GEO (IA) de cualquier sitio público sin registro.',
    backLabs: 'Volver a Yesode Labs',
    heading: 'Search Intelligence — Auditoría SEO y GEO',
    subtitle: 'Detecta problemas técnicos de indexación, estructura y preparación para IA en hasta 5 páginas públicas.',
    urlLabel: 'URL pública del sitio',
    analyzeBtn: 'Analizar sitio',
    analyzingBtn: 'Analizando...',
    privacy: 'Solo se inspeccionan páginas públicas. No se recopilan credenciales ni datos privados.',
    unavailable: 'Auditoría pública temporalmente no disponible.',
    limit: 'Límite de auditorías gratuitas alcanzado. Inténtalo más tarde.',
    genericError: 'No se pudo auditar esta URL. Verifica la dirección e inténtalo de nuevo.',
    tabs: { summary: 'Resumen', seo: 'SEO Técnico', geo: 'GEO Readiness', actions: 'Prioridades' },
    geoNotice: 'GEO Readiness evalúa la preparación estructural del HTML/JSON-LD público. No afirma presencia real en respuestas de ChatGPT, Gemini o Perplexity.',
    methodologyNote: 'Puntuación propia Yesode (v1) sobre reglas evaluadas. No es una métrica oficial de buscadores.',
    freeVsProTitle: 'Diagnóstico gratuito vs. Auditoría profesional Yesode',
    leadTitle: 'Solicitar auditoría completa',
    leadSubtitle: 'Recibe análisis profundo, benchmark real en motores de IA y roadmap técnico priorizado.',
    leadName: 'Tu nombre',
    leadEmail: 'Correo corporativo',
    leadCompany: 'Empresa',
    leadConsent: 'Acepto ser contactado por Yesode sobre este diagnóstico.',
    leadSubmit: 'Solicitar auditoría completa',
    leadSuccess: 'Solicitud registrada con el ID del diagnóstico. Nuestro equipo se pondrá en contacto.',
    leadError: 'No se pudo enviar la solicitud ahora. Contáctanos en yesode.com.',
    progressLabels: [
      'Validando URL y seguridad SSRF',
      'Consultando robots.txt y hasta 5 páginas públicas',
      'Ejecutando reglas SEO y GEO Readiness',
      'Consolidando informe explicable',
    ],
  },
};

export function PublicSearchIntelligencePage() {
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);
  const copy = COPY[lang];

  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState<PublicSearchReport | null>(null);
  const [tab, setTab] = useState<ReportTab>('summary');

  const [leadName, setLeadName] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadCompany, setLeadCompany] = useState('');
  const [leadConsent, setLeadConsent] = useState(false);
  const [leadBusy, setLeadBusy] = useState(false);
  const [leadStatus, setLeadStatus] = useState<'idle' | 'ok' | 'err'>('idle');

  const progressSteps: ProgressStepItem[] = copy.progressLabels.map((label, idx) => ({
    id: `step-${idx}`,
    label,
    status: report ? 'done' : busy ? (idx === 0 ? 'done' : idx === 1 ? 'running' : 'pending') : 'pending',
  }));

  async function submitAudit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setReport(null);
    setLeadStatus('idle');
    try {
      const res = await fetch('/api/search-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
        signal: AbortSignal.timeout(45_000),
      });
      if (!res.ok) {
        setError(res.status === 429 ? copy.limit : res.status === 503 ? copy.unavailable : copy.genericError);
        return;
      }
      setReport((await res.json()) as PublicSearchReport);
    } catch {
      setError(copy.genericError);
    } finally {
      setBusy(false);
    }
  }

  async function submitLead(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!report || leadBusy) return;
    setLeadBusy(true);
    setLeadStatus('idle');
    try {
      const res = await fetch('/api/search-audit?action=contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          auditId: report.id,
          domain: report.finalUrl,
          name: leadName,
          email: leadEmail,
          company: leadCompany,
          consent: leadConsent,
          summary: report.findings.slice(0, 3).map((f) => f.id).join(', '),
        }),
      });
      setLeadStatus(res.ok ? 'ok' : 'err');
    } catch {
      setLeadStatus('err');
    } finally {
      setLeadBusy(false);
    }
  }

  const mapSeverityTone = (sev: string) =>
    sev === 'critical' || sev === 'high' ? 'danger' : sev === 'medium' ? 'warning' : 'info';

  return (
    <LabsShell
      lang={lang}
      seo={{
        title: copy.seoTitle,
        description: copy.seoDesc,
        canonicalUrl: LABS_BASE_URL + getLabsPath(lang, 'search-intelligence'),
        locale: getLocaleCode(lang),
        ogImage: resolveMediaUrl('labs/og-cover.webp'),
        alternates: getLabsAlternates('search-intelligence'),
      }}
    >
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">{copy.heading}</h1>
            <p className="mt-2 text-sm sm:text-base text-[var(--labs-text-secondary)]">{copy.subtitle}</p>
          </div>
          <Link to={getLabsPath(lang)} className="text-sm font-medium text-[var(--labs-link)] hover:underline">
            ← {copy.backLabs}
          </Link>
        </div>

        <section className="rounded-[var(--labs-radius-lg)] border border-[var(--labs-border)] bg-[var(--labs-surface)] p-6 space-y-4">
          <form onSubmit={submitAudit} className="flex flex-col sm:flex-row sm:items-end gap-3">
            <label className="flex flex-col gap-1.5 flex-1 text-sm font-medium" htmlFor="search-audit-url">
              <span>{copy.urlLabel}</span>
              <input
                id="search-audit-url"
                type="url"
                required
                maxLength={2048}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://empresa.com.br"
                className="w-full min-h-11 rounded-[var(--labs-radius-sm)] border border-[var(--labs-border)] bg-[var(--labs-background)] px-3.5 py-2 text-[var(--labs-text-primary)]"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 rounded-[var(--labs-radius-sm)] bg-[var(--labs-brand)] px-5 py-2 font-semibold text-[#000022] hover:opacity-90 disabled:opacity-50"
            >
              {busy ? copy.analyzingBtn : copy.analyzeBtn}
            </button>
          </form>
          <PrivacyNotice text={copy.privacy} />
        </section>

        {busy && <DiagnosticProgress steps={progressSteps} />}
        {error && <ErrorState message={error} />}

        {report && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <MetricCard
                label="Score (v1)"
                value={report.scores.overall !== null ? `${report.scores.overall}%` : '—'}
                hint={`${report.scores.coveragePct}% coverage`}
              />
              <MetricCard label="SEO" value={`${report.scores.seoTechnical}%`} />
              <MetricCard label="Indexability" value={`${report.scores.indexability}%`} />
              <MetricCard label="GEO Readiness" value={`${report.scores.geoReadiness}%`} />
            </div>

            <p className="text-xs text-[var(--labs-text-secondary)]">
              {copy.methodologyNote} · {report.pagesAnalyzed} pages · {report.checkedAt}
            </p>

            <div role="tablist" className="flex flex-wrap gap-2 border-b border-[var(--labs-border)] pb-3">
              {(['summary', 'seo', 'geo', 'actions'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => setTab(t)}
                  className={`rounded-[var(--labs-radius-sm)] px-3.5 py-1.5 text-sm font-semibold ${
                    tab === t
                      ? 'bg-[var(--labs-brand)] text-[#000022]'
                      : 'text-[var(--labs-text-secondary)] hover:text-[var(--labs-text-primary)]'
                  }`}
                >
                  {copy.tabs[t]}
                </button>
              ))}
            </div>

            {tab === 'geo' && (
              <div className="space-y-4">
                <PrivacyNotice text={copy.geoNotice} />
                <div className="grid gap-3 sm:grid-cols-2">
                  {report.geoReadiness.map((chk) => (
                    <div
                      key={chk.id}
                      className="flex items-center justify-between rounded-[var(--labs-radius-sm)] border border-[var(--labs-border)] bg-[var(--labs-surface)] p-4"
                    >
                      <span className="text-sm font-medium">{chk.id.replace(/_/g, ' ')}</span>
                      <StatusIndicator
                        tone={chk.informational ? 'info' : chk.passed ? 'success' : 'warning'}
                        label={chk.informational ? (chk.passed ? 'Present' : 'Optional') : chk.passed ? 'OK' : 'Missing'}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(tab === 'summary' || tab === 'seo' || tab === 'actions') && (
              <div className="space-y-3">
                {report.findings
                  .filter((f) => (tab === 'seo' ? f.category === 'seo' || f.category === 'indexability' : true))
                  .map((f) => (
                    <FindingCard
                      key={f.id}
                      title={f.title}
                      severityLabel={f.severity.toUpperCase()}
                      tone={mapSeverityTone(f.severity)}
                      explanation={f.explanation}
                      recommendation={f.recommendation}
                      affectedUrls={f.affectedUrls}
                    />
                  ))}
              </div>
            )}

            <section className="rounded-[var(--labs-radius-lg)] border border-[var(--labs-border)] bg-[var(--labs-surface)] p-6 space-y-4">
              <div>
                <h2 className="text-lg font-semibold">{copy.leadTitle}</h2>
                <p className="text-sm text-[var(--labs-text-secondary)]">{copy.leadSubtitle}</p>
              </div>
              <form onSubmit={submitLead} className="grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  placeholder={copy.leadName}
                  value={leadName}
                  onChange={(e) => setLeadName(e.target.value)}
                  className="rounded-[var(--labs-radius-sm)] border border-[var(--labs-border)] bg-[var(--labs-background)] px-3 py-2 text-sm"
                />
                <input
                  type="email"
                  required
                  placeholder={copy.leadEmail}
                  value={leadEmail}
                  onChange={(e) => setLeadEmail(e.target.value)}
                  className="rounded-[var(--labs-radius-sm)] border border-[var(--labs-border)] bg-[var(--labs-background)] px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder={copy.leadCompany}
                  value={leadCompany}
                  onChange={(e) => setLeadCompany(e.target.value)}
                  className="rounded-[var(--labs-radius-sm)] border border-[var(--labs-border)] bg-[var(--labs-background)] px-3 py-2 text-sm"
                />
                <label className="sm:col-span-3 inline-flex items-center gap-2 text-xs text-[var(--labs-text-secondary)]">
                  <input
                    type="checkbox"
                    required
                    checked={leadConsent}
                    onChange={(e) => setLeadConsent(e.target.checked)}
                  />
                  <span>{copy.leadConsent}</span>
                </label>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={leadBusy}
                    className="rounded-[var(--labs-radius-sm)] bg-[var(--labs-brand)] px-4 py-2 text-sm font-semibold text-[#000022] disabled:opacity-50"
                  >
                    {copy.leadSubmit}
                  </button>
                </div>
              </form>
              {leadStatus === 'ok' && <StatusIndicator tone="success" label={copy.leadSuccess} />}
              {leadStatus === 'err' && <ErrorState message={copy.leadError} />}
            </section>
          </div>
        )}
      </div>
    </LabsShell>
  );
}

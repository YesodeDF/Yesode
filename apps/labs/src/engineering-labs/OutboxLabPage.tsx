import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Layers, Play, RotateCcw } from 'lucide-react';
import { Footer, HeaderShell, SeoHead } from '@yesode/shared/ui';
import { getLocaleCode, normalizeLang, type SupportedLang } from '@yesode/shared/i18n/routes';
import { resolveMediaUrl } from '@yesode/shared/media';

const COPY: Record<
  SupportedLang,
  {
    title: string;
    description: string;
    badge: string;
    h1: string;
    subtitle: string;
    syntheticNote: string;
    modeUnsafe: string;
    modeUow: string;
    runCrash: string;
    runHealthy: string;
    reset: string;
  }
> = {
  pt: {
    title: 'Laboratório de Unit of Work & Transactional Outbox | Yesode Labs',
    description:
      'Simulação interativa de consistência transacional: falha parcial sem Unit of Work vs. rollback atômico com Outbox Pattern.',
    badge: 'Simulação Didática · Dados Sintéticos no Navegador',
    h1: 'Laboratório de Unit of Work e Transactional Outbox',
    subtitle:
      'Compare o efeito de uma falha na segunda escrita sem transação versus atomicidade com Unit of Work + Outbox.',
    syntheticNote:
      'Estado simulado localmente no navegador para ilustrar invariantes financeiros e consistência eventual.',
    modeUnsafe: 'Sem Transação (Risco de Estado Parcial)',
    modeUow: 'Com UnitOfWork + Outbox (Atômico)',
    runCrash: 'Executar com Falha na Etapa 2',
    runHealthy: 'Executar Fluxo Completo',
    reset: 'Reiniciar',
  },
  en: {
    title: 'Unit of Work & Transactional Outbox Lab | Yesode Labs',
    description:
      'Interactive simulation of transactional consistency: partial write failure vs. atomic rollback with the Outbox Pattern.',
    badge: 'Didactic Simulation · Synthetic Browser Data',
    h1: 'Unit of Work & Transactional Outbox Lab',
    subtitle:
      'Compare a partial failure on the second write without a transaction against atomic Unit of Work + Outbox guarantees.',
    syntheticNote:
      'Simulated locally in your browser to illustrate financial invariants and eventual consistency.',
    modeUnsafe: 'Without Transaction (Partial State Risk)',
    modeUow: 'With UnitOfWork + Outbox (Atomic)',
    runCrash: 'Run with Step 2 Failure',
    runHealthy: 'Run Healthy Flow',
    reset: 'Reset',
  },
  es: {
    title: 'Laboratorio de Unit of Work y Transactional Outbox | Yesode Labs',
    description:
      'Simulación interactiva de consistencia transaccional: falla parcial vs. rollback atómico con Outbox Pattern.',
    badge: 'Simulación Didáctica · Datos Sintéticos en Navegador',
    h1: 'Laboratorio de Unit of Work y Transactional Outbox',
    subtitle:
      'Compare el impacto de una falla en la segunda escritura sin transacción frente a la atomicidad de Unit of Work + Outbox.',
    syntheticNote:
      'Simulado localmente en su navegador para ilustrar invariantes financieras y consistencia eventual.',
    modeUnsafe: 'Sin Transacción (Riesgo de Estado Parcial)',
    modeUow: 'Con UnitOfWork + Outbox (Atómico)',
    runCrash: 'Ejecutar con Falla en Paso 2',
    runHealthy: 'Ejecutar Flujo Completo',
    reset: 'Reiniciar',
  },
};

export const OutboxLabPage: React.FC = () => {
  const { lang: rawLang } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);
  const copy = COPY[lang];

  const [useUow, setUseUow] = useState(true);
  const [receivableStatus, setReceivableStatus] = useState<'invoiced' | 'paid'>('invoiced');
  const [auditCount, setAuditCount] = useState(0);
  const [outboxCount, setOutboxCount] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [corrupted, setCorrupted] = useState(false);

  const runSimulation = (failStep2: boolean) => {
    setCorrupted(false);
    if (!failStep2) {
      setReceivableStatus('paid');
      setAuditCount((c) => c + 1);
      setOutboxCount((c) => c + 1);
      setMessage('COMMIT OK: receivable=paid, audit_log+1, outbox_event+1.');
      return;
    }

    if (useUow) {
      // Atomic rollback: nothing persisted
      setMessage(
        'ROLLBACK OK: Step 2 failed — receivable stayed "invoiced", zero orphan audit/outbox rows.',
      );
    } else {
      // Partial failure: receivable mutated without audit/outbox!
      setReceivableStatus('paid');
      setCorrupted(true);
      setMessage(
        'PARTIAL WRITE BUG: receivable became "paid" even though Step 2 failed (audit & outbox lost)!',
      );
    }
  };

  const reset = () => {
    setReceivableStatus('invoiced');
    setAuditCount(0);
    setOutboxCount(0);
    setMessage(null);
    setCorrupted(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <SeoHead
        title={copy.title}
        description={copy.description}
        canonicalUrl={`https://labs.yesode.com/${lang}/outbox`}
        lang={lang}
        locale={getLocaleCode(lang)}
        ogImage={resolveMediaUrl('labs/og-cover.webp')}
        alternates={[
          { hreflang: 'pt-BR', href: 'https://labs.yesode.com/pt/outbox' },
          { hreflang: 'pt', href: 'https://labs.yesode.com/pt/outbox' },
          { hreflang: 'en', href: 'https://labs.yesode.com/en/outbox' },
          { hreflang: 'es', href: 'https://labs.yesode.com/es/outbox' },
          { hreflang: 'x-default', href: 'https://labs.yesode.com/pt/outbox' },
        ]}
      />
      <HeaderShell surface="labs" logoTo={`/${lang}`} logoTitle="Yesode Labs" />

      <main id="main" className="flex-1 pt-28 pb-16 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto w-full">
        <Link to={`/${lang}`} className="text-sm font-medium text-[var(--accent-gold)] hover:underline">
          ← Yesode Labs
        </Link>

        <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-1 text-xs font-semibold text-[var(--accent-gold)]">
          <Layers className="w-3.5 h-3.5" />
          {copy.badge}
        </div>

        <h1 className="mt-3 text-3xl sm:text-4xl font-bold tracking-tight">{copy.h1}</h1>
        <p className="mt-2 text-[var(--text-secondary)] max-w-3xl">{copy.subtitle}</p>
        <p className="mt-1 text-xs text-[var(--text-muted)]">{copy.syntheticNote}</p>

        <div className="mt-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5">
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setUseUow(true)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold border cursor-pointer ${
                useUow
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {copy.modeUow}
            </button>
            <button
              type="button"
              onClick={() => setUseUow(false)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold border cursor-pointer ${
                !useUow
                  ? 'border-rose-400/50 bg-rose-500/15 text-rose-300'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {copy.modeUnsafe}
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => runSimulation(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-600 text-white text-sm font-semibold cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4" />
              {copy.runCrash}
            </button>
            <button
              type="button"
              onClick={() => runSimulation(false)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sky-600 text-white text-sm font-semibold cursor-pointer"
            >
              <Play className="w-4 h-4" />
              {copy.runHealthy}
            </button>
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-2 px-3 py-2.5 rounded-lg border border-[var(--border-subtle)] text-sm text-[var(--text-muted)] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              {copy.reset}
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-4">
              <div className="text-xs text-[var(--text-muted)]">Receivable Status</div>
              <div className={`mt-1 text-xl font-bold ${corrupted ? 'text-rose-400' : 'text-sky-300'}`}>
                {receivableStatus}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-4">
              <div className="text-xs text-[var(--text-muted)]">Audit Log Rows</div>
              <div className="mt-1 text-xl font-bold">{auditCount}</div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-4">
              <div className="text-xs text-[var(--text-muted)]">Outbox Events</div>
              <div className="mt-1 text-xl font-bold">{outboxCount}</div>
            </div>
          </div>

          {message && (
            <div
              className={`mt-4 flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
                corrupted
                  ? 'border-rose-400/50 bg-rose-500/15 text-rose-200'
                  : 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
              }`}
            >
              {corrupted ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{message}</span>
            </div>
          )}
        </div>
      </main>

      <Footer surface="labs" />
    </div>
  );
};

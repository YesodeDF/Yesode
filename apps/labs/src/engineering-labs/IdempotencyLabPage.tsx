import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Play, RotateCcw, ShieldCheck } from 'lucide-react';
import { Footer, HeaderShell, SeoHead } from '@yesode/shared/ui';
import { getLocaleCode, normalizeLang, type SupportedLang } from '@yesode/shared/i18n/routes';
import { resolveMediaUrl } from '@yesode/shared/media';

interface WebhookEventLog {
  id: number;
  key: string;
  attempt: number;
  outcome: 'processed' | 'deduplicated' | 'duplicate_charge' | 'dlq';
  detail: string;
}

const COPY: Record<
  SupportedLang,
  {
    title: string;
    description: string;
    badge: string;
    h1: string;
    subtitle: string;
    syntheticNote: string;
    modeOff: string;
    modeOn: string;
    sendBurst: string;
    sendTransient: string;
    reset: string;
    ledgerLabel: string;
    dlqLabel: string;
  }
> = {
  pt: {
    title: 'Laboratório de Idempotência e Webhooks Resilientes | Yesode Labs',
    description:
      'Simulação interativa de webhooks duplicados, Idempotency-Key, retry com backoff exponencial e Dead-Letter Queue (dados sintéticos no navegador).',
    badge: 'Simulação Didática · Dados Sintéticos no Navegador',
    h1: 'Laboratório de Idempotência e Webhooks Resilientes',
    subtitle:
      'Veja na prática como uma chave de idempotência + backoff exponencial evita cobranças duplicadas e perda de eventos em integrações ERP/Pagamentos.',
    syntheticNote:
      'Todos os eventos e saldos abaixo são simulados localmente no seu navegador para fins de demonstração arquitetural.',
    modeOff: 'Sem Idempotency-Key (Risco de Duplicidade)',
    modeOn: 'Com Idempotency-Key + Backoff (Seguro)',
    sendBurst: 'Disparar 3 Webhooks Duplicados',
    sendTransient: 'Simular Falha 503 → Backoff → DLQ',
    reset: 'Reiniciar',
    ledgerLabel: 'Saldo Liquidado no Ledger (Esperado: R$ 1.000)',
    dlqLabel: 'Dead-Letter Queue (DLQ)',
  },
  en: {
    title: 'Idempotency & Resilient Webhook Lab | Yesode Labs',
    description:
      'Interactive browser simulation of duplicate webhooks, Idempotency-Key, exponential backoff retries, and Dead-Letter Queues.',
    badge: 'Didactic Simulation · Synthetic Browser Data',
    h1: 'Idempotency & Resilient Webhook Lab',
    subtitle:
      'See how an Idempotency-Key and exponential backoff prevent double charges and dropped events across ERP and payment integrations.',
    syntheticNote:
      'All events and ledger balances below are simulated locally in your browser for architectural demonstration.',
    modeOff: 'Without Idempotency-Key (Duplicate Risk)',
    modeOn: 'With Idempotency-Key + Backoff (Safe)',
    sendBurst: 'Send 3 Duplicate Webhooks',
    sendTransient: 'Simulate 503 Failure → Backoff → DLQ',
    reset: 'Reset',
    ledgerLabel: 'Settled Ledger Balance (Expected: $1,000)',
    dlqLabel: 'Dead-Letter Queue (DLQ)',
  },
  es: {
    title: 'Laboratorio de Idempotencia y Webhooks Resilientes | Yesode Labs',
    description:
      'Simulación interactiva en navegador de webhooks duplicados, Idempotency-Key, reintentos con backoff exponencial y Dead-Letter Queue.',
    badge: 'Simulación Didáctica · Datos Sintéticos en Navegador',
    h1: 'Laboratorio de Idempotencia y Webhooks Resilientes',
    subtitle:
      'Observe cómo una clave de idempotencia y backoff exponencial evitan cobros duplicados y pérdida de eventos en integraciones ERP/Pagos.',
    syntheticNote:
      'Todos los eventos y saldos son simulados localmente en su navegador con fines de demostración arquitectónica.',
    modeOff: 'Sin Idempotency-Key (Riesgo de Duplicidad)',
    modeOn: 'Con Idempotency-Key + Backoff (Seguro)',
    sendBurst: 'Enviar 3 Webhooks Duplicados',
    sendTransient: 'Simular Falla 503 → Backoff → DLQ',
    reset: 'Reiniciar',
    ledgerLabel: 'Saldo Liquidado en Ledger (Esperado: $1,000)',
    dlqLabel: 'Dead-Letter Queue (DLQ)',
  },
};

export const IdempotencyLabPage: React.FC = () => {
  const { lang: rawLang } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);
  const copy = COPY[lang];

  const [idempotencyEnabled, setIdempotencyEnabled] = useState(true);
  const [ledgerAmount, setLedgerAmount] = useState(0);
  const [seenKeys, setSeenKeys] = useState<string[]>([]);
  const [dlqCount, setDlqCount] = useState(0);
  const [logs, setLogs] = useState<WebhookEventLog[]>([]);

  const handleSendBurst = () => {
    const sharedKey = 'evt_pay_98412';
    const nextLogs: WebhookEventLog[] = [];
    let nextAmount = ledgerAmount;
    const nextKeys = new Set(seenKeys);

    for (let i = 1; i <= 3; i++) {
      if (idempotencyEnabled) {
        if (nextKeys.has(sharedKey)) {
          nextLogs.push({
            id: Date.now() + i,
            key: sharedKey,
            attempt: i,
            outcome: 'deduplicated',
            detail: `HTTP 200 (Idempotent hit) — ignored duplicate attempt #${i}`,
          });
        } else {
          nextKeys.add(sharedKey);
          nextAmount += 1000;
          nextLogs.push({
            id: Date.now() + i,
            key: sharedKey,
            attempt: i,
            outcome: 'processed',
            detail: 'HTTP 201 — settled +1,000 once and locked Idempotency-Key',
          });
        }
      } else {
        nextAmount += 1000;
        nextLogs.push({
          id: Date.now() + i,
          key: sharedKey,
          attempt: i,
          outcome: i === 1 ? 'processed' : 'duplicate_charge',
          detail:
            i === 1
              ? 'HTTP 201 — settled +1,000'
              : `HTTP 201 — DUPLICATE CHARGE (+1,000) on attempt #${i}`,
        });
      }
    }

    setLedgerAmount(nextAmount);
    setSeenKeys(Array.from(nextKeys));
    setLogs((prev) => [...nextLogs.reverse(), ...prev].slice(0, 12));
  };

  const handleSimulateTransient = () => {
    const key = `evt_retry_${Math.floor(Math.random() * 900 + 100)}`;
    const items: WebhookEventLog[] = [
      {
        id: Date.now() + 1,
        key,
        attempt: 1,
        outcome: 'dlq',
        detail: 'Attempt #1: HTTP 503 → scheduled retry in 1s (jitter +240ms)',
      },
      {
        id: Date.now() + 2,
        key,
        attempt: 2,
        outcome: 'dlq',
        detail: 'Attempt #2: HTTP 503 → scheduled retry in 4s (jitter +410ms)',
      },
      {
        id: Date.now() + 3,
        key,
        attempt: 3,
        outcome: 'dlq',
        detail: 'Attempt #3 exhausted → moved safely to DLQ for operator replay',
      },
    ];
    setDlqCount((c) => c + 1);
    setLogs((prev) => [...items.reverse(), ...prev].slice(0, 12));
  };

  const handleReset = () => {
    setLedgerAmount(0);
    setSeenKeys([]);
    setDlqCount(0);
    setLogs([]);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <SeoHead
        title={copy.title}
        description={copy.description}
        canonicalUrl={`https://labs.yesode.com/${lang}/idempotency`}
        lang={lang}
        locale={getLocaleCode(lang)}
        ogImage={resolveMediaUrl('labs/og-cover.webp')}
        alternates={[
          { hreflang: 'pt-BR', href: 'https://labs.yesode.com/pt/idempotency' },
          { hreflang: 'pt', href: 'https://labs.yesode.com/pt/idempotency' },
          { hreflang: 'en', href: 'https://labs.yesode.com/en/idempotency' },
          { hreflang: 'es', href: 'https://labs.yesode.com/es/idempotency' },
          { hreflang: 'x-default', href: 'https://labs.yesode.com/pt/idempotency' },
        ]}
      />
      <HeaderShell surface="labs" logoTo={`/${lang}`} logoTitle="Yesode Labs" />

      <main id="main" className="flex-1 pt-28 pb-16 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto w-full">
        <Link to={`/${lang}`} className="text-sm font-medium text-[var(--accent-gold)] hover:underline">
          ← Yesode Labs
        </Link>

        <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-1 text-xs font-semibold text-[var(--accent-gold)]">
          <ShieldCheck className="w-3.5 h-3.5" />
          {copy.badge}
        </div>

        <h1 className="mt-3 text-3xl sm:text-4xl font-bold tracking-tight">{copy.h1}</h1>
        <p className="mt-2 text-[var(--text-secondary)] max-w-3xl">{copy.subtitle}</p>
        <p className="mt-1 text-xs text-[var(--text-muted)]">{copy.syntheticNote}</p>

        <div className="mt-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5">
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setIdempotencyEnabled(true)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold border cursor-pointer ${
                idempotencyEnabled
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {copy.modeOn}
            </button>
            <button
              type="button"
              onClick={() => setIdempotencyEnabled(false)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold border cursor-pointer ${
                !idempotencyEnabled
                  ? 'border-rose-400/50 bg-rose-500/15 text-rose-300'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {copy.modeOff}
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleSendBurst}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sky-600 text-white text-sm font-semibold cursor-pointer"
            >
              <Play className="w-4 h-4" />
              {copy.sendBurst}
            </button>
            <button
              type="button"
              onClick={handleSimulateTransient}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[var(--border-subtle)] text-sm font-semibold cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              {copy.sendTransient}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-2 px-3 py-2.5 rounded-lg border border-[var(--border-subtle)] text-sm text-[var(--text-muted)] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              {copy.reset}
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-4">
              <div className="text-xs text-[var(--text-muted)]">{copy.ledgerLabel}</div>
              <div
                className={`mt-1 text-2xl font-bold ${
                  ledgerAmount > 1000 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {ledgerAmount.toLocaleString('en-US')}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-4">
              <div className="text-xs text-[var(--text-muted)]">{copy.dlqLabel}</div>
              <div className="mt-1 text-2xl font-bold text-amber-300">{dlqCount}</div>
            </div>
          </div>

          {logs.length > 0 && (
            <div className="mt-5 flex flex-col gap-2">
              {logs.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3.5 py-2 text-xs"
                >
                  <span className="font-mono text-[var(--text-secondary)]">
                    [{entry.key}] {entry.detail}
                  </span>
                  {entry.outcome === 'duplicate_charge' ? (
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      <Footer surface="labs" />
    </div>
  );
};

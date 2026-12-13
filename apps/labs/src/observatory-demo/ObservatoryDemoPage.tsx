import { PublicWebsiteCheck } from './presentation/PublicWebsiteCheck';
import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Activity, AlertTriangle, CheckCircle2, RefreshCw, ShieldCheck, Zap } from 'lucide-react';
import { HeaderShell } from '@yesode/shared/ui';
import { Footer } from '@yesode/shared/ui';
import { SeoHead } from '@yesode/shared/ui';
import { getLocaleCode, normalizeLang, type SupportedLang } from '@yesode/shared/i18n/routes';
import { resolveMediaUrl } from '@yesode/shared/media';

interface SimulatedService {
  id: string;
  name: string;
  region: string;
  uptimePct: number;
  p95Ms: number;
  rpm: number;
  status: 'operational' | 'degraded';
}

const INITIAL_SERVICES: SimulatedService[] = [
  { id: 'core-api', name: 'yesode-core-api', region: 'gru1', uptimePct: 99.98, p95Ms: 42, rpm: 1420, status: 'operational' },
  { id: 'pix-edge', name: 'pix-edge-gateway', region: 'gru1', uptimePct: 99.99, p95Ms: 28, rpm: 890, status: 'operational' },
  { id: 'media-worker', name: 'media-worker-eu', region: 'fra1', uptimePct: 99.95, p95Ms: 118, rpm: 310, status: 'operational' },
  { id: 'webhook-bus', name: 'webhook-dispatcher', region: 'iad1', uptimePct: 99.97, p95Ms: 64, rpm: 675, status: 'operational' },
];

const COPY: Record<SupportedLang, {
  title: string;
  description: string;
  badge: string;
  heading: string;
  subtitle: string;
  triggerBtn: string;
  resolveBtn: string;
  resetBtn: string;
  backLabs: string;
  statusOk: string;
  statusWarn: string;
  sandboxNotice: string;
}> = {
  pt: {
    title: 'Observatory Live Demo — Telemetria | Yesode Labs',
    description: 'Simulação interativa no navegador de telemetria, latência p95, taxa de erro e resposta a incidentes desenvolvida pela engenharia da Yesode.',
    badge: 'Sandbox Client-Side (Dados Sintéticos)',
    heading: 'Yesode Observatory — Demo Interativa de Telemetria',
    subtitle: 'Simulador interativo de saúde de serviços, latência p95 e resposta a incidentes. Nenhum dado real ou credencial administrativa é acessado.',
    triggerBtn: 'Simular Degradação',
    resolveBtn: 'Resolver Incidente',
    resetBtn: 'Resetar Demo',
    backLabs: 'Voltar ao Yesode Labs',
    statusOk: 'Operacional',
    statusWarn: 'Degradado',
    sandboxNotice: 'Modo demonstração isolado: todas as métricas e eventos abaixo são gerados localmente no navegador.',
  },
  en: {
    title: 'Observatory Live Demo — Telemetry | Yesode Labs',
    description: 'Interactive browser simulation of telemetry, p95 latency, error rates, and incident response workflows engineered by Yesode.',
    badge: 'Client-Side Sandbox (Synthetic Data)',
    heading: 'Yesode Observatory — Interactive Telemetry Demo',
    subtitle: 'Interactive simulator for service health, p95 latency, and incident response. No real production data or admin credentials are accessed.',
    triggerBtn: 'Simulate Degradation',
    resolveBtn: 'Resolve Incident',
    resetBtn: 'Reset Demo',
    backLabs: 'Back to Yesode Labs',
    statusOk: 'Operational',
    statusWarn: 'Degraded',
    sandboxNotice: 'Isolated demo mode: all metrics and events below are generated locally in your browser.',
  },
  es: {
    title: 'Observatory Live Demo — Telemetría | Yesode Labs',
    description: 'Simulación interactiva en el navegador de telemetría, latencia p95, tasa de error y respuesta a incidentes desarrollada por Yesode.',
    badge: 'Sandbox Client-Side (Datos Sintéticos)',
    heading: 'Yesode Observatory — Demo Interactiva de Telemetría',
    subtitle: 'Simulador interactivo de salud de servicios, latencia p95 y respuesta a incidentes. No se accede a datos reales ni credenciales administrativas.',
    triggerBtn: 'Simular Degradación',
    resolveBtn: 'Resolver Incidente',
    resetBtn: 'Reiniciar Demo',
    backLabs: 'Volver a Yesode Labs',
    statusOk: 'Operacional',
    statusWarn: 'Degradado',
    sandboxNotice: 'Modo demostración aislado: todas las métricas y eventos se generan localmente en el navegador.',
  },
};

export const ObservatoryDemoPage: React.FC = () => {
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);
  const tCopy = COPY[lang];

  const [services, setServices] = useState<SimulatedService[]>(INITIAL_SERVICES);
  const [incidentActive, setIncidentActive] = useState(false);

  const avgP95 = useMemo(
    () => Math.round(services.reduce((acc, s) => acc + s.p95Ms, 0) / services.length),
    [services],
  );

  const triggerIncident = () => {
    setIncidentActive(true);
    setServices((prev) =>
      prev.map((svc) =>
        svc.id === 'media-worker'
          ? { ...svc, status: 'degraded', p95Ms: 685, uptimePct: 98.42 }
          : svc,
      ),
    );
  };

  const resolveIncident = () => {
    setIncidentActive(false);
    setServices(INITIAL_SERVICES);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <SeoHead
        title={tCopy.title}
        description={tCopy.description}
        canonicalUrl={`https://labs.yesode.com/${lang}/observatory`}
        lang={lang}
        locale={getLocaleCode(lang)}
        ogImage={resolveMediaUrl('labs/og-cover.webp')}
        alternates={[
          { hreflang: 'pt-BR', href: 'https://labs.yesode.com/pt/observatory' },
          { hreflang: 'pt', href: 'https://labs.yesode.com/pt/observatory' },
          { hreflang: 'en', href: 'https://labs.yesode.com/en/observatory' },
          { hreflang: 'es', href: 'https://labs.yesode.com/es/observatory' },
          { hreflang: 'x-default', href: 'https://labs.yesode.com/pt/observatory' },
        ]}
      />
      <HeaderShell surface="labs" logoTo={`/${lang}`} logoTitle="Yesode Labs" />

      <main id="main" className="flex-1 pt-28 pb-16 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto w-full">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono uppercase tracking-wider bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--accent-gold)] mb-3">
              <ShieldCheck className="w-3.5 h-3.5" />
              {tCopy.badge}
            </span>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">{tCopy.heading}</h1>
            <p className="mt-2 text-sm sm:text-base text-[var(--text-secondary)] max-w-2xl">
              {tCopy.subtitle}
            </p>
          </div>
          <Link
            to={`/${lang}`}
            className="text-sm font-medium text-[var(--accent-gold)] hover:underline"
          >
            ← {tCopy.backLabs}
          </Link>
        </div>

        <PublicWebsiteCheck lang={lang} />
        <div className="mb-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            <Activity className="w-4 h-4 text-[var(--accent-gold)]" />
            <span>{tCopy.sandboxNotice}</span>
          </div>
          <div className="flex items-center gap-2">
            {!incidentActive ? (
              <button
                type="button"
                onClick={triggerIncident}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30 hover:bg-amber-500/25 transition-colors"
              >
                {tCopy.triggerBtn}
              </button>
            ) : (
              <button
                type="button"
                onClick={resolveIncident}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 transition-colors"
              >
                {tCopy.resolveBtn}
              </button>
            )}
            <button
              type="button"
              onClick={resolveIncident}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-[var(--border-subtle)] hover:bg-[var(--bg-secondary)] transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {tCopy.resetBtn}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4">
            <div className="text-xs font-mono uppercase text-[var(--text-secondary)]">Status Global</div>
            <div className="mt-2 flex items-center gap-2 text-xl font-bold">
              {incidentActive ? (
                <>
                  <AlertTriangle className="w-5 h-5 text-amber-400" />
                  <span className="text-amber-400">{tCopy.statusWarn}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  <span className="text-emerald-400">{tCopy.statusOk}</span>
                </>
              )}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4">
            <div className="text-xs font-mono uppercase text-[var(--text-secondary)]">Latência P95 Média</div>
            <div className="mt-2 flex items-center gap-2 text-xl font-bold">
              <Zap className="w-5 h-5 text-[var(--accent-gold)]" />
              <span>{avgP95} ms</span>
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4">
            <div className="text-xs font-mono uppercase text-[var(--text-secondary)]">Serviços Monitorados</div>
            <div className="mt-2 text-xl font-bold">{services.length} / {services.length}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {services.map((svc) => (
            <div
              key={svc.id}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5 flex items-center justify-between"
            >
              <div>
                <div className="font-mono text-sm font-semibold">{svc.name}</div>
                <div className="text-xs text-[var(--text-secondary)] mt-1">
                  region: {svc.region} · {svc.rpm} req/min · uptime {svc.uptimePct}%
                </div>
              </div>
              <div className="text-right">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    svc.status === 'operational'
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-amber-500/15 text-amber-400'
                  }`}
                >
                  {svc.status === 'operational' ? tCopy.statusOk : tCopy.statusWarn}
                </span>
                <div className="text-xs font-mono text-[var(--text-secondary)] mt-1.5">
                  p95: {svc.p95Ms} ms
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>

      <Footer surface="labs" />
    </div>
  );
};

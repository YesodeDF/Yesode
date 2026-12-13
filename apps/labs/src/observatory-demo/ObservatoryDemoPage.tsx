import { PublicWebsiteCheck } from './presentation/PublicWebsiteCheck';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Pause, Play, Zap } from 'lucide-react';
import { HeaderShell } from '@yesode/shared/ui';
import { Footer } from '@yesode/shared/ui';
import { SeoHead } from '@yesode/shared/ui';
import { MetricCard, StatusIndicator } from '../ui/LabsPrimitives';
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
    title: 'Verificar status de site | Yesode Observatory',
    description: 'Verifique o status HTTP, tempo de resposta e HTTPS de uma URL pública. Explore também uma simulação de incidentes.',
    badge: 'Sandbox Client-Side (Dados Sintéticos)',
    heading: 'Seu site está funcionando?',
    subtitle: 'Verifique o status HTTP, HTTPS e o tempo de resposta do seu site em uma consulta pontual.',
    triggerBtn: 'Simular Degradação',
    resolveBtn: 'Resolver Incidente',
    resetBtn: 'Resetar Demo',
    backLabs: 'Voltar ao Yesode Labs',
    statusOk: 'Operacional',
    statusWarn: 'Degradado',
    sandboxNotice: 'Modo demonstração isolado: todas as métricas e eventos abaixo são gerados localmente no navegador.',
  },
  en: {
    title: 'Website Status Checker | Yesode Observatory',
    description: 'Check HTTP status, response time and HTTPS for a public URL. Explore a separate interactive incident simulation.',
    badge: 'Client-Side Sandbox (Synthetic Data)',
    heading: 'Website status checker — Yesode Observatory',
    subtitle: 'Check a public URL when live inspection is enabled. The separate service-health simulation does not access administrative data.',
    triggerBtn: 'Simulate Degradation',
    resolveBtn: 'Resolve Incident',
    resetBtn: 'Reset Demo',
    backLabs: 'Back to Yesode Labs',
    statusOk: 'Operational',
    statusWarn: 'Degraded',
    sandboxNotice: 'Isolated demo mode: all metrics and events below are generated locally in your browser.',
  },
  es: {
    title: 'Comprobar estado de sitio web | Yesode Observatory',
    description: 'Comprueba estado HTTP, tiempo de respuesta y HTTPS de una URL pública. Explora una simulación de incidentes separada.',
    badge: 'Sandbox Client-Side (Datos Sintéticos)',
    heading: 'Comprobador de sitios web — Yesode Observatory',
    subtitle: 'Consulta una URL pública cuando la inspección esté habilitada. La simulación de servicios separada no accede a datos administrativos.',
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

  const [phase, setPhase] = useState(0);
  const [paused, setPaused] = useState(false);
  const demoRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motion.matches) setPaused(true);
    let visible = true;
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    if (demoRef.current) observer.observe(demoRef.current);
    const onMotion = () => { if (motion.matches) setPaused(true); };
    motion.addEventListener('change', onMotion);
    const timer = window.setInterval(() => {
      if (!paused && visible && !document.hidden) setPhase(previous => (previous + 1) % 4);
    }, 8000);
    return () => { window.clearInterval(timer); observer.disconnect(); motion.removeEventListener('change', onMotion); };
  }, [paused]);
  const incidentActive = phase === 1 || phase === 2;
  const services = useMemo<SimulatedService[]>(() => INITIAL_SERVICES.map(svc =>
    svc.id === 'media-worker' && incidentActive
      ? { ...svc, status: 'degraded', p95Ms: phase === 2 ? 685 : 340, uptimePct: 98.42 }
      : svc
  ), [phase, incidentActive]);
  const avgP95 = Math.round(services.reduce((acc, s) => acc + s.p95Ms, 0) / services.length);
  const phaseLabels = {
    pt: ['Operação normal', 'Degradação detectada', 'Alerta de incidente', 'Recuperação'],
    en: ['Normal operation', 'Degradation detected', 'Incident alert', 'Recovery'],
    es: ['Operación normal', 'Degradación detectada', 'Alerta de incidente', 'Recuperación'],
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
        <section ref={demoRef} className="mt-12 border-t border-[var(--labs-border)] pt-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-[var(--labs-text-primary)]">
                {lang === 'pt' ? 'Monitoramento contínuo — Live Preview' : lang === 'es' ? 'Monitoreo continuo — Live Preview' : 'Continuous monitoring — Live Preview'}
              </h2>
              <p className="mt-1 text-sm text-[var(--labs-text-secondary)]">{tCopy.sandboxNotice}</p>
            </div>
            <button
              type="button"
              onClick={() => setPaused((value) => !value)}
              className="inline-flex items-center gap-2 min-h-11 rounded-[var(--labs-radius-sm)] border border-[var(--labs-border)] bg-[var(--labs-surface)] px-3.5 text-sm font-medium text-[var(--labs-text-primary)]"
            >
              {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              {paused ? (lang === 'pt' ? 'Continuar' : lang === 'es' ? 'Continuar' : 'Resume') : (lang === 'pt' ? 'Pausar' : lang === 'es' ? 'Pausar' : 'Pause')}
            </button>
          </div>

          <div className="flex flex-wrap gap-2" aria-label="Simulation timeline">
            {([0, 1, 2, 3] as const).map((stepPhase) => (
              <span
                key={stepPhase}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                  phase === stepPhase
                    ? 'border-[var(--labs-brand)] bg-[var(--labs-brand)] text-[#000022]'
                    : 'border-[var(--labs-border)] bg-[var(--labs-surface)] text-[var(--labs-text-secondary)]'
                }`}
              >
                {phaseLabels[lang][stepPhase]}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <MetricCard
              label="Status Global"
              value={incidentActive ? tCopy.statusWarn : tCopy.statusOk}
              tone={incidentActive ? 'warning' : 'success'}
            />
            <MetricCard label="Latência P95" value={`${avgP95} ms`} />
            <MetricCard
              label={lang === 'pt' ? 'Taxa de erros' : lang === 'es' ? 'Tasa de errores' : 'Error rate'}
              value={phase === 2 ? '18.4%' : phase === 1 ? '4.2%' : '0.02%'}
              tone={phase === 2 ? 'danger' : phase === 1 ? 'warning' : 'success'}
            />
            <MetricCard
              label={lang === 'pt' ? 'Serviços saudáveis' : lang === 'es' ? 'Servicios saludables' : 'Healthy services'}
              value={`${services.filter((s) => s.status === 'operational').length} / ${services.length}`}
            />
          </div>

          {incidentActive && (
            <div role="status" className="rounded-[var(--labs-radius-sm)] border border-[var(--labs-warning-border)] bg-[var(--labs-warning-bg)] px-4 py-3 text-xs font-medium text-[var(--labs-warning)] flex items-center gap-2">
              <Zap className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'pt'
                  ? 'Incidente simulado detectado. Notificação simulada enviada para a equipe de plantão.'
                  : lang === 'es'
                    ? 'Incidente simulado detectado. Notificación simulada enviada al equipo de guardia.'
                    : 'Simulated incident detected. Simulated alert dispatched to on-call responders.'}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {services.map((svc) => (
              <div
                key={svc.id}
                className="rounded-[var(--labs-radius-md)] border border-[var(--labs-border)] bg-[var(--labs-surface)] p-5 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="font-mono text-sm font-semibold text-[var(--labs-text-primary)]">{svc.name}</div>
                  <div className="text-xs text-[var(--labs-text-secondary)] mt-1">
                    region: {svc.region} · {svc.rpm} req/min · uptime {svc.uptimePct}%
                  </div>
                </div>
                <div className="text-right space-y-1">
                  <StatusIndicator
                    tone={svc.status === 'operational' ? 'success' : 'warning'}
                    label={svc.status === 'operational' ? tCopy.statusOk : tCopy.statusWarn}
                  />
                  <div className="text-xs font-mono text-[var(--labs-text-secondary)]">
                    p95: {svc.p95Ms} ms
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <Footer surface="labs" />
    </div>
  );
};

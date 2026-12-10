import React from 'react';
import { AlertTriangle, CheckCircle2, Database, Globe, HardDrive, RefreshCw, Wrench } from 'lucide-react';
import {
  formatDateTimeBr,
  STATUS_COLORS,
  type ObservatoryOverviewPayload,
} from '../MonitoringTypes';

type ServiceStatusRecord = ObservatoryOverviewPayload['services'][number];
type HealthCheckRecord = ObservatoryOverviewPayload['recentHealthChecks'][number];

interface ServiceDiagnosis {
  cause: string;
  actions: string[];
  tone: 'warning' | 'danger' | 'info';
}

function buildServiceDiagnosis(
  svc: ServiceStatusRecord,
  latestCheck: HealthCheckRecord | undefined,
): ServiceDiagnosis | null {
  if (!svc.isEnabled) {
    return {
      tone: 'info',
      cause: 'Monitoramento automático está desabilitado para este serviço.',
      actions: [
        'Ative o serviço na aba Configurações do Observatory para incluí-lo nas sondagens periódicas.',
        'Confirme que a rota /api/health está publicada no deploy de produção.',
      ],
    };
  }

  if (!latestCheck) {
    return {
      tone: 'info',
      cause: 'Nenhuma sondagem registrada ainda no banco.',
      actions: [
        'Clique em "Sondar Agora" neste card ou no botão principal acima.',
        'Verifique se o Cron do Observatory está ativo na Vercel.',
      ],
    };
  }

  if (svc.currentStatus === 'online' && latestCheck.dbStatus === 'ok' && latestCheck.storageStatus === 'ok') {
    return null;
  }

  const actions: string[] = [];
  const causes: string[] = [];

  if (latestCheck.httpStatus === 401 || latestCheck.httpStatus === 403) {
    causes.push(`Autenticação HMAC recusada (HTTP ${latestCheck.httpStatus}).`);
    actions.push('Valide a variável OBSERVATORY_HMAC_SECRET no projeto de destino.');
  }
  if (latestCheck.dbStatus === 'error' || latestCheck.dbStatus === 'degraded') {
    causes.push(
      `Banco remoto ${latestCheck.dbStatus === 'error' ? 'com erro' : 'degradado'}${
        svc.lastDbLatencyMs !== null ? ` (${svc.lastDbLatencyMs} ms)` : ''
      }.`,
    );
    actions.push('Verifique cold start, pool de conexões ou limites do banco (Neon/Supabase) no serviço.');
  }
  if (latestCheck.storageStatus === 'error' || latestCheck.storageStatus === 'degraded') {
    causes.push(`Storage ${latestCheck.storageStatus === 'error' ? 'indisponível' : 'degradado'}.`);
    actions.push('Confirme credenciais R2/Blob e permissões de leitura/escrita no ambiente.');
  }
  if ((svc.lastHttpLatencyMs ?? 0) > 1500) {
    causes.push(`Latência HTTP elevada (${svc.lastHttpLatencyMs} ms).`);
    actions.push('Inspecione o tempo de resposta de /api/health e possíveis cold starts.');
  }
  if (latestCheck.failureReason) {
    causes.push(latestCheck.failureReason);
  }
  if (actions.length === 0) {
    actions.push('Execute uma nova sondagem manual ("Sondar Agora") para confirmar se foi oscilação pontual.');
    actions.push('Consulte os logs do endpoint /api/health no painel da Vercel.');
  }

  return {
    tone: svc.currentStatus === 'offline' || latestCheck.dbStatus === 'error' ? 'danger' : 'warning',
    cause: causes.join(' · ') || 'Serviço apresentou resposta fora do SLA esperado.',
    actions,
  };
}

interface ServicesHealthTabProps {
  overview: ObservatoryOverviewPayload;
  isCheckingNow: boolean;
  onRunManualCheck: () => Promise<void>;
}

export const ServicesHealthTab: React.FC<ServicesHealthTabProps> = ({
  overview,
  isCheckingNow,
  onRunManualCheck,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: '#FFFFFF' }}>
            Saúde Operacional dos 5 Serviços & Bancos
          </h2>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85rem', color: '#9CA3AF' }}>
            Sondagem HTTP assinada via HMAC, tempo de resposta do Postgres/Supabase, Vercel Blob e uptime de 30 dias.
          </p>
        </div>
        <button
          onClick={onRunManualCheck}
          disabled={isCheckingNow}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.65rem 1.1rem',
            borderRadius: '10px',
            border: '1px solid rgba(196, 169, 98, 0.45)',
            backgroundColor: 'rgba(196, 169, 98, 0.16)',
            color: '#C4A962',
            fontWeight: 700,
            fontSize: '0.85rem',
            cursor: isCheckingNow ? 'not-allowed' : 'pointer',
            opacity: isCheckingNow ? 0.65 : 1,
          }}
        >
          <RefreshCw size={15} className={isCheckingNow ? 'animate-spin' : ''} />
          {isCheckingNow ? 'Sondando Serviços...' : 'Checar Serviços & Bancos Agora'}
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.25rem' }}>
        {overview.services.map((svc) => {
          const badge = STATUS_COLORS[svc.currentStatus] || STATUS_COLORS.unknown;
          const uptime = overview.uptimeSummaries.find((u) => u.serviceSlug === svc.slug);
          const recentChecks = overview.recentHealthChecks
            .filter((h) => h.serviceSlug === svc.slug)
            .slice(0, 14)
            .reverse();
          const latestCheck = recentChecks[recentChecks.length - 1];

          return (
            <div
              key={svc.slug}
              style={{
                backgroundColor: '#12141A',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '16px',
                padding: '1.35rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '1rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#FFFFFF' }}>
                    {svc.displayName}
                  </h3>
                  <a
                    href={svc.baseUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{ fontSize: '0.78rem', color: '#9CA3AF', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', marginTop: '0.2rem' }}
                  >
                    <Globe size={12} /> {svc.baseUrl}
                  </a>
                </div>
                <span
                  style={{
                    padding: '0.25rem 0.65rem',
                    borderRadius: '999px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    color: badge.text,
                    backgroundColor: badge.bg,
                    border: `1px solid ${badge.border}`,
                  }}
                >
                  {badge.label}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <MetricBox
                  label="Latência HTTP"
                  value={svc.lastHttpLatencyMs !== null ? `${svc.lastHttpLatencyMs} ms` : '—'}
                />
                <MetricBox
                  label="Banco Remoto"
                  icon={<Database size={13} color="#C4A962" />}
                  value={
                    !svc.hasRemoteDb
                      ? 'Local (Browser)'
                      : latestCheck?.dbStatus === 'error'
                      ? 'ERRO DB'
                      : latestCheck?.dbStatus === 'degraded' && latestCheck.httpStatus === 401
                      ? 'Sem Auth HMAC'
                      : latestCheck?.dbStatus === 'degraded'
                      ? 'Degradado'
                      : svc.lastDbLatencyMs !== null
                      ? `${svc.lastDbLatencyMs} ms`
                      : 'OK'
                  }
                  valueColor={
                    latestCheck?.dbStatus === 'error'
                      ? '#F87171'
                      : latestCheck?.dbStatus === 'degraded'
                      ? '#FBBF24'
                      : undefined
                  }
                />
                <MetricBox
                  label="Storage"
                  icon={<HardDrive size={13} color="#9CA3AF" />}
                  value={
                    !svc.hasCloudStorage
                      ? 'N/A'
                      : latestCheck?.storageStatus === 'error'
                      ? 'ERRO'
                      : latestCheck?.storageStatus === 'degraded' && latestCheck.httpStatus === 401
                      ? 'Sem Auth HMAC'
                      : latestCheck?.storageStatus === 'degraded'
                      ? 'Degradado'
                      : 'Operacional'
                  }
                  valueColor={
                    latestCheck?.storageStatus === 'error'
                      ? '#F87171'
                      : latestCheck?.storageStatus === 'degraded'
                      ? '#FBBF24'
                      : undefined
                  }
                />
                <MetricBox
                  label="Uptime (30d)"
                  icon={<CheckCircle2 size={13} color="#34D399" />}
                  value={
                    uptime?.uptimePercent30d !== null && uptime?.uptimePercent30d !== undefined
                      ? `${uptime.uptimePercent30d}% (${uptime.totalChecks30d})`
                      : 'Sem histórico'
                  }
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: '#9CA3AF', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '0.75rem' }}>
                <span>Modo: <strong style={{ color: '#E5E7EB' }}>{svc.lastOperatingMode || 'padrão'}</strong></span>
                <span>Release: <strong style={{ color: '#E5E7EB' }}>{svc.lastReleaseVersion || '—'}</strong></span>
                <span>Check: <strong style={{ color: '#E5E7EB' }}>{formatDateTimeBr(svc.lastCheckedAt)}</strong></span>
              </div>

              {/* Mini Timeline Strip */}
              <div>
                <div style={{ fontSize: '0.7rem', color: '#6B7280', marginBottom: '0.35rem' }}>
                  Últimas {recentChecks.length} verificações
                </div>
                <div style={{ display: 'flex', gap: '4px', alignItems: 'center', height: '18px' }}>
                  {recentChecks.length === 0 ? (
                    <span style={{ fontSize: '0.74rem', color: '#6B7280' }}>Aguardando primeira sondagem</span>
                  ) : (
                    recentChecks.map((chk) => {
                      const c = STATUS_COLORS[chk.overallStatus]?.text || '#9CA3AF';
                      return (
                        <div
                          key={chk.id}
                          title={`${formatDateTimeBr(chk.checkedAt)} | ${chk.overallStatus} | HTTP ${chk.httpStatus ?? 'N/A'} (${chk.httpLatencyMs ?? 0}ms)`}
                          style={{
                            flex: 1,
                            maxWidth: '18px',
                            height: '16px',
                            borderRadius: '3px',
                            backgroundColor: c,
                            opacity: 0.85,
                          }}
                        />
                      );
                    })
                  )}
                </div>
              </div>

              {(() => {
                const diagnosis = buildServiceDiagnosis(svc, latestCheck);
                if (!diagnosis) return null;
                const colors =
                  diagnosis.tone === 'danger'
                    ? { bg: 'rgba(248, 113, 113, 0.1)', border: 'rgba(248, 113, 113, 0.3)', text: '#FCA5A5', title: '#F87171' }
                    : diagnosis.tone === 'warning'
                    ? { bg: 'rgba(251, 191, 36, 0.1)', border: 'rgba(251, 191, 36, 0.3)', text: '#FDE68A', title: '#FBBF24' }
                    : { bg: 'rgba(56, 189, 248, 0.1)', border: 'rgba(56, 189, 248, 0.3)', text: '#BAE6FD', title: '#38BDF8' };

                return (
                  <div
                    style={{
                      padding: '0.75rem 0.85rem',
                      borderRadius: '10px',
                      backgroundColor: colors.bg,
                      border: `1px solid ${colors.border}`,
                      fontSize: '0.78rem',
                      color: colors.text,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.45rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                      <span style={{ fontWeight: 700, color: colors.title, display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                        <AlertTriangle size={13} /> Diagnóstico
                      </span>
                      <button
                        type="button"
                        onClick={onRunManualCheck}
                        disabled={isCheckingNow}
                        style={{
                          padding: '0.25rem 0.55rem',
                          borderRadius: '6px',
                          border: `1px solid ${colors.border}`,
                          background: 'var(--bg-elevated)',
                          color: 'var(--text-primary)',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          cursor: isCheckingNow ? 'not-allowed' : 'pointer',
                        }}
                      >
                        {isCheckingNow ? 'Sondando...' : 'Sondar Agora'}
                      </button>
                    </div>
                    <div>{diagnosis.cause}</div>
                    <div style={{ borderTop: `1px solid ${colors.border}`, paddingTop: '0.4rem' }}>
                      <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.2rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                        <Wrench size={12} /> O que fazer agora:
                      </div>
                      <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                        {diagnosis.actions.map((act) => (
                          <li key={act}>{act}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                );
              })()}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const MetricBox: React.FC<{
  label: string;
  value: string;
  icon?: React.ReactNode;
  valueColor?: string;
}> = ({ label, value, icon, valueColor }) => (
  <div style={{ backgroundColor: '#0B0D12', borderRadius: '10px', padding: '0.65rem 0.75rem', border: '1px solid rgba(255,255,255,0.05)' }}>
    <div style={{ fontSize: '0.7rem', color: '#9CA3AF', display: 'flex', alignItems: 'center', gap: '0.3rem', marginBottom: '0.2rem' }}>
      {icon} {label}
    </div>
    <div style={{ fontSize: '0.92rem', fontWeight: 700, color: valueColor || '#FFFFFF' }}>{value}</div>
  </div>
);

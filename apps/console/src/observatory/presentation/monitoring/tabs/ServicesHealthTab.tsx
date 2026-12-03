import React from 'react';
import { CheckCircle2, Database, Globe, HardDrive, RefreshCw } from 'lucide-react';
import { formatDateTimeBr, STATUS_COLORS, type ObservatoryOverviewPayload } from '../MonitoringTypes';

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

              {latestCheck?.failureReason && (
                <div
                  style={{
                    padding: '0.6rem 0.8rem',
                    borderRadius: '8px',
                    backgroundColor:
                      svc.currentStatus === 'degraded'
                        ? 'rgba(251, 191, 36, 0.1)'
                        : 'rgba(248, 113, 113, 0.1)',
                    border:
                      svc.currentStatus === 'degraded'
                        ? '1px solid rgba(251, 191, 36, 0.25)'
                        : '1px solid rgba(248, 113, 113, 0.25)',
                    fontSize: '0.78rem',
                    color: svc.currentStatus === 'degraded' ? '#FDE68A' : '#FCA5A5',
                  }}
                >
                  {latestCheck.failureReason}
                </div>
              )}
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

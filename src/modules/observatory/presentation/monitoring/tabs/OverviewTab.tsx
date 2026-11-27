import React from 'react';
import { Activity, AlertTriangle, Bug, Clock, Database, Server } from 'lucide-react';
import {
  formatDateTimeBr,
  STATUS_COLORS,
  type ObservatoryOverviewPayload,
} from '../MonitoringTypes';

interface OverviewTabProps {
  overview: ObservatoryOverviewPayload;
  onAcknowledgeIncident: (incidentId: number) => Promise<void>;
  onNavigateTab: (tab: 'health' | 'bugs' | 'incidents') => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  overview,
  onAcknowledgeIncident,
  onNavigateTab,
}) => {
  const globalBadge = STATUS_COLORS[overview.globalStatus] || STATUS_COLORS.unknown;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Global State Banner */}
      <div
        style={{
          background: 'linear-gradient(135deg, rgba(196, 169, 98, 0.12) 0%, #12141A 100%)',
          border: `1px solid ${globalBadge.border}`,
          borderRadius: '16px',
          padding: '1.5rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.4rem' }}>
            <span
              style={{
                padding: '0.25rem 0.65rem',
                borderRadius: '999px',
                fontSize: '0.72rem',
                fontWeight: 700,
                letterSpacing: '0.08em',
                color: globalBadge.text,
                backgroundColor: globalBadge.bg,
                border: `1px solid ${globalBadge.border}`,
              }}
            >
              {globalBadge.label}
            </span>
            <span style={{ fontSize: '0.8rem', color: '#9CA3AF' }}>
              Atualizado em {formatDateTimeBr(overview.generatedAt)}
            </span>
          </div>
          <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 700, color: '#FFFFFF' }}>
            {overview.globalStatus === 'operational'
              ? 'Todos os 5 serviços operando normalmente'
              : overview.globalStatus === 'critical'
              ? 'Atenção: Incidente crítico ativo no ecossistema'
              : 'Degradação parcial ou atraso de agendador detectado'}
          </h2>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.72rem', color: '#9CA3AF', textTransform: 'uppercase' }}>
              Último Agendador
            </div>
            <div
              style={{
                fontSize: '0.9rem',
                fontWeight: 600,
                color: overview.schedulerIsStale ? '#FBBF24' : '#34D399',
              }}
            >
              {overview.lastSchedulerRun
                ? `${formatDateTimeBr(overview.lastSchedulerRun.startedAt)} (${overview.lastSchedulerRun.schedulerSource})`
                : 'Nenhuma execução automática ainda'}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.72rem', color: '#9CA3AF', textTransform: 'uppercase' }}>
              Uso do Banco (Neon Free)
            </div>
            <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#C4A962' }}>
              {overview.storageEstimateMb !== null ? `${overview.storageEstimateMb} MB / 1024 MB` : '—'}
              {overview.budgetStatus && ` • ~${overview.budgetStatus.neonEstimatedCuhMonth}/${overview.budgetStatus.neonCuhLimit} CU-h`}
            </div>
          </div>
        </div>
      </div>

      {/* Budget Guardrails (50% / 75% / 90%) */}
      {overview.budgetStatus && (
        <div
          style={{
            backgroundColor: '#12141A',
            border:
              overview.budgetStatus.level === 'survival_90'
                ? '1px solid rgba(248, 113, 113, 0.45)'
                : overview.budgetStatus.level === 'economic_75'
                ? '1px solid rgba(251, 191, 36, 0.4)'
                : overview.budgetStatus.level === 'warning_50'
                ? '1px solid rgba(196, 169, 98, 0.4)'
                : '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: '14px',
            padding: '1rem 1.25rem',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            fontSize: '0.8rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <strong style={{ color: '#C4A962' }}>Orçamento Free Tier ({overview.budgetStatus.maxPercentUsed}%)</strong>
            <span style={{ color: '#D1D5DB' }}>
              Neon: <strong>{overview.budgetStatus.neonEstimatedCuhMonth}/{overview.budgetStatus.neonCuhLimit} CU-h</strong>
            </span>
            <span style={{ color: '#D1D5DB' }}>
              Redis: <strong>{overview.budgetStatus.upstashCommandsMonth.toLocaleString('pt-BR')}/{overview.budgetStatus.upstashCommandsLimit.toLocaleString('pt-BR')}</strong> ({overview.budgetStatus.bufferBackend})
            </span>
            <span style={{ color: '#D1D5DB' }}>
              Resend hoje: <strong>{overview.budgetStatus.resendEmailsToday}/{overview.budgetStatus.resendDailyBudget}</strong>
            </span>
          </div>
          {overview.budgetStatus.activeProtections.length > 0 && (
            <div style={{ color: '#FBBF24', fontSize: '0.76rem' }}>
              Proteção ativa: {overview.budgetStatus.activeProtections.join(' • ')}
            </div>
          )}
        </div>
      )}

      {/* KPI Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '1rem' }}>
        <KpiCard icon={<Server size={18} color="#34D399" />} label="Online" value={overview.counts.online} color="#34D399" />
        <KpiCard icon={<Activity size={18} color="#FBBF24" />} label="Degradados" value={overview.counts.degraded} color="#FBBF24" />
        <KpiCard icon={<AlertTriangle size={18} color="#F87171" />} label="Offline" value={overview.counts.offline} color="#F87171" />
        <KpiCard icon={<Clock size={18} color="#38BDF8" />} label="Manutenção" value={overview.counts.maintenance} color="#38BDF8" />
        <KpiCard
          icon={<AlertTriangle size={18} color="#F87171" />}
          label="Incidentes Abertos"
          value={overview.counts.openIncidents}
          color={overview.counts.openIncidents > 0 ? '#F87171' : '#9CA3AF'}
          onClick={() => onNavigateTab('incidents')}
        />
        <KpiCard
          icon={<Bug size={18} color="#C4A962" />}
          label="Bugs Abertos"
          value={overview.counts.openErrorGroups}
          color="#C4A962"
          onClick={() => onNavigateTab('bugs')}
        />
      </div>

      {/* Open Incidents */}
      <div
        style={{
          backgroundColor: '#12141A',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '16px',
          padding: '1.25rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertTriangle size={18} color="#C4A962" /> Incidentes Ativos ({overview.openIncidents.length})
          </h3>
          <button
            onClick={() => onNavigateTab('incidents')}
            style={{ background: 'none', border: 'none', color: '#C4A962', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 600 }}
          >
            Ver histórico completo →
          </button>
        </div>

        {overview.openIncidents.length === 0 ? (
          <div style={{ padding: '1.25rem', borderRadius: '10px', backgroundColor: 'rgba(52, 211, 153, 0.06)', border: '1px solid rgba(52, 211, 153, 0.2)', color: '#34D399', fontSize: '0.9rem' }}>
            Nenhum incidente ativo no momento. Todas as notificações e bancos estão estáveis.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {overview.openIncidents.map((inc) => (
              <div
                key={inc.id}
                style={{
                  padding: '1rem',
                  borderRadius: '12px',
                  backgroundColor: '#0B0D12',
                  border: '1px solid rgba(248, 113, 113, 0.3)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '1rem',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.78rem', color: '#F87171', fontWeight: 700, marginBottom: '0.2rem' }}>
                    {inc.serviceSlug.toUpperCase()} • {inc.incidentKind} • Aberto em {formatDateTimeBr(inc.openedAt)}
                  </div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#FFFFFF' }}>{inc.title}</div>
                  <div style={{ fontSize: '0.82rem', color: '#9CA3AF', marginTop: '0.25rem' }}>{inc.identifiedCause}</div>
                </div>
                {inc.status === 'open' && (
                  <button
                    onClick={() => onAcknowledgeIncident(inc.id)}
                    style={{
                      padding: '0.45rem 0.9rem',
                      borderRadius: '8px',
                      border: '1px solid rgba(196, 169, 98, 0.4)',
                      backgroundColor: 'rgba(196, 169, 98, 0.14)',
                      color: '#C4A962',
                      fontWeight: 600,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                    }}
                  >
                    Reconhecer
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Mini Services Matrix & Scheduler History */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
        <div style={{ backgroundColor: '#12141A', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '16px', padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem' }}>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Database size={17} color="#C4A962" /> Resumo dos 5 Serviços
            </h3>
            <button
              onClick={() => onNavigateTab('health')}
              style={{ background: 'none', border: 'none', color: '#C4A962', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}
            >
              Detalhes →
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {overview.services.map((svc) => {
              const badge = STATUS_COLORS[svc.currentStatus] || STATUS_COLORS.unknown;
              return (
                <div
                  key={svc.slug}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.65rem 0.85rem',
                    borderRadius: '10px',
                    backgroundColor: '#0B0D12',
                    border: '1px solid rgba(255,255,255,0.05)',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#FFFFFF' }}>{svc.displayName}</div>
                    <div style={{ fontSize: '0.74rem', color: '#6B7280' }}>
                      HTTP: {svc.lastHttpLatencyMs ?? '—'}ms • DB: {svc.hasRemoteDb ? `${svc.lastDbLatencyMs ?? '—'}ms` : 'Browser Local'}
                    </div>
                  </div>
                  <span
                    style={{
                      padding: '0.2rem 0.55rem',
                      borderRadius: '999px',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      color: badge.text,
                      backgroundColor: badge.bg,
                      border: `1px solid ${badge.border}`,
                    }}
                  >
                    {badge.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div style={{ backgroundColor: '#12141A', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '16px', padding: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.9rem 0', fontSize: '1rem', fontWeight: 700, color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Clock size={17} color="#C4A962" /> Execuções Recentes do Agendador
          </h3>
          {overview.schedulerHistory.length === 0 ? (
            <p style={{ color: '#9CA3AF', fontSize: '0.85rem' }}>Nenhuma execução registrada ainda.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              {overview.schedulerHistory.slice(0, 6).map((run) => (
                <div
                  key={run.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.6rem 0.85rem',
                    borderRadius: '10px',
                    backgroundColor: '#0B0D12',
                    fontSize: '0.8rem',
                  }}
                >
                  <div>
                    <span style={{ color: '#FFFFFF', fontWeight: 600 }}>{run.schedulerSource}</span>
                    <span style={{ color: '#6B7280', marginLeft: '0.5rem' }}>{formatDateTimeBr(run.startedAt)}</span>
                  </div>
                  <div style={{ color: run.runStatus === 'success' ? '#34D399' : '#FBBF24', fontWeight: 600 }}>
                    {run.servicesChecked} svcs • {run.durationMs ?? 0}ms
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const KpiCard: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: number;
  color: string;
  onClick?: () => void;
}> = ({ icon, label, value, color, onClick }) => (
  <div
    onClick={onClick}
    style={{
      backgroundColor: '#12141A',
      border: '1px solid rgba(255,255,255,0.08)',
      borderRadius: '14px',
      padding: '1.1rem',
      cursor: onClick ? 'pointer' : 'default',
    }}
  >
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
      <span style={{ fontSize: '0.78rem', color: '#9CA3AF', fontWeight: 500 }}>{label}</span>
      {icon}
    </div>
    <div style={{ fontSize: '1.75rem', fontWeight: 800, color }}>{value}</div>
  </div>
);

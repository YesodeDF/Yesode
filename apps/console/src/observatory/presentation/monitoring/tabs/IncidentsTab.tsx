import React from 'react';
import { AlertTriangle, Mail } from 'lucide-react';
import {
  formatDateTimeBr,
  formatDurationSeconds,
  STATUS_COLORS,
  type ObservatoryOverviewPayload,
} from '../MonitoringTypes';

interface IncidentsTabProps {
  overview: ObservatoryOverviewPayload;
  onAcknowledgeIncident: (incidentId: number) => Promise<void>;
}

export const IncidentsTab: React.FC<IncidentsTabProps> = ({
  overview,
  onAcknowledgeIncident,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Incidents Timeline */}
      <div style={{ backgroundColor: '#12141A', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '16px', padding: '1.25rem' }}>
        <h2 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem', fontWeight: 700, color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertTriangle size={18} color="#C4A962" /> Histórico de Incidentes
        </h2>
        {overview.recentIncidents.length === 0 ? (
          <p style={{ color: '#9CA3AF', fontSize: '0.86rem' }}>Nenhum incidente registrado até o momento.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
            {overview.recentIncidents.map((inc) => {
              const badge =
                inc.status === 'resolved'
                  ? STATUS_COLORS.online
                  : STATUS_COLORS[inc.severity] || STATUS_COLORS.critical;
              return (
                <div
                  key={inc.id}
                  style={{
                    backgroundColor: '#0B0D12',
                    border: '1px solid rgba(255,255,255,0.06)',
                    borderRadius: '12px',
                    padding: '0.9rem 1rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                      <span style={{ padding: '0.15rem 0.5rem', borderRadius: '999px', fontSize: '0.68rem', fontWeight: 700, color: badge.text, backgroundColor: badge.bg, border: `1px solid ${badge.border}` }}>
                        {inc.status.toUpperCase()}
                      </span>
                      <strong style={{ color: '#C4A962', fontSize: '0.8rem' }}>{inc.serviceSlug}</strong>
                      <span style={{ color: '#6B7280', fontSize: '0.76rem' }}>
                        Aberto: {formatDateTimeBr(inc.openedAt)} • Duração: {formatDurationSeconds(inc.durationSeconds)}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.92rem', fontWeight: 600, color: '#FFFFFF' }}>{inc.title}</div>
                    <div style={{ fontSize: '0.8rem', color: '#9CA3AF', marginTop: '0.2rem' }}>{inc.identifiedCause}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <span style={{ fontSize: '0.76rem', color: '#9CA3AF' }}>Alertas: {inc.notificationsCount}</span>
                    {inc.status === 'open' && (
                      <button
                        onClick={() => onAcknowledgeIncident(inc.id)}
                        style={{ padding: '0.4rem 0.75rem', borderRadius: '8px', border: '1px solid rgba(196,169,98,0.4)', backgroundColor: 'rgba(196,169,98,0.14)', color: '#C4A962', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                      >
                        Reconhecer
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Email Notification Audit Log */}
      <div style={{ backgroundColor: '#12141A', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '16px', padding: '1.25rem' }}>
        <h2 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem', fontWeight: 700, color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Mail size={18} color="#C4A962" /> Auditoria de E-mails (`alerts@yesode.com`)
        </h2>
        {overview.notifications.length === 0 ? (
          <p style={{ color: '#9CA3AF', fontSize: '0.86rem' }}>Nenhum e-mail enviado ou suprimido ainda.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ textAlign: 'left', color: '#9CA3AF', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                  <th style={{ padding: '0.55rem' }}>Data</th>
                  <th style={{ padding: '0.55rem' }}>Tipo</th>
                  <th style={{ padding: '0.55rem' }}>Destinatário</th>
                  <th style={{ padding: '0.55rem' }}>Assunto & Motivo</th>
                  <th style={{ padding: '0.55rem' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {overview.notifications.map((n) => {
                  const statusColor =
                    n.deliveryStatus === 'sent'
                      ? '#34D399'
                      : n.deliveryStatus === 'failed_provider'
                      ? '#F87171'
                      : '#FBBF24';
                  return (
                    <tr key={n.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                      <td style={{ padding: '0.6rem 0.55rem', color: '#9CA3AF', whiteSpace: 'nowrap' }}>{formatDateTimeBr(n.createdAt)}</td>
                      <td style={{ padding: '0.6rem 0.55rem', color: '#E5E7EB' }}>{n.notificationType}</td>
                      <td style={{ padding: '0.6rem 0.55rem', color: '#D1D5DB' }}>{n.recipientEmail}</td>
                      <td style={{ padding: '0.6rem 0.55rem', color: '#FFFFFF' }}>
                        <div>{n.subject}</div>
                        <div style={{ fontSize: '0.73rem', color: '#9CA3AF' }}>{n.reason}</div>
                        {n.providerError && <div style={{ fontSize: '0.72rem', color: '#F87171' }}>Erro Resend: {n.providerError}</div>}
                      </td>
                      <td style={{ padding: '0.6rem 0.55rem', fontWeight: 700, color: statusColor }}>{n.deliveryStatus}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

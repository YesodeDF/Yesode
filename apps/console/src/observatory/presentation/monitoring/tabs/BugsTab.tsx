import React from 'react';
import { Bug, Check, EyeOff, Search } from 'lucide-react';
import { SERVICE_SLUGS } from '@/observatory/domain/entities/ObservatoryTypes';
import {
  formatDateTimeBr,
  STATUS_COLORS,
  type ErrorGroupRecord,
  type ErrorInvestigationStatus,
  type ErrorOccurrenceRecord,
  type ServiceSlug,
} from '../MonitoringTypes';

interface BugsTabProps {
  groups: ErrorGroupRecord[];
  selectedDetail: { group: ErrorGroupRecord; occurrences: ErrorOccurrenceRecord[] } | null;
  filterService: ServiceSlug | 'all';
  filterStatus: ErrorInvestigationStatus | 'all';
  filterSeverity: string;
  onFilterChange: (patch: { service?: ServiceSlug | 'all'; status?: ErrorInvestigationStatus | 'all'; severity?: string }) => void;
  onSelectGroup: (groupId: number) => Promise<void>;
  onUpdateStatus: (groupId: number, status: ErrorInvestigationStatus) => Promise<void>;
}

export const BugsTab: React.FC<BugsTabProps> = ({
  groups,
  selectedDetail,
  filterService,
  filterStatus,
  filterSeverity,
  onFilterChange,
  onSelectGroup,
  onUpdateStatus,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: '#FFFFFF' }}>
            Bugs, ExceÃ§Ãµes & DiagnÃ³stico Sanitizado
          </h2>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.84rem', color: '#9CA3AF' }}>
            Erros agrupados por fingerprint (Frontend + Backend HMAC), com classificaÃ§Ã£o contextual de cÃ¢mera/IndexedDB.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <select
            value={filterService}
            onChange={(e) => onFilterChange({ service: e.target.value as ServiceSlug | 'all' })}
            style={filterSelect}
          >
            <option value="all">Todos serviÃ§os</option>
            {SERVICE_SLUGS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            value={filterSeverity}
            onChange={(e) => onFilterChange({ severity: e.target.value })}
            style={filterSelect}
          >
            <option value="all">Todas severidades</option>
            <option value="critical">Critical</option>
            <option value="error">Error</option>
            <option value="warning">Warning</option>
            <option value="info">Info</option>
          </select>

          <select
            value={filterStatus}
            onChange={(e) => onFilterChange({ status: e.target.value as ErrorInvestigationStatus | 'all' })}
            style={filterSelect}
          >
            <option value="all">Todos status</option>
            <option value="open">Abertos</option>
            <option value="investigating">Investigando</option>
            <option value="resolved">Resolvidos</option>
            <option value="ignored">Ignorados</option>
          </select>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: selectedDetail ? '1.15fr 1fr' : '1fr', gap: '1.25rem' }}>
        {/* List */}
        <div style={{ backgroundColor: '#12141A', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '16px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {groups.length === 0 ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: '#9CA3AF', fontSize: '0.9rem' }}>
              <Bug size={28} color="#C4A962" style={{ marginBottom: '0.5rem' }} />
              <div>Nenhum erro encontrado com os filtros selecionados.</div>
            </div>
          ) : (
            groups.map((grp) => {
              const sev = STATUS_COLORS[grp.severity] || STATUS_COLORS.error;
              const isSelected = selectedDetail?.group.id === grp.id;
              return (
                <div
                  key={grp.id}
                  onClick={() => onSelectGroup(grp.id)}
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: '12px',
                    backgroundColor: isSelected ? 'rgba(196, 169, 98, 0.1)' : '#0B0D12',
                    border: isSelected ? '1px solid rgba(196, 169, 98, 0.45)' : '1px solid rgba(255,255,255,0.06)',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <span style={{ padding: '0.15rem 0.5rem', borderRadius: '999px', fontSize: '0.68rem', fontWeight: 700, color: sev.text, backgroundColor: sev.bg, border: `1px solid ${sev.border}` }}>
                        {grp.severity.toUpperCase()}
                      </span>
                      <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#C4A962' }}>{grp.serviceSlug}</span>
                      <span style={{ fontSize: '0.72rem', color: '#9CA3AF' }}>({grp.originChannel})</span>
                    </div>
                    <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#FFFFFF' }}>
                      {grp.occurrencesCount}x
                    </span>
                  </div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#FFFFFF', marginBottom: '0.2rem' }}>
                    {grp.errorName}: {grp.normalizedMessage}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: '#6B7280' }}>
                    <span>Rota: {grp.primaryRoute || '/'} â€¢ Status: {grp.investigationStatus}</span>
                    <span>Ãšltimo: {formatDateTimeBr(grp.lastSeenAt)}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Detail Drawer */}
        {selectedDetail && (
          <div style={{ backgroundColor: '#12141A', border: '1px solid rgba(196, 169, 98, 0.3)', borderRadius: '16px', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <div style={{ fontSize: '0.74rem', color: '#C4A962', fontWeight: 700 }}>
                FINGERPRINT {selectedDetail.group.fingerprint.slice(0, 12)}
              </div>
              <h3 style={{ margin: '0.25rem 0', fontSize: '1.05rem', color: '#FFFFFF' }}>
                {selectedDetail.group.errorName}
              </h3>
              <p style={{ margin: 0, fontSize: '0.84rem', color: '#D1D5DB' }}>
                {selectedDetail.group.normalizedMessage}
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <ActionPill icon={<Search size={13} />} label="Investigando" onClick={() => onUpdateStatus(selectedDetail.group.id, 'investigating')} />
              <ActionPill icon={<Check size={13} />} label="Resolvido" color="#34D399" onClick={() => onUpdateStatus(selectedDetail.group.id, 'resolved')} />
              <ActionPill icon={<EyeOff size={13} />} label="Ignorar" color="#9CA3AF" onClick={() => onUpdateStatus(selectedDetail.group.id, 'ignored')} />
            </div>

            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#FFFFFF' }}>
              Ãšltimas Amostras ({selectedDetail.occurrences.length})
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '420px', overflowY: 'auto' }}>
              {selectedDetail.occurrences.map((occ) => (
                <div key={occ.id} style={{ backgroundColor: '#0B0D12', borderRadius: '10px', padding: '0.8rem', border: '1px solid rgba(255,255,255,0.06)', fontSize: '0.78rem' }}>
                  <div style={{ color: '#9CA3AF', marginBottom: '0.35rem' }}>
                    {formatDateTimeBr(occ.occurredAt)} â€¢ {occ.browserAgentSummary || 'N/A'} â€¢ Release: {occ.releaseVersion || 'â€”'}
                  </div>
                  <div style={{ color: '#F3F4F6', marginBottom: '0.4rem' }}>{occ.sanitizedMessage}</div>
                  {occ.sanitizedStack && (
                    <pre style={{ margin: 0, padding: '0.6rem', borderRadius: '6px', backgroundColor: '#050608', color: '#FCA5A5', fontSize: '0.7rem', overflowX: 'auto', whiteSpace: 'pre-wrap' }}>
                      {occ.sanitizedStack}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const filterSelect: React.CSSProperties = {
  backgroundColor: '#12141A',
  color: '#F3F4F6',
  border: '1px solid rgba(255,255,255,0.14)',
  borderRadius: '8px',
  padding: '0.45rem 0.75rem',
  fontSize: '0.82rem',
};

const ActionPill: React.FC<{ icon: React.ReactNode; label: string; color?: string; onClick: () => void }> = ({
  icon,
  label,
  color = '#C4A962',
  onClick,
}) => (
  <button
    onClick={onClick}
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '0.35rem',
      padding: '0.4rem 0.7rem',
      borderRadius: '8px',
      border: `1px solid ${color}45`,
      backgroundColor: `${color}15`,
      color,
      fontSize: '0.78rem',
      fontWeight: 600,
      cursor: 'pointer',
    }}
  >
    {icon} {label}
  </button>
);

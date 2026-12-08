import React from 'react';
import { BarChart3, ExternalLink, Globe, MousePointerClick, Smartphone, Users } from 'lucide-react';
import { SERVICE_SLUGS } from '@/observatory/domain/entities/ObservatoryTypes';
import { formatDateTimeBr, type AnalyticsSummaryResponse, type ServiceSlug } from '../MonitoringTypes';

interface AnalyticsTabProps {
  analytics: AnalyticsSummaryResponse | null;
  periodDays: number;
  selectedService: ServiceSlug | 'all';
  isLoading: boolean;
  onChangePeriod: (days: number) => void;
  onChangeService: (svc: ServiceSlug | 'all') => void;
}

export const AnalyticsTab: React.FC<AnalyticsTabProps> = ({
  analytics,
  periodDays,
  selectedService,
  isLoading,
  onChangePeriod,
  onChangeService,
}) => {
  const dailyByDate = React.useMemo(() => {
    if (!analytics) return [];
    const map = new Map<string, { date: string; pageviews: number; uniqueVisitors: number; hasOnlyLegacy: boolean }>();
    for (const row of analytics.dailySeries) {
      const cur = map.get(row.date) || { date: row.date, pageviews: 0, uniqueVisitors: 0, hasOnlyLegacy: true };
      if (row.pageviews !== null) {
        cur.pageviews += row.pageviews;
        cur.hasOnlyLegacy = false;
      }
      cur.uniqueVisitors += row.uniqueVisitors;
      map.set(row.date, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [analytics]);

  const maxViews = Math.max(1, ...dailyByDate.map((d) => (d.hasOnlyLegacy ? d.uniqueVisitors : d.pageviews)));
  const hasDevices =
    analytics &&
    analytics.deviceBreakdown.mobile !== null &&
    analytics.deviceBreakdown.tablet !== null &&
    analytics.deviceBreakdown.desktop !== null;
  const totalDevices = hasDevices
    ? Math.max(
        1,
        (analytics.deviceBreakdown.mobile || 0) +
          (analytics.deviceBreakdown.tablet || 0) +
          (analytics.deviceBreakdown.desktop || 0)
      )
    : 1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Filters */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: '#FFFFFF' }}>
            Analytics & Tráfego Consolidado (LGPD)
          </h2>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.84rem', color: '#9CA3AF' }}>
            Pseudonimização diária via HMAC sem IP puro + histórico perpétuo em rollups + sync somente-leitura do Moven.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <select
            value={selectedService}
            onChange={(e) => onChangeService(e.target.value as ServiceSlug | 'all')}
            style={selectStyle}
          >
            <option value="all">Todas as aplicações</option>
            {SERVICE_SLUGS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          {[1, 7, 30, 90].map((d) => (
            <button
              key={d}
              onClick={() => onChangePeriod(d)}
              style={{
                padding: '0.45rem 0.85rem',
                borderRadius: '8px',
                border: periodDays === d ? '1px solid #C4A962' : '1px solid rgba(255,255,255,0.12)',
                backgroundColor: periodDays === d ? 'rgba(196, 169, 98, 0.18)' : '#12141A',
                color: periodDays === d ? '#C4A962' : '#D1D5DB',
                fontWeight: 600,
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
            >
              {d === 1 ? 'Hoje' : `${d}d`}
            </button>
          ))}
        </div>
      </div>

      {isLoading || !analytics ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: '#9CA3AF' }}>Carregando métricas de tráfego...</div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
            <StatBox icon={<Users size={18} color="#C4A962" />} label="Visitantes Únicos" value={analytics.totalUniqueVisitors.toLocaleString('pt-BR')} />
            <StatBox
              icon={<BarChart3 size={18} color="#38BDF8" />}
              label="Pageviews"
              value={
                analytics.totalPageviews !== null
                  ? analytics.totalPageviews.toLocaleString('pt-BR') + (analytics.hasLegacyUnavailablePageviews ? ' *' : '')
                  : 'Indisponível (legado)'
              }
            />
            <StatBox icon={<MousePointerClick size={18} color="#34D399" />} label="Interesses (Moven)" value={analytics.totalEngagedInterests.toLocaleString('pt-BR')} />
            <StatBox
              icon={<Smartphone size={18} color="#A78BFA" />}
              label="Mobile vs Desktop"
              value={
                hasDevices
                  ? `${Math.round(((analytics.deviceBreakdown.mobile || 0) / totalDevices) * 100)}% / ${Math.round(((analytics.deviceBreakdown.desktop || 0) / totalDevices) * 100)}%`
                  : 'Indisponível (legado)'
              }
            />
          </div>

          {analytics.hasLegacyUnavailablePageviews && (
            <div style={{ padding: '0.65rem 0.9rem', borderRadius: '10px', backgroundColor: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.25)', color: '#BAE6FD', fontSize: '0.78rem' }}>
              * Nota de fidelidade: O histórico legado do Moven (<code>site_analytics</code>) registra apenas primeiras visitas únicas e interesses, sem total de pageviews ou dispositivos. Dias legados aparecem como indisponíveis até a coleta nativa do Observatory.
            </div>
          )}

          {/* Daily Evolution Chart */}
          <div style={{ backgroundColor: '#12141A', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '16px', padding: '1.25rem' }}>
            <h3 style={{ margin: '0 0 1rem 0', fontSize: '0.98rem', fontWeight: 700, color: '#FFFFFF' }}>
              Evolução Diária (Pageviews vs Únicos)
            </h3>
            {dailyByDate.length === 0 ? (
              <p style={{ color: '#9CA3AF', fontSize: '0.85rem' }}>Sem visitas registradas neste período.</p>
            ) : (
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', height: '160px', paddingTop: '1rem', overflowX: 'auto' }}>
                {dailyByDate.map((day) => {
                  const val = day.hasOnlyLegacy ? day.uniqueVisitors : day.pageviews;
                  const pct = Math.max(6, Math.round((val / maxViews) * 100));
                  return (
                    <div
                      key={day.date}
                      title={`${day.date}: ${day.hasOnlyLegacy ? 'Pageviews indisponíveis (legado)' : `${day.pageviews} pageviews`} / ${day.uniqueVisitors} únicos`}
                      style={{ flex: '1 1 20px', minWidth: '18px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', height: '100%', justifyContent: 'flex-end' }}
                    >
                      <div style={{ width: '100%', maxWidth: '28px', height: `${pct}%`, background: day.hasOnlyLegacy ? 'linear-gradient(180deg, #38BDF8 0%, rgba(56,189,248,0.3) 100%)' : 'linear-gradient(180deg, #C4A962 0%, rgba(196,169,98,0.35) 100%)', borderRadius: '4px 4px 0 0' }} />
                      <span style={{ fontSize: '0.65rem', color: '#6B7280' }}>{day.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Powered by Yesode Acquisition */}
          <div style={{ backgroundColor: '#12141A', border: '1px solid rgba(196, 169, 98, 0.25)', borderRadius: '16px', padding: '1.25rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '0.9rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <ExternalLink size={16} color="#C4A962" /> Descoberta via &ldquo;Powered by Yesode&rdquo;
                </h3>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.78rem', color: '#9CA3AF' }}>
                  Visitantes que clicaram no selo Yesode em Wedding, Moven ou See You e exploraram o site institucional.
                </p>
              </div>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#C4A962', padding: '0.25rem 0.65rem', borderRadius: '999px', backgroundColor: 'rgba(196, 169, 98, 0.14)', border: '1px solid rgba(196, 169, 98, 0.3)' }}>
                {(analytics.poweredByBreakdown || []).reduce((acc, item) => acc + item.uniqueVisitors, 0)} únicos / {(analytics.poweredByBreakdown || []).reduce((acc, item) => acc + item.clicks, 0)} visualizações
              </span>
            </div>

            {!analytics.poweredByBreakdown || analytics.poweredByBreakdown.length === 0 ? (
              <p style={{ color: '#9CA3AF', fontSize: '0.84rem', margin: 0 }}>
                Nenhum clique vindo dos selos Powered by Yesode registrado neste período.
              </p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.9rem' }}>
                {analytics.poweredByBreakdown.map((origin) => (
                  <div key={origin.originService} style={{ backgroundColor: '#08090C', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px', padding: '0.95rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                      <strong style={{ color: '#FFFFFF', fontSize: '0.92rem' }}>{origin.originService}</strong>
                      <span style={{ fontSize: '0.74rem', color: '#34D399', fontWeight: 700 }}>
                        {origin.uniqueVisitors} únicos · {origin.clicks} views
                      </span>
                    </div>
                    <div style={{ fontSize: '0.74rem', color: '#9CA3AF', marginBottom: '0.55rem' }}>
                      Último clique: {formatDateTimeBr(origin.lastClickAt)}
                    </div>
                    {origin.discoveredRoutes.length > 0 && (() => {
                      const normalizedMap = new Map<string, number>();
                      for (const r of origin.discoveredRoutes) {
                        const stripped = r.label.replace(/^\/(pt|en|es)(?=\/|$)/i, '') || '/';
                        const cleanLabel = stripped === '/' ? 'Home (Página Inicial)' : stripped;
                        normalizedMap.set(cleanLabel, (normalizedMap.get(cleanLabel) || 0) + r.count);
                      }
                      const cleanRoutes = Array.from(normalizedMap.entries()).map(([label, count]) => ({ label, count }));
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '0.5rem' }}>
                          {cleanRoutes.map((r) => (
                            <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: '#D1D5DB' }}>
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '185px' }}>{r.label}</span>
                              <strong style={{ color: '#C4A962' }}>{r.count}</strong>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Breakdowns */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
            <TopListCard title="Aplicações no Período" items={analytics.byService.map((s) => ({ label: `${s.serviceSlug} (${s.uniqueVisitors} únicos${s.pageviews === null ? ' • pvs legado indisp.' : ''})`, count: s.pageviews ?? s.uniqueVisitors }))} />
            <TopListCard title="Páginas Mais Acessadas" items={analytics.topRoutes} />
            <TopListCard title="Origens de Tráfego" items={analytics.topSources} icon={<Globe size={15} color="#C4A962" />} />
            <TopListCard title="Campanhas & QR Codes" items={analytics.topCampaigns} />
          </div>
        </>
      )}
    </div>
  );
};

const selectStyle: React.CSSProperties = {
  backgroundColor: '#12141A',
  color: '#F3F4F6',
  border: '1px solid rgba(255,255,255,0.14)',
  borderRadius: '8px',
  padding: '0.45rem 0.75rem',
  fontSize: '0.82rem',
};

const StatBox: React.FC<{ icon: React.ReactNode; label: string; value: string }> = ({ icon, label, value }) => (
  <div style={{ backgroundColor: '#12141A', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '14px', padding: '1.1rem' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
      <span style={{ fontSize: '0.78rem', color: '#9CA3AF' }}>{label}</span>
      {icon}
    </div>
    <div style={{ fontSize: '1.55rem', fontWeight: 800, color: '#FFFFFF' }}>{value}</div>
  </div>
);

const TopListCard: React.FC<{ title: string; items: Array<{ label: string; count: number }>; icon?: React.ReactNode }> = ({
  title,
  items,
  icon,
}) => (
  <div style={{ backgroundColor: '#12141A', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '14px', padding: '1.1rem' }}>
    <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.92rem', fontWeight: 700, color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
      {icon} {title}
    </h4>
    {items.length === 0 ? (
      <p style={{ margin: 0, fontSize: '0.8rem', color: '#6B7280' }}>Sem dados registrados.</p>
    ) : (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
        {items.slice(0, 8).map((item, idx) => (
          <div key={`${item.label}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', padding: '0.35rem 0.5rem', backgroundColor: '#0B0D12', borderRadius: '6px' }}>
            <span style={{ color: '#D1D5DB', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '75%' }}>{item.label}</span>
            <strong style={{ color: '#C4A962' }}>{item.count}</strong>
          </div>
        ))}
      </div>
    )}
  </div>
);

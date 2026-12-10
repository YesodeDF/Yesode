import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlertTriangle, ArrowUpRight, Bell, Briefcase, CheckCircle2, DollarSign, RefreshCw, TrendingUp } from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import type { ExecutiveOverview } from './OverviewRepository';

export const OverviewPage: React.FC = () => {
  const [data, setData] = useState<ExecutiveOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch('/api/internal/os?action=overview');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Falha ao carregar Overview.');
      setData(json as ExecutiveOverview);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar dados.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const markRead = async (id: number) => {
    await adminFetch('/api/internal/os?action=notification-read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    void load();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Yesode Internal OS — Overview
          </h1>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            Pendências operacionais, pipeline comercial, caixa gerencial e saúde do ecossistema.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.55rem 0.9rem',
            borderRadius: '8px',
            border: '1px solid var(--border-strong)',
            background: 'var(--bg-surface)',
            color: 'var(--text-primary)',
            fontSize: '0.84rem',
            cursor: 'pointer',
          }}
        >
          <RefreshCw size={15} /> Atualizar
        </button>
      </div>

      {loading && <div style={{ color: 'var(--text-muted)' }}>Carregando indicadores persistidos...</div>}
      {error && (
        <div style={{ padding: '0.9rem', borderRadius: '10px', background: 'rgba(239,68,68,0.12)', color: 'var(--color-danger)' }}>
          {error}
        </div>
      )}

      {data && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
            <KpiCard
              title="Pipeline Aberto"
              value={`R$ ${data.kpis.openPipelineValueBrl}`}
              sub={`${data.kpis.openOpportunitiesCount} abertas · ${data.kpis.stalledOpportunitiesCount} paradas`}
              icon={<TrendingUp size={18} color="var(--accent-primary)" />}
              to="/crm"
            />
            <KpiCard
              title="Projetos & Tarefas"
              value={`${data.kpis.activeProjectsCount} ativos`}
              sub={`${data.kpis.atRiskProjectsCount} em risco · ${data.kpis.overdueTasksCount} tarefas vencidas`}
              icon={<Briefcase size={18} color="#a78bfa" />}
              to="/projects"
            />
            <KpiCard
              title="Caixa Realizado (BRL)"
              value={`R$ ${data.cashflow.netRealized}`}
              sub={`Recebível vencido: R$ ${data.cashflow.overdueReceivablesAmount}`}
              icon={<DollarSign size={18} color="var(--color-success)" />}
              to="/finance"
            />
            <KpiCard
              title="Clientes Ativos"
              value={`${data.kpis.activeClientsCount}`}
              sub={`${data.kpis.overdueReceivablesCount} recebíveis vencidos`}
              icon={<CheckCircle2 size={18} color="#b45309" />}
              to="/clients"
            />
          </div>

          <div className="ys-grid-2col">
            <section style={panelStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <h2 style={panelTitleStyle}>
                  <Bell size={16} color="var(--accent-primary)" /> Notificações ({data.kpis.unreadNotificationsCount} não lidas)
                </h2>
              </div>
              {data.notifications.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Nenhuma notificação pendente.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {data.notifications.map((n) => (
                    <div
                      key={n.id}
                      style={{
                        padding: '0.65rem',
                        borderRadius: '8px',
                        background: n.isRead ? 'var(--bg-elevated)' : 'rgba(56,189,248,0.08)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>{n.title}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{n.message}</div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        {n.targetRoute && (
                          <Link to={n.targetRoute} style={{ color: 'var(--accent-primary)', fontSize: '0.78rem' }}>
                            <ArrowUpRight size={15} />
                          </Link>
                        )}
                        {!n.isRead && (
                          <button
                            type="button"
                            onClick={() => void markRead(n.id)}
                            style={{
                              fontSize: '0.72rem',
                              padding: '0.2rem 0.5rem',
                              borderRadius: '6px',
                              border: '1px solid var(--border-strong)',
                              background: 'transparent',
                              color: 'var(--text-secondary)',
                              cursor: 'pointer',
                            }}
                          >
                            Lida
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section style={panelStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <h2 style={panelTitleStyle}>
                  <Activity size={16} color="var(--color-success)" /> Observatory (Saúde Técnica)
                </h2>
                <Link to="/monitoring" style={{ fontSize: '0.78rem', color: 'var(--accent-primary)', textDecoration: 'none' }}>
                  Abrir Observatory →
                </Link>
              </div>
              {data.observatoryServices.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Nenhum serviço ativo no Observatory.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {data.observatoryServices.map((s) => (
                    <div
                      key={s.slug}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '0.55rem 0.75rem',
                        borderRadius: '8px',
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-subtle)',
                        fontSize: '0.83rem',
                      }}
                    >
                      <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{s.displayName}</span>
                      <span style={{ color: s.currentStatus === 'online' ? 'var(--color-success)' : '#b45309' }}>
                        {s.currentStatus === 'offline' && <AlertTriangle size={12} style={{ marginRight: 4 }} />}
                        {s.currentStatus} {s.lastHttpLatencyMs != null ? `(${s.lastHttpLatencyMs}ms)` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
};

const panelStyle: React.CSSProperties = {
  background: 'var(--bg-surface)',
  border: '1px solid var(--border-subtle)',
  borderRadius: '12px',
  padding: '1.1rem',
};

const panelTitleStyle: React.CSSProperties = {
  margin: 0,
  fontSize: '0.95rem',
  fontWeight: 600,
  color: 'var(--text-primary)',
  display: 'flex',
  alignItems: 'center',
  gap: '0.45rem',
};

const KpiCard: React.FC<{ title: string; value: string; sub: string; icon: React.ReactNode; to: string }> = ({
  title,
  value,
  sub,
  icon,
  to,
}) => (
  <Link
    to={to}
    style={{
      textDecoration: 'none',
      background: 'var(--bg-surface)',
      border: '1px solid var(--border-subtle)',
      borderRadius: '12px',
      padding: '1rem',
      display: 'flex',
      flexDirection: 'column',
      gap: '0.35rem',
    }}
  >
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
      <span>{title}</span>
      {icon}
    </div>
    <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)' }}>{value}</div>
    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{sub}</div>
  </Link>
);

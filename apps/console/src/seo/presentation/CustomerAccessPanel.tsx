import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import { ConfirmActionDialog } from '@/presentation/components/ConfirmActionDialog';
import { useToast } from '@/presentation/components/ToastProvider';
import { translateConsoleApiError, useConsoleLang } from '@/i18n/consoleLocale';

interface CustomerAccessCompany {
  id: number;
  name: string;
  enabled: boolean;
  plan_tier?: 'starter' | 'growth' | 'enterprise';
  max_projects?: number;
  monthly_audit_limit?: number;
  max_pages_per_audit?: number;
  audits_used_current_period?: number;
}

interface CustomerGrant {
  company_id: number;
  property_id: number;
  granted_at: string;
  property_name?: string;
  base_url?: string;
}

interface EligibleProperty {
  id: number;
  name: string;
  base_url: string;
  verification_status: string;
}

interface AccessAuditEntry {
  id: number;
  actor_email: string;
  entity_id: string;
  action: string;
  summary_json: Record<string, unknown>;
  created_at: string;
}

export const CustomerAccessPanel: React.FC = () => {
  const toast = useToast();
  const { lang } = useConsoleLang();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [companies, setCompanies] = useState<CustomerAccessCompany[]>([]);
  const [grants, setGrants] = useState<CustomerGrant[]>([]);
  const [eligibleProperties, setEligibleProperties] = useState<EligibleProperty[]>([]);
  const [history, setHistory] = useState<AccessAuditEntry[]>([]);
  const [search, setSearch] = useState('');
  const [selectedPropertyByCompany, setSelectedPropertyByCompany] = useState<Record<number, number>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    payload: Record<string, unknown>;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch('/api/seo?action=customer-access&limit=100&offset=0');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errObj = translateConsoleApiError(lang, data, 'Falha ao carregar acesso comercial.');
        setError(errObj.hint ? `${errObj.title} ${errObj.hint}` : errObj.title);
        return;
      }
      setCompanies(Array.isArray(data.companies) ? data.companies : []);
      setGrants(Array.isArray(data.grants) ? data.grants : []);
      setEligibleProperties(Array.isArray(data.eligibleProperties) ? data.eligibleProperties : []);
      setHistory(Array.isArray(data.history) ? data.history : []);
    } catch {
      setError('Falha ao carregar controle de acesso comercial do Search Intelligence.');
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void load();
  }, [load]);

  const executeMutation = async (payload: Record<string, unknown>, key: string) => {
    setBusyKey(key);
    try {
      const res = await adminFetch('/api/seo?action=customer-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errObj = translateConsoleApiError(lang, data, 'Falha ao atualizar acesso comercial.');
        toast.error(errObj.hint ? `${errObj.title} ${errObj.hint}` : errObj.title);
        return;
      }
      toast.success('Configuração comercial atualizada com sucesso.');
      await load();
    } catch {
      toast.error('Erro de comunicação ao atualizar acesso.');
    } finally {
      setBusyKey(null);
      setConfirmState(null);
    }
  };

  const filteredCompanies = companies.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || String(c.id).includes(q);
  });

  const assignedPropertyIds = new Set(grants.map((g) => Number(g.property_id)));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0 }}>Contratação Manual — Search Intelligence</h2>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Habilite empresas no Portal, defina quotas mensais e vincule apenas propriedades verificadas e públicas.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar empresa..."
            className="ys-input"
            style={{ width: '220px' }}
            aria-label="Filtrar empresas"
          />
          <button
            type="button"
            onClick={() => void load()}
            className="ys-btn ys-btn-secondary"
            disabled={loading}
          >
            <RefreshCw size={14} />
            Atualizar
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" style={{ padding: '0.85rem 1rem', borderRadius: '8px', background: 'rgba(248, 113, 113, 0.14)', border: '1px solid rgba(248, 113, 113, 0.45)', color: '#fecaca' }}>
          {error}
        </div>
      )}

      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>Carregando empresas e concessões...</p>
      ) : filteredCompanies.length === 0 ? (
        <p style={{ color: 'var(--text-muted)' }}>Nenhuma empresa encontrada.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {filteredCompanies.map((company) => {
            const companyGrants = grants.filter((g) => Number(g.company_id) === Number(company.id));
            const availableProps = eligibleProperties.filter((p) => !assignedPropertyIds.has(Number(p.id)));
            const chosenPropId = selectedPropertyByCompany[company.id] ?? (availableProps[0]?.id || 0);

            return (
              <div
                key={company.id}
                style={{
                  padding: '1rem 1.15rem',
                  borderRadius: '10px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-surface)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.85rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <strong style={{ fontSize: '0.98rem' }}>{company.name}</strong>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>#{company.id}</span>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '0.15rem 0.5rem',
                          borderRadius: '999px',
                          background: company.enabled ? 'rgba(34, 197, 94, 0.16)' : 'rgba(148, 163, 184, 0.16)',
                          color: company.enabled ? '#4ade80' : 'var(--text-muted)',
                        }}
                      >
                        {company.enabled ? 'Habilitado' : 'Desabilitado'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                      Plano: <strong>{company.plan_tier || 'starter'}</strong> · Auditorias/mês:{' '}
                      {company.audits_used_current_period ?? 0}/{company.monthly_audit_limit ?? 4} · Máx. projetos:{' '}
                      {company.max_projects ?? 1}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      disabled={busyKey === `toggle-${company.id}`}
                      onClick={() =>
                        setConfirmState({
                          title: company.enabled ? 'Desabilitar Search Intelligence?' : 'Habilitar Search Intelligence?',
                          description: company.enabled
                            ? `O acesso da empresa "${company.name}" ao workspace do Portal será bloqueado imediatamente.`
                            : `A empresa "${company.name}" passará a ter acesso ao workspace Search Intelligence no Portal.`,
                          confirmLabel: company.enabled ? 'Desabilitar' : 'Habilitar',
                          payload: {
                            companyId: company.id,
                            operation: company.enabled ? 'disable' : 'enable',
                          },
                        })
                      }
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.45rem 0.8rem',
                        borderRadius: '8px',
                        border: '1px solid var(--border-subtle)',
                        background: company.enabled ? 'rgba(248, 113, 113, 0.14)' : 'rgba(34, 197, 94, 0.14)',
                        color: company.enabled ? '#fca5a5' : '#86efac',
                        cursor: 'pointer',
                        fontSize: '0.82rem',
                        fontWeight: 600,
                      }}
                    >
                      {company.enabled ? <ShieldAlert size={14} /> : <ShieldCheck size={14} />}
                      {company.enabled ? 'Desabilitar' : 'Habilitar'}
                    </button>
                  </div>
                </div>

                {/* Concessões de propriedade */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                    Propriedades concedidas ({companyGrants.length})
                  </div>
                  {companyGrants.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                      {companyGrants.map((g) => (
                        <div
                          key={g.property_id}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.45rem',
                            padding: '0.35rem 0.65rem',
                            borderRadius: '8px',
                            border: '1px solid var(--border-subtle)',
                            fontSize: '0.8rem',
                          }}
                        >
                          <CheckCircle2 size={13} color="#4ade80" />
                          <span>{g.property_name || `Prop #${g.property_id}`}</span>
                          <button
                            type="button"
                            aria-label={`Revogar propriedade ${g.property_name || g.property_id}`}
                            onClick={() =>
                              setConfirmState({
                                title: 'Revogar propriedade?',
                                description: `A empresa "${company.name}" perderá acesso à propriedade "${g.property_name || g.property_id}".`,
                                confirmLabel: 'Revogar',
                                payload: {
                                  companyId: company.id,
                                  propertyId: g.property_id,
                                  operation: 'revoke',
                                },
                              })
                            }
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: '#fca5a5',
                              cursor: 'pointer',
                              padding: '0.1rem',
                              display: 'inline-flex',
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {company.enabled && availableProps.length > 0 && (
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      <select
                        value={chosenPropId}
                        onChange={(e) =>
                          setSelectedPropertyByCompany((prev) => ({
                            ...prev,
                            [company.id]: Number(e.target.value),
                          }))
                        }
                        className="ys-input"
                        style={{ maxWidth: '320px' }}
                        aria-label={`Selecionar propriedade para ${company.name}`}
                      >
                        {availableProps.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.base_url} · {p.verification_status})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!chosenPropId || busyKey === `grant-${company.id}`}
                        onClick={() =>
                          setConfirmState({
                            title: 'Conceder acesso à propriedade?',
                            description: `A empresa "${company.name}" passará a visualizar auditorias concluídas a partir da concessão.`,
                            confirmLabel: 'Conceder acesso',
                            payload: {
                              companyId: company.id,
                              propertyId: chosenPropId,
                              operation: 'grant',
                            },
                          })
                        }
                        className="ys-btn ys-btn-primary"
                      >
                        Conceder Propriedade
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {history.length > 0 && (
        <div style={{ marginTop: '0.5rem' }}>
          <h3 style={{ fontSize: '0.92rem', fontWeight: 700, marginBottom: '0.5rem' }}>Histórico de alterações</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {history.slice(0, 10).map((item) => (
              <div key={item.id}>
                <span>{new Date(item.created_at).toLocaleString()}</span> · <strong>{item.action}</strong> · Empresa #{item.entity_id} · por {item.actor_email}
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmActionDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirmar'}
        cancelLabel="Cancelar"
        loading={Boolean(busyKey)}
        onCancel={() => {
          if (!busyKey) setConfirmState(null);
        }}
        onConfirm={() => {
          if (confirmState) {
            void executeMutation(confirmState.payload, String(confirmState.payload.operation));
          }
        }}
      />
    </div>
  );
};

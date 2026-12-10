import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  ClipboardCheck,
  ExternalLink,
  FileBarChart2,
  KeyRound,
  Save,
} from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import { useToast } from '@/presentation/components/ToastProvider';
import { sanitizeDomainInput } from '@/presentation/forms/formMasks';
import { useActiveClientTabs } from './ActiveClientContext';
import { ClientAccessTab } from './ClientAccessTab';
import { ClientNotesDecisionsTab } from './ClientNotesDecisionsTab';
import { ClientReportsTab } from './ClientReportsTab';
import type { ClientDetailPayload } from './clientWorkspaceTypes';

type WorkspaceTab = 'overview' | 'access' | 'reports' | 'decisions' | 'operations';

export const ClientWorkspacePage: React.FC = () => {
  const { clientId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const { openClient } = useActiveClientTabs();

  const numericId = Number(clientId);
  const tabParam = (searchParams.get('tab') || 'overview') as WorkspaceTab;
  const activeTab: WorkspaceTab = ['overview', 'access', 'reports', 'decisions', 'operations'].includes(tabParam)
    ? tabParam
    : 'overview';

  const [detail, setDetail] = useState<ClientDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openingPreview, setOpeningPreview] = useState(false);

  const [editName, setEditName] = useState('');
  const [editSegment, setEditSegment] = useState('');
  const [editDomain, setEditDomain] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingOverview, setSavingOverview] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!Number.isInteger(numericId) || numericId <= 0) {
      setError('Cliente inválido.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch(`/api/internal/os?action=client-detail&id=${numericId}`);
      const data = (await res.json().catch(() => null)) as ClientDetailPayload & { error?: string } | null;
      if (!res.ok || !data?.company) {
        throw new Error(data?.error || 'Cliente não encontrado.');
      }
      setDetail(data);
      setEditName(data.company.name || '');
      setEditSegment(data.company.segment || '');
      setEditDomain(data.company.domain || '');
      setEditNotes(data.company.notes || '');
      openClient({ id: Number(data.company.id), name: data.company.name });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar cliente.');
    } finally {
      setLoading(false);
    }
  }, [numericId, openClient]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const setTab = (next: WorkspaceTab) => {
    setSearchParams(next === 'overview' ? {} : { tab: next });
  };

  const handleOpenPreview = async () => {
    setOpeningPreview(true);
    try {
      const res = await adminFetch('/api/internal/os?action=portal-admin-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId: numericId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.previewUrl) {
        window.open(String(data.previewUrl), '_blank', 'noopener,noreferrer');
        toast.success('Preview do Portal aberto', `Visualizando visão de ${data.companyName}`);
      } else {
        toast.error(data?.error || 'Erro ao abrir preview do Portal.');
      }
    } finally {
      setOpeningPreview(false);
    }
  };

  const handleSaveOverview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) {
      toast.warning('Informe o nome do cliente.');
      return;
    }
    setSavingOverview(true);
    try {
      const res = await adminFetch('/api/internal/os?action=client-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: numericId,
          name: editName.trim(),
          segment: editSegment.trim(),
          domain: editDomain ? sanitizeDomainInput(editDomain) : '',
          notes: editNotes,
        }),
      });
      if (res.ok) {
        toast.success('Dados do cliente atualizados');
        await loadDetail();
      } else {
        toast.error('Erro ao atualizar dados do cliente.');
      }
    } finally {
      setSavingOverview(false);
    }
  };

  if (loading && !detail) {
    return <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Carregando workspace do cliente...</div>;
  }
  if (error || !detail) {
    return (
      <div className="ys-card" style={{ color: 'var(--color-danger)', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div>{error || 'Cliente não encontrado.'}</div>
        <Link to="/clients" className="ys-btn" style={{ alignSelf: 'flex-start', textDecoration: 'none' }}>
          <ArrowLeft size={14} /> Voltar para Clientes
        </Link>
      </div>
    );
  }

  const tabs: Array<{ key: WorkspaceTab; label: string; icon: React.ReactNode }> = [
    { key: 'overview', label: 'Resumo & Contatos', icon: <Building2 size={14} /> },
    { key: 'access', label: `Acessos & Portal (${detail.portal.members.length})`, icon: <KeyRound size={14} /> },
    { key: 'reports', label: `Reports (${detail.reports.length})`, icon: <FileBarChart2 size={14} /> },
    {
      key: 'decisions',
      label: `Anotações & Decisões (${detail.notes.length + detail.decisions.length})`,
      icon: <ClipboardCheck size={14} />,
    },
    {
      key: 'operations',
      label: `Projetos & Financeiro (${detail.projects.length})`,
      icon: <Briefcase size={14} />,
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.9rem' }}>
        <div>
          <Link
            to="/clients"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', color: 'var(--text-muted)', textDecoration: 'none', marginBottom: '0.35rem' }}
          >
            <ArrowLeft size={13} /> Voltar à Carteira de Clientes
          </Link>
          <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            {detail.company.name}
          </h1>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
            {[detail.company.segment, detail.company.domain].filter(Boolean).join(' · ') || 'Cliente ativo'}
            {' · '}
            {detail.projects.length} projeto(s) · {detail.portal.requests.length} chamado(s) no Portal
          </div>
        </div>

        <button
          type="button"
          disabled={openingPreview}
          onClick={() => void handleOpenPreview()}
          className="ys-btn ys-btn-primary"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
        >
          <ExternalLink size={14} />
          {openingPreview ? 'Abrindo Preview...' : 'Abrir Portal como Cliente'}
        </button>
      </div>

      <div className="ys-tabs-scroll" style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.5rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid var(--border-strong)',
              background: activeTab === t.key ? 'var(--accent-primary)' : 'var(--bg-surface)',
              color: activeTab === t.key ? 'var(--accent-on-primary)' : 'var(--text-primary)',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
          <form onSubmit={handleSaveOverview} className="ys-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Dados da Conta
            </h2>
            <input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="Nome do cliente *"
              className="ys-input"
            />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              <input
                value={editSegment}
                onChange={(e) => setEditSegment(e.target.value)}
                placeholder="Segmento"
                className="ys-input"
              />
              <input
                value={editDomain}
                onChange={(e) => setEditDomain(e.target.value)}
                onBlur={() => setEditDomain((d) => sanitizeDomainInput(d))}
                placeholder="Domínio"
                className="ys-input"
              />
            </div>
            <textarea
              rows={3}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              placeholder="Contexto geral da conta..."
              className="ys-input"
            />
            <button type="submit" disabled={savingOverview} className="ys-btn ys-btn-primary" style={{ alignSelf: 'flex-start' }}>
              <Save size={14} /> {savingOverview ? 'Salvando...' : 'Salvar Dados'}
            </button>
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="ys-card">
              <h3 style={{ margin: '0 0 0.6rem', fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Contatos Vinculados ({detail.contacts.length})
              </h3>
              {detail.contacts.length === 0 ? (
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Nenhum contato vinculado.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {detail.contacts.map((ct) => (
                    <div key={ct.id} className="ys-card-elevated" style={{ padding: '0.55rem 0.7rem' }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem' }}>
                        {ct.name} {ct.role_title ? `· ${ct.role_title}` : ''}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {[ct.email_normalized, ct.phone].filter(Boolean).join(' · ') || 'Sem contato direto'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="ys-card">
              <h3 style={{ margin: '0 0 0.6rem', fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Contratos ({detail.contracts.length})
              </h3>
              {detail.contracts.length === 0 ? (
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Nenhum contrato cadastrado.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {detail.contracts.map((c) => (
                    <div key={c.id} className="ys-card-elevated" style={{ padding: '0.55rem 0.7rem', display: 'flex', justifyContent: 'space-between' }}>
                      <div>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem' }}>{c.title}</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Status: {c.status}</div>
                      </div>
                      <div style={{ fontWeight: 700, color: 'var(--color-success)', fontSize: '0.84rem' }}>
                        {c.currency} {Number(c.contract_value || 0).toFixed(2)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'access' && (
        <ClientAccessTab companyId={numericId} detail={detail} onReload={loadDetail} />
      )}

      {activeTab === 'reports' && (
        <ClientReportsTab companyId={numericId} detail={detail} onReload={loadDetail} />
      )}

      {activeTab === 'decisions' && (
        <ClientNotesDecisionsTab companyId={numericId} detail={detail} onReload={loadDetail} />
      )}

      {activeTab === 'operations' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '1rem' }}>
          <div className="ys-card">
            <h3 style={{ margin: '0 0 0.6rem', fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Projetos ({detail.projects.length})
            </h3>
            {detail.projects.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Nenhum projeto vinculado.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {detail.projects.map((p) => (
                  <div key={p.id} className="ys-card-elevated" style={{ padding: '0.55rem 0.7rem' }}>
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem' }}>{p.name}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      {p.status} · prioridade {p.priority}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="ys-card">
            <h3 style={{ margin: '0 0 0.6rem', fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Reuniões ({detail.meetings.length})
            </h3>
            {detail.meetings.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Nenhuma reunião vinculada.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {detail.meetings.map((m) => (
                  <div key={m.id} className="ys-card-elevated" style={{ padding: '0.55rem 0.7rem' }}>
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem' }}>{m.title}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      {new Date(m.starts_at).toLocaleString('pt-BR')} · {m.status}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="ys-card">
            <h3 style={{ margin: '0 0 0.6rem', fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Recebíveis ({detail.receivables.length})
            </h3>
            {detail.receivables.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Nenhum lançamento financeiro.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {detail.receivables.map((r) => (
                  <div key={r.id} className="ys-card-elevated" style={{ padding: '0.55rem 0.7rem' }}>
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem' }}>{r.description}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      {r.currency} {Number(r.expected_amount).toFixed(2)} · Venc. {String(r.due_date).slice(0, 10)} · {r.status}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

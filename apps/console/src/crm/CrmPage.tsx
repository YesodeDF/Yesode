import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Plus, Search, Target, UserPlus } from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import type { CompanyRecord, ContactRecord, LeadRecord, OpportunityRecord } from './CrmRepository';

type CrmTab = 'leads' | 'opportunities' | 'companies' | 'contacts';

export const CrmPage: React.FC = () => {
  const [tab, setTab] = useState<CrmTab>('leads');
  const [search, setSearch] = useState('');
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [opps, setOpps] = useState<OpportunityRecord[]>([]);
  const [companies, setCompanies] = useState<CompanyRecord[]>([]);
  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [stages, setStages] = useState<Array<{ slug: string; label: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newCompanyName, setNewCompanyName] = useState('');
  const [newOppTitle, setNewOppTitle] = useState('');
  const [newOppCompanyId, setNewOppCompanyId] = useState('');
  const [newOppValue, setNewOppValue] = useState('0.00');
  const [newOppNextAction, setNewOppNextAction] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = search.trim() ? `&search=${encodeURIComponent(search.trim())}` : '';
      const [lRes, oRes, coRes, ctRes, stRes] = await Promise.all([
        adminFetch(`/api/internal/os?action=crm-leads${q}`),
        adminFetch(`/api/internal/os?action=crm-opportunities${q}`),
        adminFetch(`/api/internal/os?action=crm-companies${q}`),
        adminFetch(`/api/internal/os?action=crm-contacts${q}`),
        adminFetch(`/api/internal/os?action=crm-stages`),
      ]);
      if (lRes.ok) setLeads(((await lRes.json()) as { items: LeadRecord[] }).items || []);
      if (oRes.ok) setOpps(((await oRes.json()) as { items: OpportunityRecord[] }).items || []);
      if (coRes.ok) setCompanies(((await coRes.json()) as { items: CompanyRecord[] }).items || []);
      if (ctRes.ok) setContacts(((await ctRes.json()) as { items: ContactRecord[] }).items || []);
      if (stRes.ok) setStages(((await stRes.json()) as { items: Array<{ slug: string; label: string }> }).items || []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar CRM.');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleTriageLead = async (id: number, status: string) => {
    await adminFetch('/api/internal/os?action=crm-lead-triage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    void loadData();
  };

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompanyName.trim()) return;
    await adminFetch('/api/internal/os?action=crm-company-create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newCompanyName }),
    });
    setNewCompanyName('');
    void loadData();
  };

  const handleCreateOpp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOppTitle.trim() || !newOppCompanyId) return;
    await adminFetch('/api/internal/os?action=crm-opportunity-create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyId: Number(newOppCompanyId),
        title: newOppTitle,
        estimatedValue: newOppValue,
        nextAction: newOppNextAction,
      }),
    });
    setNewOppTitle('');
    setNewOppNextAction('');
    void loadData();
  };

  const handleMoveStage = async (id: number, toStage: string) => {
    await adminFetch('/api/internal/os?action=crm-opportunity-stage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, toStage }),
    });
    void loadData();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: '#f8fafc' }}>CRM & Pipeline</h1>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: '#94a3b8' }}>
            Triagem de leads do Site, empresas, contatos e oportunidades comerciais.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '0.4rem 0.7rem' }}>
          <Search size={15} color="#94a3b8" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar..."
            style={{ background: 'transparent', border: 'none', color: '#f8fafc', outline: 'none', fontSize: '0.85rem' }}
          />
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {(
          [
            ['leads', `Leads (${leads.length})`, UserPlus],
            ['opportunities', `Oportunidades (${opps.length})`, Target],
            ['companies', `Empresas (${companies.length})`, Building2],
            ['contacts', `Contatos (${contacts.length})`, UserPlus],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.5rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid #334155',
              background: tab === key ? '#0284c7' : '#0f172a',
              color: '#f8fafc',
              fontSize: '0.83rem',
              cursor: 'pointer',
            }}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {loading && <div style={{ color: '#94a3b8', fontSize: '0.85rem' }}>Carregando...</div>}
      {error && <div style={{ color: '#fca5a5', fontSize: '0.85rem' }}>{error}</div>}

      {tab === 'leads' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {leads.length === 0 ? (
            <div style={emptyStyle}>Nenhum lead capturado ainda.</div>
          ) : (
            leads.map((l) => (
              <div key={l.id} style={cardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div>
                    <div style={{ fontWeight: 600, color: '#f8fafc' }}>{l.name} — {l.companyName || 'Sem empresa'}</div>
                    <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                      {l.emailNormalized} · origem: {l.source} · e-mail: {l.emailDeliveryStatus}
                    </div>
                  </div>
                  <select
                    value={l.status}
                    onChange={(e) => void handleTriageLead(l.id, e.target.value)}
                    style={selectStyle}
                  >
                    <option value="new">Novo</option>
                    <option value="reviewing">Em análise</option>
                    <option value="qualified">Qualificado</option>
                    <option value="nurture">Nutrir</option>
                    <option value="disqualified">Desqualificado</option>
                    <option value="converted">Convertido</option>
                  </select>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'opportunities' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <form onSubmit={handleCreateOpp} style={{ ...cardStyle, display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <select value={newOppCompanyId} onChange={(e) => setNewOppCompanyId(e.target.value)} required style={selectStyle}>
              <option value="">Empresa...</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input value={newOppTitle} onChange={(e) => setNewOppTitle(e.target.value)} placeholder="Título da oportunidade" required style={inputStyle} />
            <input value={newOppValue} onChange={(e) => setNewOppValue(e.target.value)} placeholder="Valor (ex: 15000.00)" style={inputStyle} />
            <input value={newOppNextAction} onChange={(e) => setNewOppNextAction(e.target.value)} placeholder="Próxima ação" style={inputStyle} />
            <button type="submit" style={btnPrimary}><Plus size={14} /> Nova Oportunidade</button>
          </form>
          {opps.length === 0 ? (
            <div style={emptyStyle}>Nenhuma oportunidade cadastrada.</div>
          ) : (
            opps.map((o) => (
              <div key={o.id} style={cardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div>
                    <div style={{ fontWeight: 600, color: '#f8fafc' }}>
                      {o.title} · {o.companyName} {o.isStalled ? '⚠️ Parada' : ''}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                      {o.currency} {o.estimatedValue} · Próxima ação: {o.nextAction || '(não definida)'}
                    </div>
                  </div>
                  <select value={o.stageSlug} onChange={(e) => void handleMoveStage(o.id, e.target.value)} style={selectStyle}>
                    {stages.map((s) => (
                      <option key={s.slug} value={s.slug}>{s.label}</option>
                    ))}
                  </select>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'companies' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <form onSubmit={handleCreateCompany} style={{ ...cardStyle, display: 'flex', gap: '0.5rem' }}>
            <input value={newCompanyName} onChange={(e) => setNewCompanyName(e.target.value)} placeholder="Nome da empresa" required style={{ ...inputStyle, flex: 1 }} />
            <button type="submit" style={btnPrimary}><Plus size={14} /> Nova Empresa</button>
          </form>
          {companies.map((c) => (
            <div key={c.id} style={cardStyle}>
              <div style={{ fontWeight: 600, color: '#f8fafc' }}>{c.name}</div>
              <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Estágio: {c.lifecycleStage} {c.domain ? `· ${c.domain}` : ''}</div>
            </div>
          ))}
        </div>
      )}

      {tab === 'contacts' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {contacts.length === 0 ? (
            <div style={emptyStyle}>Nenhum contato cadastrado.</div>
          ) : (
            contacts.map((ct) => (
              <div key={ct.id} style={cardStyle}>
                <div style={{ fontWeight: 600, color: '#f8fafc' }}>{ct.name}</div>
                <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                  {ct.emailNormalized || 'sem e-mail'} · {ct.companyName || 'sem empresa'}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

const cardStyle: React.CSSProperties = {
  background: '#0f172a',
  border: '1px solid #1e293b',
  borderRadius: '10px',
  padding: '0.9rem',
};
const emptyStyle: React.CSSProperties = { ...cardStyle, color: '#64748b', fontSize: '0.85rem' };
const inputStyle: React.CSSProperties = {
  padding: '0.45rem 0.65rem',
  borderRadius: '6px',
  border: '1px solid #334155',
  background: '#0b1120',
  color: '#f8fafc',
  fontSize: '0.83rem',
};
const selectStyle: React.CSSProperties = { ...inputStyle };
const btnPrimary: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.35rem',
  padding: '0.45rem 0.85rem',
  borderRadius: '6px',
  border: 'none',
  background: '#0284c7',
  color: '#fff',
  fontWeight: 600,
  fontSize: '0.83rem',
  cursor: 'pointer',
};

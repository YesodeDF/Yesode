import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Building2, CheckCircle2, Eye, KeyRound, Plus, Search, ShieldCheck } from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import { useConsoleLang } from '@/i18n/consoleLocale';
import { PortalOpsPage } from '@/portal-ops/PortalOpsPage';
import { useToast } from '@/presentation/components/ToastProvider';
import { FieldError } from '@/presentation/forms/FieldError';
import {
  maskCurrencyBrl,
  maskPhoneBr,
  parseCurrencyBrlToDecimal,
  sanitizeDomainInput,
} from '@/presentation/forms/formMasks';
import {
  getValidationSummaryTitle,
  hasValidationErrors,
  validateEmail,
  validatePhone,
  validatePositiveNumber,
  validateRequiredText,
} from '@/presentation/forms/formValidation';
import { useActiveClientTabs } from './ActiveClientContext';
import type { ClientSummary } from './ClientsRepository';
import type { OpportunityRecord } from '../crm/CrmRepository';

export const ClientsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { openClient } = useActiveClientTabs();
  const toast = useToast();
  const { lang } = useConsoleLang();

  const activeHubTab = searchParams.get('tab') === 'portal' ? 'portal' : 'clients';
  const [search, setSearch] = useState('');
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [wonOpps, setWonOpps] = useState<OpportunityRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  const [companyName, setCompanyName] = useState('');
  const [segment, setSegment] = useState('');
  const [domain, setDomain] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contractTitle, setContractTitle] = useState('');
  const [contractValue, setContractValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState<{
    companyName?: string | null;
    contactEmail?: string | null;
    contactPhone?: string | null;
    contractValue?: string | null;
  }>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const q = search.trim() ? `&search=${encodeURIComponent(search.trim())}` : '';
      const [cRes, oRes] = await Promise.all([
        adminFetch(`/api/internal/os?action=clients${q}`),
        adminFetch('/api/internal/os?action=crm-opportunities&stage=won'),
      ]);
      if (cRes.ok) setClients(((await cRes.json()) as { items: ClientSummary[] }).items || []);
      if (oRes.ok) setWonOpps(((await oRes.json()) as { items: OpportunityRecord[] }).items || []);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void load();
  }, [load]);

  const convertOpp = async (opportunityId: number, createProject: boolean) => {
    const res = await adminFetch('/api/internal/os?action=client-convert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ opportunityId, createProject }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      toast.success('Cliente convertido', `Contrato #${json.contractId} criado.`);
    } else {
      toast.error('Erro ao converter', json?.error);
    }
    void load();
  };

  const handleCreateLegacyClient = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = {
      companyName: validateRequiredText(companyName, 'o nome da empresa/cliente', lang),
      contactEmail: validateEmail(contactEmail, lang, false),
      contactPhone: validatePhone(contactPhone, lang, false),
      contractValue: contractValue.trim()
        ? validatePositiveNumber(contractValue, 'O valor do contrato', lang, true)
        : null,
    };
    setFormErrors(errors);
    if (hasValidationErrors(errors)) {
      toast.warning(
        getValidationSummaryTitle(lang),
        errors.companyName || errors.contactEmail || errors.contactPhone || errors.contractValue || undefined,
      );
      return;
    }
    setSaving(true);
    try {
      const res = await adminFetch('/api/internal/os?action=client-create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName,
          segment: segment || undefined,
          domain: domain ? sanitizeDomainInput(domain) : undefined,
          contactName: contactName || undefined,
          contactEmail: contactEmail || undefined,
          contactPhone: contactPhone || undefined,
          contractTitle: contractTitle || undefined,
          contractValue: contractValue ? parseCurrencyBrlToDecimal(contractValue) : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success('Cliente cadastrado', `${companyName} adicionado como cliente ativo.`);
        setCompanyName('');
        setSegment('');
        setDomain('');
        setContactName('');
        setContactEmail('');
        setContactPhone('');
        setContractTitle('');
        setContractValue('');
        setShowCreate(false);
        void load();
      } else {
        toast.error('Erro ao cadastrar cliente', json?.error);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: '#f8fafc' }}>Clientes & Portal</h1>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: '#94a3b8' }}>
            Gerencie clientes ativos, convites do Portal, reports, anotações e decisões em um único lugar.
          </p>
        </div>
        {activeHubTab === 'clients' && (
          <button
            type="button"
            onClick={() => setShowCreate((prev) => !prev)}
            style={{ ...btnStyle, display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.5rem 0.9rem', fontSize: '0.84rem', fontWeight: 600 }}
          >
            <Plus size={15} /> Cadastrar Cliente
          </button>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setSearchParams({})}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.5rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid #334155',
              background: activeHubTab === 'clients' ? '#0284c7' : '#0f172a',
              color: '#f8fafc',
              fontSize: '0.83rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Building2 size={14} /> Carteira de Clientes ({clients.length})
          </button>
          <button
            type="button"
            onClick={() => setSearchParams({ tab: 'portal' })}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.5rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid #334155',
              background: activeHubTab === 'portal' ? '#0284c7' : '#0f172a',
              color: '#f8fafc',
              fontSize: '0.83rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <ShieldCheck size={14} /> Portal Global (Chamados, Comunicados & Feedbacks)
          </button>
        </div>

        {activeHubTab === 'clients' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '0.4rem 0.7rem' }}>
            <Search size={15} color="#94a3b8" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cliente..."
              style={{ background: 'transparent', border: 'none', color: '#f8fafc', outline: 'none', fontSize: '0.84rem' }}
            />
          </div>
        )}
      </div>

      {activeHubTab === 'portal' ? (
        <PortalOpsPage />
      ) : (
        <>

      {showCreate && (
        <form noValidate onSubmit={handleCreateLegacyClient} style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: '10px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ fontWeight: 600, color: '#f8fafc', fontSize: '0.95rem' }}>
            Cadastrar Cliente Existente (pré-Console)
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.6rem' }}>
            <div>
              <input
                value={companyName}
                onChange={(e) => {
                  const val = e.target.value;
                  setCompanyName(val);
                  if (formErrors.companyName) setFormErrors((p) => ({ ...p, companyName: validateRequiredText(val, 'o nome da empresa/cliente', lang) }));
                }}
                onBlur={() => setFormErrors((p) => ({ ...p, companyName: validateRequiredText(companyName, 'o nome da empresa/cliente', lang) }))}
                placeholder="Nome da empresa/cliente *"
                style={{ ...inputStyle, width: '100%', borderColor: formErrors.companyName ? '#f87171' : '#334155' }}
              />
              <FieldError message={formErrors.companyName} />
            </div>
            <input value={segment} onChange={(e) => setSegment(e.target.value)} placeholder="Segmento (ex: Saúde, Fintech)" style={inputStyle} />
            <input value={domain} onChange={(e) => setDomain(e.target.value)} onBlur={() => setDomain((d) => sanitizeDomainInput(d))} placeholder="Domínio (ex: empresa.com.br)" style={inputStyle} />
            <input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Contato principal (nome)" style={inputStyle} />
            <div>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => {
                  const val = e.target.value;
                  setContactEmail(val);
                  setFormErrors((p) => ({ ...p, contactEmail: validateEmail(val, lang, false) }));
                }}
                onBlur={() => setFormErrors((p) => ({ ...p, contactEmail: validateEmail(contactEmail, lang, false) }))}
                placeholder="E-mail do contato"
                style={{ ...inputStyle, width: '100%', borderColor: formErrors.contactEmail ? '#f87171' : '#334155' }}
              />
              <FieldError message={formErrors.contactEmail} />
            </div>
            <div>
              <input
                type="tel"
                inputMode="tel"
                maxLength={15}
                value={contactPhone}
                onChange={(e) => {
                  const masked = maskPhoneBr(e.target.value);
                  setContactPhone(masked);
                  setFormErrors((p) => ({ ...p, contactPhone: masked ? validatePhone(masked, lang, false) : null }));
                }}
                onBlur={() => setFormErrors((p) => ({ ...p, contactPhone: validatePhone(contactPhone, lang, false) }))}
                placeholder="(11) 99999-8888"
                style={{ ...inputStyle, width: '100%', borderColor: formErrors.contactPhone ? '#f87171' : '#334155' }}
              />
              <FieldError message={formErrors.contactPhone} />
            </div>
            <input value={contractTitle} onChange={(e) => setContractTitle(e.target.value)} placeholder="Título do contrato atual (opcional)" style={inputStyle} />
            <div>
              <input
                type="text"
                inputMode="decimal"
                value={contractValue}
                onChange={(e) => {
                  const masked = maskCurrencyBrl(e.target.value);
                  setContractValue(masked);
                  setFormErrors((p) => ({
                    ...p,
                    contractValue: masked ? validatePositiveNumber(masked, 'O valor do contrato', lang, true) : null,
                  }));
                }}
                placeholder="Valor do contrato (R$)"
                style={{ ...inputStyle, width: '100%', borderColor: formErrors.contractValue ? '#f87171' : '#334155' }}
              />
              <FieldError message={formErrors.contractValue} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="submit" disabled={saving} style={{ ...btnStyle, padding: '0.45rem 0.9rem', fontWeight: 600 }}>
              {saving ? 'Salvando...' : 'Salvar Cliente'}
            </button>
            <button type="button" onClick={() => setShowCreate(false)} style={{ padding: '0.45rem 0.85rem', borderRadius: '6px', border: '1px solid #334155', background: 'transparent', color: '#94a3b8', fontSize: '0.8rem', cursor: 'pointer' }}>
              Cancelar
            </button>
          </div>
        </form>
      )}
      {loading && <div style={{ color: '#94a3b8' }}>Carregando clientes...</div>}

      {wonOpps.length > 0 && (
        <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: '10px', padding: '1rem' }}>
          <h2 style={{ margin: '0 0 0.65rem', fontSize: '0.95rem', color: '#fbbf24' }}>
            Oportunidades Ganhas (Conversão Explícita)
          </h2>
          {wonOpps.map((o) => (
            <div key={o.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.45rem 0' }}>
              <span style={{ color: '#e2e8f0', fontSize: '0.85rem' }}>
                {o.title} — {o.companyName} ({o.currency} {o.estimatedValue})
              </span>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button type="button" onClick={() => void convertOpp(o.id, false)} style={btnStyle}>Converter Cliente</button>
                <button type="button" onClick={() => void convertOpp(o.id, true)} style={btnStyle}>Converter + Criar Projeto</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
        {clients.length === 0 ? (
          <div style={{ color: '#64748b', fontSize: '0.85rem' }}>Nenhum cliente ativo ainda.</div>
        ) : (
          clients.map((c) => (
            <div
              key={c.id}
              style={{
                background: '#0f172a',
                border: '1px solid #1e293b',
                borderRadius: '10px',
                padding: '0.95rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.75rem',
              }}
            >
              <div>
                <div style={{ fontWeight: 600, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <CheckCircle2 size={15} color="#34d399" /> {c.name}
                  {c.segment && (
                    <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 400 }}>
                      · {c.segment}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: '0.15rem' }}>
                  {c.activeProjectsCount} projeto(s) ativo(s) · Contratado: R$ {c.totalContracted}
                  {c.domain ? ` · ${c.domain}` : ''}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => {
                    openClient({ id: c.id, name: c.name });
                    navigate(`/clients/${c.id}?tab=access`);
                  }}
                  style={{
                    ...btnStyle,
                    background: '#1e293b',
                    border: '1px solid #334155',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.42rem 0.75rem',
                  }}
                >
                  <KeyRound size={13} /> Acessos & Convites
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openClient({ id: c.id, name: c.name });
                    navigate(`/clients/${c.id}`);
                  }}
                  style={{
                    ...btnStyle,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.42rem 0.85rem',
                    fontWeight: 600,
                  }}
                >
                  <Eye size={14} /> Ver Cliente
                </button>
              </div>
            </div>
          ))
        )}
      </div>
        </>
      )}
    </div>
  );
};

const btnStyle: React.CSSProperties = {
  padding: '0.35rem 0.7rem',
  borderRadius: '6px',
  border: 'none',
  background: '#0284c7',
  color: '#fff',
  fontSize: '0.78rem',
  cursor: 'pointer',
};

const inputStyle: React.CSSProperties = {
  padding: '0.45rem 0.65rem',
  borderRadius: '6px',
  border: '1px solid #334155',
  background: '#0b1120',
  color: '#f8fafc',
  fontSize: '0.82rem',
};

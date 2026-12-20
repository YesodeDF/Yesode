import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Calendar, Copy, ExternalLink, FileText, Plus, RefreshCw, Search, Target, UserPlus } from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import { MeetingsPage } from '@/meetings/presentation/MeetingsPage';
import { useConsoleLang } from '@/i18n/consoleLocale';
import { useToast } from '@/presentation/components/ToastProvider';
import { FieldError } from '@/presentation/forms/FieldError';
import { maskCurrencyBrl, maskPhoneBr, parseCurrencyBrlToDecimal } from '@/presentation/forms/formMasks';
import {
  getValidationSummaryTitle,
  hasValidationErrors,
  resolveInitialSelectValue,
  validateEmail,
  validatePhone,
  validatePositiveNumber,
  validateRequiredSelect,
  validateRequiredText,
} from '@/presentation/forms/formValidation';
import type { CompanyRecord, ContactRecord, LeadRecord, OpportunityRecord } from './CrmRepository';
import { COMMERCIAL_PROPOSALS, SITE_BASE_URL } from './proposalsCatalog';

type CrmTab = 'leads' | 'opportunities' | 'companies' | 'contacts' | 'meetings' | 'proposals';

const TAB_DESCRIPTIONS: Record<CrmTab, string> = {
  leads: 'Contatos iniciais capturados pelo site ou cadastrados manualmente para qualificação.',
  opportunities: 'Negociações comerciais com valor estimado, estágio do funil e próxima ação.',
  companies: 'Empresas prospectadas, em negociação ou já convertidas em clientes.',
  contacts: 'Pessoas de contato vinculadas às empresas cadastradas no CRM.',
  meetings: 'Reuniões de diagnóstico, alinhamento comercial e acompanhamento (com prospects ou clientes).',
  proposals: 'Páginas exclusivas de proposta e demonstrações interativas hospedadas no Site (noindex).',
};

export const CrmPage: React.FC = () => {
  const toast = useToast();
  const { lang } = useConsoleLang();
  const [tab, setTab] = useState<CrmTab>('leads');
  const [search, setSearch] = useState('');
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [opps, setOpps] = useState<OpportunityRecord[]>([]);
  const [companies, setCompanies] = useState<CompanyRecord[]>([]);
  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [stages, setStages] = useState<Array<{ slug: string; label: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newLeadName, setNewLeadName] = useState('');
  const [newLeadEmail, setNewLeadEmail] = useState('');
  const [newLeadCompany, setNewLeadCompany] = useState('');
  const [newLeadPhone, setNewLeadPhone] = useState('');

  const [newCompanyName, setNewCompanyName] = useState('');
  const [newCompanySegment, setNewCompanySegment] = useState('');

  const [newContactName, setNewContactName] = useState('');
  const [newContactEmail, setNewContactEmail] = useState('');
  const [newContactCompanyId, setNewContactCompanyId] = useState('');
  const [newContactRole, setNewContactRole] = useState('');

  const [newOppTitle, setNewOppTitle] = useState('');
  const [newOppCompanyId, setNewOppCompanyId] = useState('');
  const [newOppValue, setNewOppValue] = useState('0.00');
  const [newOppNextAction, setNewOppNextAction] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string | null>>({});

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
      if (coRes.ok) {
        const coList = ((await coRes.json()) as { items: CompanyRecord[] }).items || [];
        setCompanies(coList);
        setNewOppCompanyId((prev) => resolveInitialSelectValue(prev, coList));
      }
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
    const res = await adminFetch('/api/internal/os?action=crm-lead-triage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) toast.success('Status do lead atualizado');
    else toast.error('Erro ao atualizar lead');
    void loadData();
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = {
      leadName: validateRequiredText(newLeadName, 'o nome do lead', lang),
      leadEmail: validateEmail(newLeadEmail, lang, true),
      leadPhone: validatePhone(newLeadPhone, lang, false),
    };
    setFormErrors(errs);
    if (hasValidationErrors(errs)) {
      toast.warning(getValidationSummaryTitle(lang), errs.leadName || errs.leadEmail || errs.leadPhone || undefined);
      return;
    }
    const res = await adminFetch('/api/internal/os?action=crm-lead-create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newLeadName.trim(),
        email: newLeadEmail.trim(),
        companyName: newLeadCompany || undefined,
        phone: newLeadPhone || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      toast.success('Lead cadastrado', `${newLeadName} adicionado ao funil.`);
      setNewLeadName('');
      setNewLeadEmail('');
      setNewLeadCompany('');
      setNewLeadPhone('');
      setFormErrors({});
      void loadData();
    } else {
      toast.error('Erro ao cadastrar lead', data?.error);
    }
  };

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = {
      companyName: validateRequiredText(newCompanyName, 'o nome da empresa', lang),
    };
    setFormErrors(errs);
    if (hasValidationErrors(errs)) {
      toast.warning(getValidationSummaryTitle(lang), errs.companyName || undefined);
      return;
    }
    const res = await adminFetch('/api/internal/os?action=crm-company-create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newCompanyName.trim(), segment: newCompanySegment || undefined }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      toast.success('Empresa cadastrada', newCompanyName);
      setNewCompanyName('');
      setNewCompanySegment('');
      setFormErrors({});
      void loadData();
    } else {
      toast.error('Erro ao cadastrar empresa', data?.error);
    }
  };

  const handleCreateContact = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = {
      contactName: validateRequiredText(newContactName, 'o nome do contato', lang),
      contactEmail: validateEmail(newContactEmail, lang, false),
    };
    setFormErrors(errs);
    if (hasValidationErrors(errs)) {
      toast.warning(getValidationSummaryTitle(lang), errs.contactName || errs.contactEmail || undefined);
      return;
    }
    const res = await adminFetch('/api/internal/os?action=crm-contact-create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newContactName.trim(),
        email: newContactEmail.trim() || undefined,
        companyId: newContactCompanyId ? Number(newContactCompanyId) : null,
        roleTitle: newContactRole || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      toast.success('Contato cadastrado', newContactName);
      setNewContactName('');
      setNewContactEmail('');
      setNewContactCompanyId('');
      setNewContactRole('');
      setFormErrors({});
      void loadData();
    } else {
      toast.error('Erro ao cadastrar contato', data?.error);
    }
  };

  const handleCreateOpp = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveCompanyId = resolveInitialSelectValue(newOppCompanyId, companies);
    const errs = {
      oppCompanyId: validateRequiredSelect(effectiveCompanyId, 'a empresa', lang),
      oppTitle: validateRequiredText(newOppTitle, 'o título da oportunidade', lang),
      oppValue: newOppValue.trim()
        ? validatePositiveNumber(newOppValue, 'O valor da oportunidade', lang, true)
        : null,
    };
    setFormErrors(errs);
    if (hasValidationErrors(errs)) {
      toast.warning(
        getValidationSummaryTitle(lang),
        errs.oppCompanyId || errs.oppTitle || errs.oppValue || undefined,
      );
      return;
    }
    const res = await adminFetch('/api/internal/os?action=crm-opportunity-create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyId: Number(effectiveCompanyId),
        title: newOppTitle.trim(),
        estimatedValue: newOppValue ? parseCurrencyBrlToDecimal(newOppValue) : '0.00',
        nextAction: newOppNextAction,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      toast.success('Oportunidade criada', newOppTitle);
      setNewOppTitle('');
      setNewOppNextAction('');
      setFormErrors({});
      void loadData();
    } else {
      toast.error('Erro ao criar oportunidade', data?.error);
    }
  };

  const handleMoveStage = async (id: number, toStage: string) => {
    const res = await adminFetch('/api/internal/os?action=crm-opportunity-stage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, toStage }),
    });
    if (res.ok) toast.success('Estágio atualizado');
    else toast.error('Erro ao mover estágio');
    void loadData();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: 'var(--text-primary)' }}>Comercial & Reuniões</h1>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Triagem de leads do Site, empresas, contatos, pipeline comercial e agenda de reuniões.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'var(--bg-surface)', border: '1px solid var(--border-strong)', borderRadius: '8px', padding: '0.4rem 0.7rem' }}>
          <Search size={15} color="var(--text-muted)" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar..."
            style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', fontSize: '0.85rem' }}
          />
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {(
            [
              ['leads', `Leads (${leads.length})`, UserPlus],
              ['opportunities', `Oportunidades (${opps.length})`, Target],
              ['companies', `Empresas (${companies.length})`, Building2],
              ['contacts', `Contatos (${contacts.length})`, UserPlus],
              ['meetings', 'Reuniões', Calendar],
              ['proposals', `Propostas (${COMMERCIAL_PROPOSALS.length})`, FileText],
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
                border: '1px solid var(--border-strong)',
                background: tab === key ? 'var(--accent-primary)' : 'var(--bg-surface)',
                color: tab === key ? 'var(--accent-on-primary)' : 'var(--text-primary)',
                fontSize: '0.83rem',
                cursor: 'pointer',
              }}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.48rem 0.85rem',
            borderRadius: '8px',
            border: '1px solid var(--border-strong)',
            background: 'var(--bg-surface)',
            color: 'var(--text-primary)',
            fontSize: '0.82rem',
            cursor: loading ? 'wait' : 'pointer',
          }}
        >
          <RefreshCw size={13} /> Atualizar
        </button>
      </div>

      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: '8px', padding: '0.6rem 0.85rem' }}>
        {TAB_DESCRIPTIONS[tab]}
      </div>

      {loading && <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Carregando...</div>}
      {error && <div style={{ color: 'var(--color-danger)', fontSize: '0.85rem' }}>{error}</div>}

      {tab === 'meetings' && <MeetingsPage />}

      {tab === 'proposals' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {COMMERCIAL_PROPOSALS.filter((p) => {
            const q = search.trim().toLowerCase();
            if (!q) return true;
            return (
              p.title.toLowerCase().includes(q) ||
              p.client.toLowerCase().includes(q) ||
              p.routePath.toLowerCase().includes(q)
            );
          }).map((proposal) => {
            const fullUrl = `${SITE_BASE_URL}${proposal.routePath}`;
            const isLocal =
              typeof window !== 'undefined' &&
              (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
            const localUrl = `http://localhost:5173${proposal.routePath}`;

            const copyUrl = async (urlToCopy: string) => {
              try {
                await navigator.clipboard.writeText(urlToCopy);
                toast.success('URL copiada', urlToCopy);
              } catch {
                toast.warning('Não foi possível copiar automaticamente', urlToCopy);
              }
            };

            return (
              <div key={proposal.id} style={cardStyle}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '1rem', color: 'var(--text-primary)' }}>{proposal.title}</strong>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            padding: '0.15rem 0.5rem',
                            borderRadius: '999px',
                            background: 'rgba(16,185,129,0.12)',
                            color: '#047857',
                          }}
                        >
                          {proposal.status}
                        </span>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            padding: '0.15rem 0.5rem',
                            borderRadius: '999px',
                            background: 'var(--bg-elevated)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          {proposal.visibility}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                        Cliente: {proposal.client}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => void copyUrl(fullUrl)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          padding: '0.48rem 0.8rem',
                          borderRadius: '8px',
                          border: '1px solid var(--border-strong)',
                          background: 'var(--bg-surface)',
                          color: 'var(--text-primary)',
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        <Copy size={13} /> Copiar URL
                      </button>
                      <a
                        href={fullUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          ...btnPrimary,
                          textDecoration: 'none',
                        }}
                      >
                        <ExternalLink size={13} /> Abrir Proposta
                      </a>
                      {isLocal && (
                        <a
                          href={localUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.48rem 0.8rem',
                            borderRadius: '8px',
                            border: '1px solid var(--border-strong)',
                            background: 'var(--bg-elevated)',
                            color: 'var(--text-primary)',
                            fontSize: '0.82rem',
                            fontWeight: 600,
                            textDecoration: 'none',
                          }}
                        >
                          <ExternalLink size={13} /> Abrir Local
                        </a>
                      )}
                    </div>
                  </div>

                  <div
                    style={{
                      fontFamily: 'monospace',
                      fontSize: '0.82rem',
                      padding: '0.55rem 0.75rem',
                      borderRadius: '6px',
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      wordBreak: 'break-all',
                    }}
                  >
                    {fullUrl}
                  </div>

                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    {proposal.highlights.map((item) => (
                      <span
                        key={item}
                        style={{
                          fontSize: '0.75rem',
                          padding: '0.2rem 0.55rem',
                          borderRadius: '6px',
                          background: 'var(--bg-elevated)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'leads' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <form noValidate onSubmit={handleCreateLead} style={{ ...cardStyle, display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <div>
              <input value={newLeadName} onChange={(e) => { const v = e.target.value; setNewLeadName(v); if (formErrors.leadName) setFormErrors((p) => ({ ...p, leadName: validateRequiredText(v, 'o nome do lead', lang) })); }} onBlur={() => setFormErrors((p) => ({ ...p, leadName: validateRequiredText(newLeadName, 'o nome do lead', lang) }))} placeholder="Nome do lead *" style={{ ...inputStyle, borderColor: formErrors.leadName ? 'var(--color-danger)' : 'var(--border-strong)' }} />
              <FieldError message={formErrors.leadName} />
            </div>
            <div>
              <input type="email" value={newLeadEmail} onChange={(e) => { const v = e.target.value; setNewLeadEmail(v); setFormErrors((p) => ({ ...p, leadEmail: validateEmail(v, lang, true) })); }} onBlur={() => setFormErrors((p) => ({ ...p, leadEmail: validateEmail(newLeadEmail, lang, true) }))} placeholder="E-mail *" style={{ ...inputStyle, borderColor: formErrors.leadEmail ? 'var(--color-danger)' : 'var(--border-strong)' }} />
              <FieldError message={formErrors.leadEmail} />
            </div>
            <input value={newLeadCompany} onChange={(e) => setNewLeadCompany(e.target.value)} placeholder="Empresa (opcional)" style={inputStyle} />
            <div>
              <input type="tel" inputMode="tel" maxLength={15} value={newLeadPhone} onChange={(e) => { const m = maskPhoneBr(e.target.value); setNewLeadPhone(m); setFormErrors((p) => ({ ...p, leadPhone: m ? validatePhone(m, lang, false) : null })); }} onBlur={() => setFormErrors((p) => ({ ...p, leadPhone: validatePhone(newLeadPhone, lang, false) }))} placeholder="(11) 99999-8888" style={{ ...inputStyle, borderColor: formErrors.leadPhone ? 'var(--color-danger)' : 'var(--border-strong)' }} />
              <FieldError message={formErrors.leadPhone} />
            </div>
            <button type="submit" style={btnPrimary}><Plus size={14} /> Novo Lead</button>
          </form>
          {leads.length === 0 ? (
            <div style={emptyStyle}>Nenhum lead capturado ainda. Cadastre manualmente acima ou aguarde envios pelo formulário do Site.</div>
          ) : (
            leads.map((l) => {
              const isSite = l.source !== 'manual';
              const emailBadge =
                l.emailDeliveryStatus === 'sent'
                  ? { label: 'E-mail enviado', bg: 'rgba(16,185,129,0.12)', color: '#047857' }
                  : l.emailDeliveryStatus === 'failed'
                    ? { label: 'Falha no e-mail', bg: 'rgba(220,38,38,0.12)', color: '#b91c1c' }
                    : { label: 'Pendente', bg: 'rgba(226,132,19,0.14)', color: '#a85408' };
              return (
                <div key={l.id} style={cardStyle}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          {l.name} — {l.companyName || 'Sem empresa'}
                        </span>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            padding: '0.15rem 0.5rem',
                            borderRadius: '999px',
                            background: isSite ? 'rgba(37,99,235,0.1)' : 'var(--bg-elevated)',
                            color: isSite ? '#1d4ed8' : 'var(--text-muted)',
                          }}
                        >
                          {isSite ? `Site${l.utmSource ? ` · ${l.utmSource}` : ''}` : 'Manual'}
                        </span>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            padding: '0.15rem 0.5rem',
                            borderRadius: '999px',
                            background: emailBadge.bg,
                            color: emailBadge.color,
                          }}
                        >
                          {emailBadge.label}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        {l.emailNormalized}
                        {l.phone ? ` · ${l.phone}` : ''}
                        {l.landingPage ? ` · ${l.landingPage}` : ''}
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
              );
            })
          )}
        </div>
      )}

      {tab === 'opportunities' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <form noValidate onSubmit={handleCreateOpp} style={{ ...cardStyle, display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <div>
              <select value={newOppCompanyId} onChange={(e) => { setNewOppCompanyId(e.target.value); if (formErrors.oppCompanyId) setFormErrors((p) => ({ ...p, oppCompanyId: null })); }} style={{ ...selectStyle, borderColor: formErrors.oppCompanyId ? 'var(--color-danger)' : 'var(--border-strong)' }}>
                {companies.length === 0 ? <option value="">Nenhuma empresa</option> : companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <FieldError message={formErrors.oppCompanyId} />
            </div>
            <div>
              <input value={newOppTitle} onChange={(e) => { setNewOppTitle(e.target.value); if (formErrors.oppTitle) setFormErrors((p) => ({ ...p, oppTitle: null })); }} placeholder="Título da oportunidade *" style={{ ...inputStyle, borderColor: formErrors.oppTitle ? 'var(--color-danger)' : 'var(--border-strong)' }} />
              <FieldError message={formErrors.oppTitle} />
            </div>
            <div>
              <input inputMode="decimal" value={newOppValue} onChange={(e) => { const m = maskCurrencyBrl(e.target.value); setNewOppValue(m); setFormErrors((p) => ({ ...p, oppValue: m ? validatePositiveNumber(m, 'O valor da oportunidade', lang, true) : null })); }} placeholder="Valor (R$ 15.000,00)" style={{ ...inputStyle, borderColor: formErrors.oppValue ? 'var(--color-danger)' : 'var(--border-strong)' }} />
              <FieldError message={formErrors.oppValue} />
            </div>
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
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                      {o.title} · {o.companyName} {o.isStalled ? '⚠️ Parada' : ''}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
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
          <form noValidate onSubmit={handleCreateCompany} style={{ ...cardStyle, display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <div style={{ flex: 1, minWidth: '190px' }}>
              <input value={newCompanyName} onChange={(e) => { setNewCompanyName(e.target.value); if (formErrors.companyName) setFormErrors((p) => ({ ...p, companyName: null })); }} placeholder="Nome da empresa *" style={{ ...inputStyle, width: '100%', boxSizing: 'border-box', borderColor: formErrors.companyName ? 'var(--color-danger)' : 'var(--border-strong)' }} />
              <FieldError message={formErrors.companyName} />
            </div>
            <input value={newCompanySegment} onChange={(e) => setNewCompanySegment(e.target.value)} placeholder="Segmento (ex: Saúde, SaaS)" style={inputStyle} />
            <button type="submit" style={btnPrimary}><Plus size={14} /> Nova Empresa</button>
          </form>
          {companies.length === 0 ? (
            <div style={emptyStyle}>Nenhuma empresa cadastrada. Adicione uma empresa acima para vincular contatos e oportunidades.</div>
          ) : (
            companies.map((c) => (
              <div key={c.id} style={cardStyle}>
                <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{c.name}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Estágio: {c.lifecycleStage} {c.domain ? `· ${c.domain}` : ''}</div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'contacts' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <form noValidate onSubmit={handleCreateContact} style={{ ...cardStyle, display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <div>
              <input value={newContactName} onChange={(e) => { setNewContactName(e.target.value); if (formErrors.contactName) setFormErrors((p) => ({ ...p, contactName: null })); }} placeholder="Nome do contato *" style={{ ...inputStyle, borderColor: formErrors.contactName ? 'var(--color-danger)' : 'var(--border-strong)' }} />
              <FieldError message={formErrors.contactName} />
            </div>
            <div>
              <input type="email" value={newContactEmail} onChange={(e) => { setNewContactEmail(e.target.value); if (formErrors.contactEmail) setFormErrors((p) => ({ ...p, contactEmail: null })); }} placeholder="E-mail" style={{ ...inputStyle, borderColor: formErrors.contactEmail ? 'var(--color-danger)' : 'var(--border-strong)' }} />
              <FieldError message={formErrors.contactEmail} />
            </div>
            <select value={newContactCompanyId} onChange={(e) => setNewContactCompanyId(e.target.value)} style={selectStyle}>
              <option value="">Empresa (opcional)</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input value={newContactRole} onChange={(e) => setNewContactRole(e.target.value)} placeholder="Cargo (ex: CTO)" style={inputStyle} />
            <button type="submit" style={btnPrimary}><Plus size={14} /> Novo Contato</button>
          </form>
          {contacts.length === 0 ? (
            <div style={emptyStyle}>Nenhum contato cadastrado.</div>
          ) : (
            contacts.map((ct) => (
              <div key={ct.id} style={cardStyle}>
                <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{ct.name}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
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
  background: 'var(--bg-surface)',
  border: '1px solid var(--border-subtle)',
  borderRadius: '10px',
  padding: '0.9rem',
};
const emptyStyle: React.CSSProperties = { ...cardStyle, color: 'var(--text-muted)', fontSize: '0.85rem' };
const inputStyle: React.CSSProperties = {
  padding: '0.45rem 0.65rem',
  borderRadius: '6px',
  border: '1px solid var(--border-strong)',
  background: 'var(--bg-elevated)',
  color: 'var(--text-primary)',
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
  background: 'var(--accent-primary)',
  color: '#fff',
  fontWeight: 600,
  fontSize: '0.83rem',
  cursor: 'pointer',
};

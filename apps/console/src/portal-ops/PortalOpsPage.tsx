import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, FolderKanban, Send, UserPlus } from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import { useConsoleLang } from '@/i18n/consoleLocale';
import { useToast } from '@/presentation/components/ToastProvider';
import { FieldError } from '@/presentation/forms/FieldError';
import {
  getValidationSummaryTitle,
  hasValidationErrors,
  resolveInitialSelectValue,
  validateEmail,
  validateRequiredSelect,
  validateRequiredText,
} from '@/presentation/forms/formValidation';

interface PortalQueueRequest {
  id: number;
  company_id: number;
  company_name?: string;
  legal_name?: string;
  category: string;
  title: string;
  external_status: string;
  internal_priority: string;
  linked_task_id: number | null;
  created_by_email: string;
}

interface CompanyOption {
  id: number;
  name: string;
  lifecycleStage: string;
}

interface ProjectOption {
  id: number;
  companyId: number;
  companyName: string;
  name: string;
  status: string;
}

export const PortalOpsPage: React.FC = () => {
  const toast = useToast();
  const { lang } = useConsoleLang();
  const [formErrors, setFormErrors] = useState<Record<string, string | null>>({});
  const [requests, setRequests] = useState<PortalQueueRequest[]>([]);
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);

  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [selectedInviteProjectIds, setSelectedInviteProjectIds] = useState<number[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteFullName, setInviteFullName] = useState('');
  const [inviteRole, setInviteRole] = useState<'client_owner' | 'client_member' | 'client_viewer'>('client_member');
  const [inviteResult, setInviteResult] = useState<{ activationCode: string; inviteUrl: string } | null>(null);
  const [inviting, setInviting] = useState(false);

  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [publicName, setPublicName] = useState('');
  const [publicSummary, setPublicSummary] = useState('');
  const [updateTitle, setUpdateTitle] = useState('');
  const [updateBody, setUpdateBody] = useState('');

  const loadAll = useCallback(async () => {
    const [reqRes, coRes, prRes] = await Promise.all([
      adminFetch('/api/internal/os?action=portal-requests'),
      adminFetch('/api/internal/os?action=crm-companies&pageSize=100'),
      adminFetch('/api/internal/os?action=projects&pageSize=100'),
    ]);
    if (reqRes.ok) {
      const d = (await reqRes.json()) as { items?: PortalQueueRequest[] };
      setRequests(d.items || []);
    }
    if (coRes.ok) {
      const d = (await coRes.json()) as { items?: CompanyOption[] };
      const list = d.items || [];
      setCompanies(list);
      setSelectedCompanyId((prev) => resolveInitialSelectValue(prev, list));
    }
    if (prRes.ok) {
      const d = (await prRes.json()) as { items?: ProjectOption[] };
      const list = d.items || [];
      setProjects(list);
      setSelectedProjectId((prev) => resolveInitialSelectValue(prev, list));
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const companyProjects = useMemo(() => {
    const cid = Number(selectedCompanyId);
    if (!cid) return [];
    return projects.filter((p) => p.companyId === cid);
  }, [projects, selectedCompanyId]);

  const toggleInviteProject = (projectId: number) => {
    setSelectedInviteProjectIds((prev) =>
      prev.includes(projectId) ? prev.filter((id) => id !== projectId) : [...prev, projectId],
    );
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveCompanyId = resolveInitialSelectValue(selectedCompanyId, companies);
    const errs = {
      companyId: validateRequiredSelect(effectiveCompanyId, 'o cliente/empresa', lang),
      inviteEmail: validateEmail(inviteEmail, lang, true),
    };
    setFormErrors(errs);
    if (hasValidationErrors(errs)) {
      toast.warning(getValidationSummaryTitle(lang), errs.companyId || errs.inviteEmail || undefined);
      return;
    }
    setInviteResult(null);
    setInviting(true);
    try {
      const res = await adminFetch('/api/internal/os?action=portal-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: Number(effectiveCompanyId),
          email: inviteEmail,
          fullName: inviteFullName || undefined,
          role: inviteRole,
          projectIds: selectedInviteProjectIds,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        setInviteResult({
          activationCode: String(data.activationCode),
          inviteUrl: String(data.inviteUrl),
        });
        toast.success('Convite seguro gerado', `Código: ${data.activationCode}`);
        setInviteEmail('');
        setInviteFullName('');
        setSelectedInviteProjectIds([]);
      } else {
        toast.error(data?.error || 'Erro ao gerar convite.', undefined, data?.hint);
      }
    } finally {
      setInviting(false);
    }
  };

  const handleEnableProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) {
      toast.warning('Selecione um projeto vigente');
      return;
    }
    const res = await adminFetch('/api/internal/os?action=portal-project-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: Number(selectedProjectId),
        isEnabled: true,
        publicName: publicName || undefined,
        publicSummary: publicSummary || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      toast.success('Projeto compartilhado no Portal');
      setPublicName('');
      setPublicSummary('');
    } else {
      toast.error(data?.error || 'Erro ao compartilhar projeto.', undefined, data?.hint);
    }
  };

  const handlePublishUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveProjectId = resolveInitialSelectValue(selectedProjectId, projects);
    const errs = {
      projectId: validateRequiredSelect(effectiveProjectId, 'o projeto vigente', lang),
      updateTitle: validateRequiredText(updateTitle, 'o título da atualização', lang),
      updateBody: validateRequiredText(updateBody, 'o resumo da atualização', lang),
    };
    setFormErrors(errs);
    if (hasValidationErrors(errs)) {
      toast.warning(
        getValidationSummaryTitle(lang),
        errs.projectId || errs.updateTitle || errs.updateBody || undefined,
      );
      return;
    }
    const res = await adminFetch('/api/internal/os?action=portal-project-update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: Number(effectiveProjectId),
        title: updateTitle,
        body: updateBody,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      toast.success('Atualização publicada no Portal');
      setUpdateTitle('');
      setUpdateBody('');
    } else {
      toast.error(data?.error || 'Erro ao publicar atualização.', undefined, data?.hint);
    }
  };

  const handleConvertTask = async (requestId: number) => {
    const res = await adminFetch('/api/internal/os?action=portal-request-task', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId }),
    });
    if (res.ok) {
      toast.success('Solicitação convertida em tarefa');
      void loadAll();
    } else {
      toast.error('Erro ao converter solicitação em tarefa');
    }
  };

  const copyInviteText = async () => {
    if (!inviteResult) return;
    try {
      await navigator.clipboard.writeText(
        `Link de ativação: ${inviteResult.inviteUrl}\nCódigo: ${inviteResult.activationCode}`,
      );
      toast.info('Convite copiado');
    } catch {
      toast.error('Falha ao copiar convite');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: '#f8fafc' }}>
          Portal do Cliente (Operação Interna)
        </h1>
        <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: '#94a3b8' }}>
          Selecione o cliente e os projetos vigentes para gerar convites seguros, compartilhar entregas e publicar atualizações.
        </p>
      </div>

      <div className="ys-grid-2col">
        <form noValidate onSubmit={handleInvite} className="ys-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <UserPlus size={16} color="#38bdf8" /> Convidar Membro Externo
          </h2>

          {companies.length === 0 ? (
            <div style={{ padding: '0.75rem', borderRadius: '8px', background: 'rgba(251, 191, 36, 0.1)', border: '1px solid rgba(251, 191, 36, 0.35)', fontSize: '0.82rem', color: '#fde68a' }}>
              Nenhum cliente/empresa cadastrado ainda.{' '}
              <Link to="/clients" style={{ color: '#38bdf8', fontWeight: 700 }}>
                Cadastrar Cliente primeiro →
              </Link>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '0.55rem' }}>
              <select
                aria-label="Cliente / Empresa"
                value={selectedCompanyId}
                onChange={(e) => {
                  setSelectedCompanyId(e.target.value);
                  setSelectedInviteProjectIds([]);
                }}
                required
                className="ys-select"
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.lifecycleStage})
                  </option>
                ))}
              </select>
              <select
                aria-label="Perfil no Portal"
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as typeof inviteRole)}
                className="ys-select"
                style={{ width: 'auto' }}
              >
                <option value="client_owner">client_owner</option>
                <option value="client_member">client_member</option>
                <option value="client_viewer">client_viewer</option>
              </select>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.55rem' }}>
            <input
              type="text"
              value={inviteFullName}
              onChange={(e) => setInviteFullName(e.target.value)}
              placeholder="Nome completo do membro (opcional)"
              className="ys-input"
            />
            <div>
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => { const v = e.target.value; setInviteEmail(v); setFormErrors((p) => ({ ...p, inviteEmail: validateEmail(v, lang, true) })); }}
                onBlur={() => setFormErrors((p) => ({ ...p, inviteEmail: validateEmail(inviteEmail, lang, true) }))}
                placeholder="E-mail do cliente *"
                className="ys-input"
                style={{ borderColor: formErrors.inviteEmail ? '#f87171' : undefined }}
              />
              <FieldError message={formErrors.inviteEmail} />
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginBottom: '0.35rem' }}>
              Projetos vigentes para compartilhar neste convite:
            </div>
            {companyProjects.length === 0 ? (
              <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                Nenhum projeto cadastrado para esta empresa.{' '}
                <Link to="/projects" style={{ color: '#38bdf8' }}>Criar Projeto →</Link>
              </div>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                {companyProjects.map((p) => {
                  const checked = selectedInviteProjectIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.35rem 0.6rem',
                        borderRadius: '8px',
                        border: checked ? '1px solid rgba(56,189,248,0.55)' : '1px solid #334155',
                        background: checked ? 'rgba(56,189,248,0.14)' : '#0b1120',
                        fontSize: '0.78rem',
                        color: '#e2e8f0',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleInviteProject(p.id)}
                      />
                      <span>{p.name}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <button type="submit" disabled={inviting || companies.length === 0} className="ys-btn ys-btn-primary">
            <Send size={14} /> {inviting ? 'Gerando...' : 'Gerar Convite Seguro'}
          </button>

          {inviteResult && (
            <div style={{ padding: '0.75rem', borderRadius: '8px', background: 'rgba(52, 211, 153, 0.1)', border: '1px solid rgba(52, 211, 153, 0.35)', fontSize: '0.8rem', color: '#a7f3d0', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              <div><strong>Código de Ativação:</strong> {inviteResult.activationCode}</div>
              <div style={{ wordBreak: 'break-all' }}><strong>Link:</strong> {inviteResult.inviteUrl}</div>
              <button type="button" onClick={() => void copyInviteText()} className="ys-btn" style={{ alignSelf: 'flex-start', marginTop: '0.2rem' }}>
                <Copy size={13} /> Copiar Convite
              </button>
            </div>
          )}
        </form>

        <div className="ys-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <FolderKanban size={16} color="#38bdf8" /> Compartilhar Projeto e Publicar Atualização
          </h2>

          <form noValidate onSubmit={handleEnableProject} style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            <div>
              <select
                aria-label="Projeto vigente"
                value={selectedProjectId}
                onChange={(e) => { setSelectedProjectId(e.target.value); if (formErrors.projectId) setFormErrors((p) => ({ ...p, projectId: null })); }}
                className="ys-select"
              >
                {projects.length === 0 ? (
                  <option value="">Nenhum projeto vigente cadastrado</option>
                ) : (
                  projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.companyName} ({p.status})
                    </option>
                  ))
                )}
              </select>
              <FieldError message={formErrors.projectId} />
            </div>
            <input
              type="text"
              value={publicName}
              onChange={(e) => setPublicName(e.target.value)}
              placeholder="Nome público no Portal (opcional)"
              className="ys-input"
            />
            <input
              type="text"
              value={publicSummary}
              onChange={(e) => setPublicSummary(e.target.value)}
              placeholder="Resumo para o cliente (opcional)"
              className="ys-input"
            />
            <button type="submit" disabled={projects.length === 0} className="ys-btn">
              Habilitar / Atualizar Visibilidade no Portal
            </button>
          </form>

          <form noValidate onSubmit={handlePublishUpdate} style={{ borderTop: '1px solid #1e293b', paddingTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            <div>
              <input
                type="text"
                value={updateTitle}
                onChange={(e) => { setUpdateTitle(e.target.value); if (formErrors.updateTitle) setFormErrors((p) => ({ ...p, updateTitle: null })); }}
                placeholder="Título da atualização *"
                className="ys-input"
                style={{ borderColor: formErrors.updateTitle ? '#f87171' : undefined }}
              />
              <FieldError message={formErrors.updateTitle} />
            </div>
            <div>
              <textarea
                rows={2}
                value={updateBody}
                onChange={(e) => { setUpdateBody(e.target.value); if (formErrors.updateBody) setFormErrors((p) => ({ ...p, updateBody: null })); }}
                placeholder="Resumo do marco ou entrega concluída *"
                className="ys-input"
                style={{ borderColor: formErrors.updateBody ? '#f87171' : undefined }}
              />
              <FieldError message={formErrors.updateBody} />
            </div>
            <button type="submit" disabled={projects.length === 0} className="ys-btn ys-btn-primary">
              Publicar Atualização no Portal
            </button>
          </form>
        </div>
      </div>

      <section className="ys-card">
        <h2 style={{ margin: '0 0 0.75rem', fontSize: '1rem', fontWeight: 700, color: '#f8fafc' }}>
          Fila de Solicitações Externas ({requests.length})
        </h2>
        {requests.length === 0 ? (
          <div style={{ fontSize: '0.84rem', color: '#64748b' }}>Nenhuma solicitação aberta no Portal.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {requests.map((r) => (
              <div key={r.id} className="ys-card-elevated" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
                <div>
                  <div style={{ fontWeight: 600, color: '#f8fafc', fontSize: '0.88rem' }}>{r.title}</div>
                  <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
                    {r.company_name || `Empresa #${r.company_id}`} · {r.category} · {r.external_status} · {r.created_by_email}
                  </div>
                </div>
                {!r.linked_task_id && (
                  <button type="button" onClick={() => void handleConvertTask(r.id)} className="ys-btn">
                    Converter em Tarefa
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

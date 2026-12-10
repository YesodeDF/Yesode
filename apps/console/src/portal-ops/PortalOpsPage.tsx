import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, ExternalLink, FolderKanban, Megaphone, Send, Star, UserPlus } from 'lucide-react';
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

interface PortalFeedbackSummary {
  id: number;
  company_id: number;
  company_name: string;
  project_name: string | null;
  author_email: string;
  category: string;
  rating: number;
  comment: string;
  created_at: string;
}

interface PortalAnnouncementSummary {
  id: number;
  company_name: string;
  category: string;
  title: string;
  body: string;
  published_at: string;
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

  const [feedbacks, setFeedbacks] = useState<PortalFeedbackSummary[]>([]);
  const [announcements, setAnnouncements] = useState<PortalAnnouncementSummary[]>([]);
  const [newsCompanyId, setNewsCompanyId] = useState<string>('');
  const [newsCategory, setNewsCategory] = useState<'news' | 'release' | 'maintenance' | 'milestone'>('news');
  const [newsTitle, setNewsTitle] = useState('');
  const [newsBody, setNewsBody] = useState('');
  const [openingPreview, setOpeningPreview] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [reqRes, coRes, prRes, fbRes, annRes] = await Promise.all([
      adminFetch('/api/internal/os?action=portal-requests'),
      adminFetch('/api/internal/os?action=crm-companies&pageSize=100'),
      adminFetch('/api/internal/os?action=projects&pageSize=100'),
      adminFetch('/api/internal/os?action=portal-feedbacks'),
      adminFetch('/api/internal/os?action=portal-announcements'),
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
    if (fbRes.ok) {
      const d = (await fbRes.json()) as { items?: PortalFeedbackSummary[] };
      setFeedbacks(d.items || []);
    }
    if (annRes.ok) {
      const d = (await annRes.json()) as { items?: PortalAnnouncementSummary[] };
      setAnnouncements(d.items || []);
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

  const handleOpenAdminPreview = async () => {
    const effectiveCompanyId = resolveInitialSelectValue(selectedCompanyId, companies);
    if (!effectiveCompanyId) {
      toast.warning('Selecione um cliente/empresa para abrir o Portal.');
      return;
    }
    setOpeningPreview(true);
    setPreviewUrl(null);
    try {
      const res = await adminFetch('/api/internal/os?action=portal-admin-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId: Number(effectiveCompanyId) }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.previewUrl) {
        setPreviewUrl(String(data.previewUrl));
        window.open(String(data.previewUrl), '_blank', 'noopener,noreferrer');
        toast.success('Preview do Portal gerado', `Visualizando: ${data.companyName}`);
      } else {
        toast.error(data?.error || 'Não foi possível gerar o preview administrativo.');
      }
    } finally {
      setOpeningPreview(false);
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = {
      newsTitle: validateRequiredText(newsTitle, 'o título da notícia', lang),
      newsBody: validateRequiredText(newsBody, 'o conteúdo da notícia', lang),
    };
    setFormErrors((p) => ({ ...p, ...errs }));
    if (hasValidationErrors(errs)) {
      toast.warning(getValidationSummaryTitle(lang), errs.newsTitle || errs.newsBody || undefined);
      return;
    }
    const res = await adminFetch('/api/internal/os?action=portal-announcement-create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyId: newsCompanyId ? Number(newsCompanyId) : null,
        category: newsCategory,
        title: newsTitle.trim(),
        body: newsBody.trim(),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      toast.success('Notícia publicada no Portal');
      setNewsTitle('');
      setNewsBody('');
      void loadAll();
    } else {
      toast.error(data?.error || 'Erro ao publicar notícia.');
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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Portal do Cliente (Operação Interna)
          </h1>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Selecione o cliente e os projetos vigentes para gerar convites seguros, compartilhar entregas e publicar atualizações.
          </p>
        </div>

        <div className="ys-card-elevated" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', padding: '0.55rem 0.75rem' }}>
          <button
            type="button"
            disabled={openingPreview || companies.length === 0}
            onClick={() => void handleOpenAdminPreview()}
            className="ys-btn ys-btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <ExternalLink size={14} />
            {openingPreview ? 'Abrindo...' : 'Abrir Portal como Cliente'}
          </button>
          {previewUrl && (
            <a
              href={previewUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ fontSize: '0.76rem', color: '#b45309', textDecoration: 'underline' }}
            >
              Abrir link direto
            </a>
          )}
        </div>
      </div>

      <div className="ys-grid-2col">
        <form noValidate onSubmit={handleInvite} className="ys-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <UserPlus size={16} color="var(--accent-primary)" /> Convidar Membro Externo
          </h2>

          {companies.length === 0 ? (
            <div style={{ padding: '0.75rem', borderRadius: '8px', background: 'rgba(251, 191, 36, 0.1)', border: '1px solid rgba(251, 191, 36, 0.35)', fontSize: '0.82rem', color: '#fde68a' }}>
              Nenhum cliente/empresa cadastrado ainda.{' '}
              <Link to="/clients" style={{ color: 'var(--accent-primary)', fontWeight: 700 }}>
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
                style={{ borderColor: formErrors.inviteEmail ? 'var(--color-danger)' : undefined }}
              />
              <FieldError message={formErrors.inviteEmail} />
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
              Projetos vigentes para compartilhar neste convite:
            </div>
            {companyProjects.length === 0 ? (
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Nenhum projeto cadastrado para esta empresa.{' '}
                <Link to="/projects" style={{ color: 'var(--accent-primary)' }}>Criar Projeto →</Link>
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
                        border: checked ? '1px solid rgba(56,189,248,0.55)' : '1px solid var(--border-strong)',
                        background: checked ? 'rgba(56,189,248,0.14)' : 'var(--bg-elevated)',
                        fontSize: '0.78rem',
                        color: 'var(--text-primary)',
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
          <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <FolderKanban size={16} color="var(--accent-primary)" /> Compartilhar Projeto e Publicar Atualização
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

          <form noValidate onSubmit={handlePublishUpdate} style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            <div>
              <input
                type="text"
                value={updateTitle}
                onChange={(e) => { setUpdateTitle(e.target.value); if (formErrors.updateTitle) setFormErrors((p) => ({ ...p, updateTitle: null })); }}
                placeholder="Título da atualização *"
                className="ys-input"
                style={{ borderColor: formErrors.updateTitle ? 'var(--color-danger)' : undefined }}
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
                style={{ borderColor: formErrors.updateBody ? 'var(--color-danger)' : undefined }}
              />
              <FieldError message={formErrors.updateBody} />
            </div>
            <button type="submit" disabled={projects.length === 0} className="ys-btn ys-btn-primary">
              Publicar Atualização no Portal
            </button>
          </form>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <div className="ys-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Megaphone size={16} color="#b45309" />
            <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Publicar Notícia / Comunicado no Portal
            </h2>
          </div>

          <form noValidate onSubmit={handlePublishAnnouncement} style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              <select
                aria-label="Destino da notícia"
                value={newsCompanyId}
                onChange={(e) => setNewsCompanyId(e.target.value)}
                className="ys-select"
              >
                <option value="">Todos os clientes (Comunicado Geral)</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Categoria da notícia"
                value={newsCategory}
                onChange={(e) => setNewsCategory(e.target.value as 'news' | 'release' | 'maintenance' | 'milestone')}
                className="ys-select"
              >
                <option value="news">Novidade</option>
                <option value="release">Lançamento</option>
                <option value="milestone">Marco</option>
                <option value="maintenance">Manutenção</option>
              </select>
            </div>
            <div>
              <input
                type="text"
                value={newsTitle}
                onChange={(e) => { setNewsTitle(e.target.value); if (formErrors.newsTitle) setFormErrors((p) => ({ ...p, newsTitle: null })); }}
                placeholder="Título da notícia ou comunicado *"
                className="ys-input"
                style={{ borderColor: formErrors.newsTitle ? 'var(--color-danger)' : undefined }}
              />
              <FieldError message={formErrors.newsTitle} />
            </div>
            <div>
              <textarea
                rows={2}
                value={newsBody}
                onChange={(e) => { setNewsBody(e.target.value); if (formErrors.newsBody) setFormErrors((p) => ({ ...p, newsBody: null })); }}
                placeholder="Mensagem que será exibida na aba Notícias do Portal *"
                className="ys-input"
                style={{ borderColor: formErrors.newsBody ? 'var(--color-danger)' : undefined }}
              />
              <FieldError message={formErrors.newsBody} />
            </div>
            <button type="submit" className="ys-btn ys-btn-primary">
              Publicar Notícia no Portal
            </button>
          </form>

          {announcements.length > 0 && (
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>Últimas notícias publicadas</div>
              {announcements.slice(0, 4).map((a) => (
                <div key={a.id} style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  <strong>{a.title}</strong> · <span style={{ color: 'var(--text-muted)' }}>{a.company_name}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="ys-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Star size={16} color="#b45309" />
              <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Avaliações e Feedbacks Recebidos ({feedbacks.length})
              </h2>
            </div>
          </div>
          {feedbacks.length === 0 ? (
            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>Nenhuma avaliação enviada pelos clientes até o momento.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', maxHeight: 300, overflowY: 'auto' }}>
              {feedbacks.map((fb) => (
                <div key={fb.id} className="ys-card-elevated" style={{ padding: '0.65rem 0.75rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem' }}>
                      {fb.company_name} {fb.project_name ? `· ${fb.project_name}` : ''}
                    </span>
                    <span style={{ color: '#b45309', fontSize: '0.82rem', fontWeight: 700 }}>
                      {'★'.repeat(fb.rating)}{'☆'.repeat(Math.max(0, 5 - fb.rating))} ({fb.rating}/5)
                    </span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>{fb.comment}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                    {fb.category} · {fb.author_email}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <section className="ys-card">
        <h2 style={{ margin: '0 0 0.75rem', fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
          Fila de Solicitações Externas ({requests.length})
        </h2>
        {requests.length === 0 ? (
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>Nenhuma solicitação aberta no Portal.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {requests.map((r) => (
              <div key={r.id} className="ys-card-elevated" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.88rem' }}>{r.title}</div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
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

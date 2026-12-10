import React, { useState } from 'react';
import { Copy, FolderKanban, Send, Star, UserPlus } from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import { useConsoleLang } from '@/i18n/consoleLocale';
import { useToast } from '@/presentation/components/ToastProvider';
import { FieldError } from '@/presentation/forms/FieldError';
import {
  getValidationSummaryTitle,
  hasValidationErrors,
  validateEmail,
  validateRequiredSelect,
  validateRequiredText,
} from '@/presentation/forms/formValidation';
import type { ClientDetailPayload } from './clientWorkspaceTypes';

interface ClientAccessTabProps {
  companyId: number;
  detail: ClientDetailPayload;
  onReload: () => Promise<void>;
}

export const ClientAccessTab: React.FC<ClientAccessTabProps> = ({
  companyId,
  detail,
  onReload,
}) => {
  const toast = useToast();
  const { lang } = useConsoleLang();

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteFullName, setInviteFullName] = useState('');
  const [inviteRole, setInviteRole] = useState<'client_owner' | 'client_member' | 'client_viewer'>('client_member');
  const [selectedProjectIds, setSelectedProjectIds] = useState<number[]>([]);
  const [inviteResult, setInviteResult] = useState<{ activationCode: string; inviteUrl: string } | null>(null);
  const [inviting, setInviting] = useState(false);

  const [selectedProjectId, setSelectedProjectId] = useState<string>(() =>
    detail.projects[0] ? String(detail.projects[0].id) : '',
  );
  const [publicName, setPublicName] = useState('');
  const [publicSummary, setPublicSummary] = useState('');
  const [updateTitle, setUpdateTitle] = useState('');
  const [updateBody, setUpdateBody] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string | null>>({});

  const toggleProject = (pid: number) => {
    setSelectedProjectIds((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid],
    );
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = {
      inviteEmail: validateEmail(inviteEmail, lang, true),
    };
    setFormErrors((p) => ({ ...p, ...errs }));
    if (hasValidationErrors(errs)) {
      toast.warning(getValidationSummaryTitle(lang), errs.inviteEmail || undefined);
      return;
    }
    setInviting(true);
    setInviteResult(null);
    try {
      const res = await adminFetch('/api/internal/os?action=portal-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId,
          email: inviteEmail.trim(),
          fullName: inviteFullName.trim() || undefined,
          role: inviteRole,
          projectIds: selectedProjectIds,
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
        setSelectedProjectIds([]);
        await onReload();
      } else {
        toast.error(data?.error || 'Erro ao gerar convite.', undefined, data?.hint);
      }
    } finally {
      setInviting(false);
    }
  };

  const handleMembershipStatus = async (
    membershipId: number,
    status: 'active' | 'suspended' | 'revoked',
  ) => {
    const res = await adminFetch('/api/internal/os?action=portal-membership-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ membershipId, status }),
    });
    if (res.ok) {
      toast.success(`Acesso atualizado para ${status}`);
      await onReload();
    } else {
      toast.error('Erro ao atualizar status do membro.');
    }
  };

  const handleEnableProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = {
      projectId: validateRequiredSelect(selectedProjectId, 'o projeto', lang),
    };
    setFormErrors((p) => ({ ...p, ...errs }));
    if (hasValidationErrors(errs)) return;

    const res = await adminFetch('/api/internal/os?action=portal-project-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: Number(selectedProjectId),
        isEnabled: true,
        publicName: publicName.trim() || undefined,
        publicSummary: publicSummary.trim() || undefined,
      }),
    });
    if (res.ok) {
      toast.success('Projeto habilitado no Portal');
      await onReload();
    } else {
      const data = await res.json().catch(() => ({}));
      toast.error(data?.error || 'Erro ao habilitar projeto.');
    }
  };

  const handlePublishUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = {
      projectId: validateRequiredSelect(selectedProjectId, 'o projeto', lang),
      updateTitle: validateRequiredText(updateTitle, 'o título da atualização', lang),
      updateBody: validateRequiredText(updateBody, 'o conteúdo da atualização', lang),
    };
    setFormErrors((p) => ({ ...p, ...errs }));
    if (hasValidationErrors(errs)) {
      toast.warning(getValidationSummaryTitle(lang), errs.updateTitle || errs.updateBody || undefined);
      return;
    }

    const res = await adminFetch('/api/internal/os?action=portal-project-update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: Number(selectedProjectId),
        title: updateTitle.trim(),
        body: updateBody.trim(),
      }),
    });
    if (res.ok) {
      toast.success('Atualização publicada no Portal');
      setUpdateTitle('');
      setUpdateBody('');
      await onReload();
    } else {
      const data = await res.json().catch(() => ({}));
      toast.error(data?.error || 'Erro ao publicar atualização.');
    }
  };

  const copyInviteText = async () => {
    if (!inviteResult) return;
    await navigator.clipboard
      ?.writeText(`Link de ativação: ${inviteResult.inviteUrl}\nCódigo: ${inviteResult.activationCode}`)
      .then(() => toast.info('Convite copiado'))
      .catch(() => toast.error('Falha ao copiar convite'));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <div className="ys-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <UserPlus size={16} color="var(--accent-primary)" />
            <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Enviar Convite de Acesso ao Portal
            </h2>
          </div>

          <form noValidate onSubmit={handleInvite} style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.55rem' }}>
              <div>
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => {
                    const val = e.target.value;
                    setInviteEmail(val);
                    setFormErrors((p) => ({ ...p, inviteEmail: validateEmail(val, lang, true) }));
                  }}
                  placeholder="E-mail corporativo *"
                  className="ys-input"
                  style={{ borderColor: formErrors.inviteEmail ? 'var(--color-danger)' : undefined }}
                />
                <FieldError message={formErrors.inviteEmail} />
              </div>
              <input
                type="text"
                value={inviteFullName}
                onChange={(e) => setInviteFullName(e.target.value)}
                placeholder="Nome do usuário (opcional)"
                className="ys-input"
              />
            </div>

            <select
              aria-label="Papel no Portal"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as 'client_owner' | 'client_member' | 'client_viewer')}
              className="ys-select"
            >
              <option value="client_owner">Responsável (client_owner)</option>
              <option value="client_member">Membro (client_member)</option>
              <option value="client_viewer">Visualizador (client_viewer)</option>
            </select>

            {detail.projects.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  Compartilhar projetos deste cliente já no convite:
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                  {detail.projects.map((p) => (
                    <label
                      key={p.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        fontSize: '0.78rem',
                        color: 'var(--text-secondary)',
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-strong)',
                        borderRadius: '6px',
                        padding: '0.3rem 0.55rem',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={selectedProjectIds.includes(p.id)}
                        onChange={() => toggleProject(p.id)}
                      />
                      {p.name}
                    </label>
                  ))}
                </div>
              </div>
            )}

            <button type="submit" disabled={inviting} className="ys-btn ys-btn-primary">
              <Send size={14} /> {inviting ? 'Gerando...' : 'Gerar Convite Seguro'}
            </button>
          </form>

          {inviteResult && (
            <div className="ys-card-elevated" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              <div>
                <strong>Código de ativação:</strong>{' '}
                <code style={{ color: '#b45309' }}>{inviteResult.activationCode}</code>
              </div>
              <div style={{ wordBreak: 'break-all', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                {inviteResult.inviteUrl}
              </div>
              <button type="button" onClick={() => void copyInviteText()} className="ys-btn" style={{ alignSelf: 'flex-start' }}>
                <Copy size={13} /> Copiar link e código
              </button>
            </div>
          )}
        </div>

        <div className="ys-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FolderKanban size={16} color="var(--color-success)" />
            <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Projetos no Portal & Atualizações
            </h2>
          </div>

          <form noValidate onSubmit={handleEnableProject} style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            <select
              aria-label="Projeto deste cliente"
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="ys-select"
            >
              {detail.projects.length === 0 ? (
                <option value="">Nenhum projeto cadastrado para este cliente</option>
              ) : (
                detail.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.status})
                  </option>
                ))
              )}
            </select>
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
              placeholder="Resumo visível para o cliente (opcional)"
              className="ys-input"
            />
            <button type="submit" disabled={detail.projects.length === 0} className="ys-btn">
              Habilitar / Atualizar Visibilidade no Portal
            </button>
          </form>

          <form noValidate onSubmit={handlePublishUpdate} style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.7rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <input
              type="text"
              value={updateTitle}
              onChange={(e) => setUpdateTitle(e.target.value)}
              placeholder="Título da atualização do projeto *"
              className="ys-input"
            />
            <textarea
              rows={2}
              value={updateBody}
              onChange={(e) => setUpdateBody(e.target.value)}
              placeholder="Resumo do marco ou entrega concluída *"
              className="ys-input"
            />
            <button type="submit" disabled={detail.projects.length === 0} className="ys-btn ys-btn-primary">
              Publicar Atualização para o Cliente
            </button>
          </form>
        </div>
      </div>

      <div className="ys-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
          Usuários & Convites ({detail.portal.members.length} ativos · {detail.portal.invitations.length} convites)
        </h3>
        {detail.portal.members.length === 0 && detail.portal.invitations.length === 0 ? (
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Nenhum usuário ou convite registrado para este cliente.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {detail.portal.members.map((m) => (
              <div key={m.id} className="ys-card-elevated" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.86rem' }}>
                    {m.full_name || m.email} <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>({m.email})</span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Papel: {m.role} · Status: <strong style={{ color: m.status === 'active' ? 'var(--color-success)' : '#b45309' }}>{m.status}</strong>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  {m.status !== 'active' && (
                    <button type="button" onClick={() => void handleMembershipStatus(m.id, 'active')} className="ys-btn">
                      Reativar
                    </button>
                  )}
                  {m.status === 'active' && (
                    <button type="button" onClick={() => void handleMembershipStatus(m.id, 'suspended')} className="ys-btn">
                      Suspender
                    </button>
                  )}
                  {m.status !== 'revoked' && (
                    <button type="button" onClick={() => void handleMembershipStatus(m.id, 'revoked')} className="ys-btn" style={{ color: 'var(--color-danger)' }}>
                      Revogar
                    </button>
                  )}
                </div>
              </div>
            ))}
            {detail.portal.invitations.map((inv) => (
              <div key={`inv-${inv.id}`} style={{ fontSize: '0.8rem', color: 'var(--text-muted)', padding: '0.45rem 0.65rem', borderRadius: '6px', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                Convite: <strong style={{ color: 'var(--text-primary)' }}>{inv.email}</strong> · {inv.role} · status: {inv.status}
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
        <div className="ys-card">
          <h3 style={{ margin: '0 0 0.65rem', fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Chamados do Cliente ({detail.portal.requests.length})
          </h3>
          {detail.portal.requests.length === 0 ? (
            <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>Nenhum chamado aberto por este cliente.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {detail.portal.requests.map((r) => (
                <div key={r.id} className="ys-card-elevated" style={{ padding: '0.6rem 0.75rem' }}>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem' }}>{r.title}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    {r.category} · {r.external_status} · {r.created_by_email}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="ys-card">
          <h3 style={{ margin: '0 0 0.65rem', fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Star size={15} color="#b45309" /> Feedbacks Recebidos ({detail.portal.feedbacks.length})
          </h3>
          {detail.portal.feedbacks.length === 0 ? (
            <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>Nenhuma avaliação enviada por este cliente.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {detail.portal.feedbacks.map((f) => (
                <div key={f.id} className="ys-card-elevated" style={{ padding: '0.6rem 0.75rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                    <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{f.category}</span>
                    <span style={{ color: '#b45309' }}>{'★'.repeat(f.rating)} ({f.rating}/5)</span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>{f.comment}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { CheckCircle2, ClipboardCheck, StickyNote } from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import { useConsoleLang } from '@/i18n/consoleLocale';
import { useToast } from '@/presentation/components/ToastProvider';
import { FieldError } from '@/presentation/forms/FieldError';
import {
  getValidationSummaryTitle,
  hasValidationErrors,
  validateRequiredText,
} from '@/presentation/forms/formValidation';
import type { ClientDetailPayload } from './clientWorkspaceTypes';

interface ClientNotesDecisionsTabProps {
  companyId: number;
  detail: ClientDetailPayload;
  onReload: () => Promise<void>;
}

const DECISION_CATEGORIES: Record<string, string> = {
  architecture: 'Arquitetura',
  scope: 'Escopo',
  commercial: 'Comercial',
  timeline: 'Prazo',
  product: 'Produto',
  operations: 'Operação',
};

const DECISION_STATUS_STYLE: Record<string, { label: string; color: string }> = {
  proposed: { label: 'Proposta', color: '#b45309' },
  approved: { label: 'Aprovada', color: 'var(--color-success)' },
  superseded: { label: 'Substituída', color: 'var(--text-muted)' },
  cancelled: { label: 'Cancelada', color: 'var(--color-danger)' },
};

export const ClientNotesDecisionsTab: React.FC<ClientNotesDecisionsTabProps> = ({
  companyId,
  detail,
  onReload,
}) => {
  const toast = useToast();
  const { lang } = useConsoleLang();

  const [noteKind, setNoteKind] = useState('note');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');

  const [decCategory, setDecCategory] = useState('architecture');
  const [decStatus, setDecStatus] = useState('approved');
  const [decProjectId, setDecProjectId] = useState('');
  const [decTitle, setDecTitle] = useState('');
  const [decContext, setDecContext] = useState('');
  const [decText, setDecText] = useState('');
  const [decImpact, setDecImpact] = useState('');
  const [decBy, setDecBy] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = { noteTitle: validateRequiredText(noteTitle, 'o título da anotação', lang) };
    setErrors((p) => ({ ...p, ...errs }));
    if (hasValidationErrors(errs)) {
      toast.warning(getValidationSummaryTitle(lang), errs.noteTitle || undefined);
      return;
    }
    const res = await adminFetch('/api/internal/os?action=client-note-create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyId,
        kind: noteKind,
        title: noteTitle.trim(),
        body: noteBody.trim(),
      }),
    });
    if (res.ok) {
      toast.success('Anotação registrada');
      setNoteTitle('');
      setNoteBody('');
      await onReload();
    } else {
      const data = await res.json().catch(() => ({}));
      toast.error(data?.error || 'Erro ao salvar anotação.');
    }
  };

  const handleCreateDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = {
      decTitle: validateRequiredText(decTitle, 'o título da decisão', lang),
      decText: validateRequiredText(decText, 'a decisão tomada', lang),
    };
    setErrors((p) => ({ ...p, ...errs }));
    if (hasValidationErrors(errs)) {
      toast.warning(getValidationSummaryTitle(lang), errs.decTitle || errs.decText || undefined);
      return;
    }
    const res = await adminFetch('/api/internal/os?action=client-decision-create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyId,
        projectId: decProjectId ? Number(decProjectId) : null,
        category: decCategory,
        status: decStatus,
        title: decTitle.trim(),
        context: decContext.trim(),
        decisionText: decText.trim(),
        impact: decImpact.trim(),
        decidedBy: decBy.trim() || undefined,
      }),
    });
    if (res.ok) {
      toast.success('Decisão registrada');
      setDecTitle('');
      setDecContext('');
      setDecText('');
      setDecImpact('');
      setDecBy('');
      await onReload();
    } else {
      const data = await res.json().catch(() => ({}));
      toast.error(data?.error || 'Erro ao registrar decisão.');
    }
  };

  const handleDecisionStatus = async (decisionId: number, status: string) => {
    const res = await adminFetch('/api/internal/os?action=client-decision-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId, decisionId, status }),
    });
    if (res.ok) {
      toast.success('Status da decisão atualizado');
      await onReload();
    } else {
      toast.error('Erro ao atualizar decisão.');
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1rem', alignItems: 'start' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <form noValidate onSubmit={handleCreateNote} className="ys-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <StickyNote size={16} color="#b45309" />
            <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Anotações Internas
            </h2>
          </div>

          <select aria-label="Tipo de anotação" value={noteKind} onChange={(e) => setNoteKind(e.target.value)} className="ys-select">
            <option value="note">Anotação Geral</option>
            <option value="meeting">Ata / Reunião</option>
            <option value="call">Ligação / Alinhamento</option>
            <option value="follow_up">Follow-up</option>
            <option value="email">Resumo de E-mail</option>
          </select>

          <div>
            <input
              type="text"
              value={noteTitle}
              onChange={(e) => {
                setNoteTitle(e.target.value);
                if (errors.noteTitle) setErrors((p) => ({ ...p, noteTitle: null }));
              }}
              placeholder="Título da anotação *"
              className="ys-input"
              style={{ borderColor: errors.noteTitle ? 'var(--color-danger)' : undefined }}
            />
            <FieldError message={errors.noteTitle} />
          </div>

          <textarea
            rows={3}
            value={noteBody}
            onChange={(e) => setNoteBody(e.target.value)}
            placeholder="Detalhes internos da conversa, contexto ou observações da equipe..."
            className="ys-input"
          />

          <button type="submit" className="ys-btn ys-btn-primary" style={{ alignSelf: 'flex-start' }}>
            Adicionar Anotação
          </button>
        </form>

        <div className="ys-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <h3 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Histórico de Anotações ({detail.notes.length})
          </h3>
          {detail.notes.length === 0 ? (
            <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>Nenhuma anotação interna registrada.</div>
          ) : (
            detail.notes.map((n) => (
              <div key={n.id} className="ys-card-elevated" style={{ padding: '0.65rem 0.8rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <strong style={{ color: 'var(--text-primary)', fontSize: '0.86rem' }}>{n.title}</strong>
                  <span style={{ fontSize: '0.72rem', color: '#b45309', textTransform: 'uppercase' }}>{n.kind}</span>
                </div>
                {n.body && <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.25rem', whiteSpace: 'pre-wrap' }}>{n.body}</div>}
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
                  {n.actor_email || 'Equipe'} · {new Date(n.created_at).toLocaleString('pt-BR')}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <form noValidate onSubmit={handleCreateDecision} className="ys-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ClipboardCheck size={16} color="var(--color-success)" />
            <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Registrar Decisão no Cliente
            </h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
            <select aria-label="Categoria da decisão" value={decCategory} onChange={(e) => setDecCategory(e.target.value)} className="ys-select">
              {Object.entries(DECISION_CATEGORIES).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <select aria-label="Status da decisão" value={decStatus} onChange={(e) => setDecStatus(e.target.value)} className="ys-select">
              <option value="approved">Aprovada</option>
              <option value="proposed">Proposta</option>
              <option value="superseded">Substituída</option>
              <option value="cancelled">Cancelada</option>
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
            <select aria-label="Projeto da decisão" value={decProjectId} onChange={(e) => setDecProjectId(e.target.value)} className="ys-select">
              <option value="">Geral da conta</option>
              {detail.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={decBy}
              onChange={(e) => setDecBy(e.target.value)}
              placeholder="Decisor / Aprovador (opcional)"
              className="ys-input"
            />
          </div>

          <div>
            <input
              type="text"
              value={decTitle}
              onChange={(e) => {
                setDecTitle(e.target.value);
                if (errors.decTitle) setErrors((p) => ({ ...p, decTitle: null }));
              }}
              placeholder="Título da decisão *"
              className="ys-input"
              style={{ borderColor: errors.decTitle ? 'var(--color-danger)' : undefined }}
            />
            <FieldError message={errors.decTitle} />
          </div>

          <div>
            <textarea
              rows={2}
              value={decText}
              onChange={(e) => {
                setDecText(e.target.value);
                if (errors.decText) setErrors((p) => ({ ...p, decText: null }));
              }}
              placeholder="O que foi decidido? *"
              className="ys-input"
              style={{ borderColor: errors.decText ? 'var(--color-danger)' : undefined }}
            />
            <FieldError message={errors.decText} />
          </div>

          <input
            type="text"
            value={decContext}
            onChange={(e) => setDecContext(e.target.value)}
            placeholder="Contexto / Justificativa (opcional)"
            className="ys-input"
          />
          <input
            type="text"
            value={decImpact}
            onChange={(e) => setDecImpact(e.target.value)}
            placeholder="Impacto esperado em escopo, prazo ou custo (opcional)"
            className="ys-input"
          />

          <button type="submit" className="ys-btn ys-btn-primary" style={{ alignSelf: 'flex-start' }}>
            <CheckCircle2 size={14} /> Registrar Decisão
          </button>
        </form>

        <div className="ys-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <h3 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Registro de Decisões ({detail.decisions.length})
          </h3>
          {detail.decisions.length === 0 ? (
            <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>Nenhuma decisão registrada para este cliente.</div>
          ) : (
            detail.decisions.map((d) => {
              const st = DECISION_STATUS_STYLE[d.status] || DECISION_STATUS_STYLE.approved;
              return (
                <div key={d.id} className="ys-card-elevated" style={{ padding: '0.7rem 0.8rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                    <strong style={{ color: 'var(--text-primary)', fontSize: '0.88rem' }}>{d.title}</strong>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <span style={{ fontSize: '0.72rem', color: 'var(--accent-primary)' }}>
                        {DECISION_CATEGORIES[d.category] || d.category}
                      </span>
                      <select
                        aria-label={`Alterar status da decisão ${d.title}`}
                        value={d.status}
                        onChange={(e) => void handleDecisionStatus(d.id, e.target.value)}
                        style={{
                          background: 'var(--bg-elevated)',
                          border: `1px solid ${st.color}`,
                          color: st.color,
                          borderRadius: '6px',
                          fontSize: '0.72rem',
                          padding: '0.15rem 0.4rem',
                        }}
                      >
                        <option value="proposed">Proposta</option>
                        <option value="approved">Aprovada</option>
                        <option value="superseded">Substituída</option>
                        <option value="cancelled">Cancelada</option>
                      </select>
                    </div>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>{d.decision_text}</div>
                  {d.context && (
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      <strong>Contexto:</strong> {d.context}
                    </div>
                  )}
                  {d.impact && (
                    <div style={{ fontSize: '0.76rem', color: '#93c5fd' }}>
                      <strong>Impacto:</strong> {d.impact}
                    </div>
                  )}
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    {d.project_name ? `Projeto: ${d.project_name} · ` : ''}Decisor: {d.decided_by || d.created_by_email} · {String(d.decided_at).slice(0, 10)}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

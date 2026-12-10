import React, { useState } from 'react';
import { FileBarChart2, Plus } from 'lucide-react';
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

interface ClientReportsTabProps {
  companyId: number;
  detail: ClientDetailPayload;
  onReload: () => Promise<void>;
}

const HEALTH_BADGES: Record<string, { label: string; color: string; bg: string }> = {
  on_track: { label: 'No Prazo', color: 'var(--color-success)', bg: 'rgba(16, 185, 129, 0.14)' },
  attention: { label: 'Atenção', color: '#b45309', bg: 'rgba(245, 158, 11, 0.14)' },
  critical: { label: 'Crítico', color: 'var(--color-danger)', bg: 'rgba(239, 68, 68, 0.14)' },
};

const TYPE_LABELS: Record<string, string> = {
  weekly: 'Semanal',
  biweekly: 'Quinzenal',
  monthly: 'Mensal',
  executive: 'Executivo',
  incident: 'Incidente',
};

export const ClientReportsTab: React.FC<ClientReportsTabProps> = ({
  companyId,
  detail,
  onReload,
}) => {
  const toast = useToast();
  const { lang } = useConsoleLang();

  const [reportType, setReportType] = useState('weekly');
  const [healthStatus, setHealthStatus] = useState<'on_track' | 'attention' | 'critical'>('on_track');
  const [projectId, setProjectId] = useState('');
  const [periodLabel, setPeriodLabel] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [highlights, setHighlights] = useState('');
  const [risks, setRisks] = useState('');
  const [nextSteps, setNextSteps] = useState('');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | null>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = {
      title: validateRequiredText(title, 'o título do report', lang),
      summary: validateRequiredText(summary, 'o resumo executivo', lang),
    };
    setErrors(errs);
    if (hasValidationErrors(errs)) {
      toast.warning(getValidationSummaryTitle(lang), errs.title || errs.summary || undefined);
      return;
    }

    setSaving(true);
    try {
      const res = await adminFetch('/api/internal/os?action=client-report-create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId,
          projectId: projectId ? Number(projectId) : null,
          reportType,
          healthStatus,
          periodLabel: periodLabel.trim(),
          title: title.trim(),
          summary: summary.trim(),
          highlights: highlights.trim(),
          risks: risks.trim(),
          nextSteps: nextSteps.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success('Report interno registrado');
        setTitle('');
        setPeriodLabel('');
        setSummary('');
        setHighlights('');
        setRisks('');
        setNextSteps('');
        await onReload();
      } else {
        toast.error(data?.error || 'Erro ao registrar report.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <form noValidate onSubmit={handleSubmit} className="ys-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Plus size={16} color="var(--accent-primary)" />
          <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Novo Report Interno de Acompanhamento
          </h2>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.55rem' }}>
          <select aria-label="Tipo de report" value={reportType} onChange={(e) => setReportType(e.target.value)} className="ys-select">
            <option value="weekly">Semanal</option>
            <option value="biweekly">Quinzenal</option>
            <option value="monthly">Mensal</option>
            <option value="executive">Executivo</option>
            <option value="incident">Incidente</option>
          </select>
          <select aria-label="Saúde da conta" value={healthStatus} onChange={(e) => setHealthStatus(e.target.value as 'on_track' | 'attention' | 'critical')} className="ys-select">
            <option value="on_track">Saúde: No Prazo</option>
            <option value="attention">Saúde: Atenção</option>
            <option value="critical">Saúde: Crítico</option>
          </select>
          <select aria-label="Projeto relacionado" value={projectId} onChange={(e) => setProjectId(e.target.value)} className="ys-select">
            <option value="">Geral da conta</option>
            {detail.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={periodLabel}
            onChange={(e) => setPeriodLabel(e.target.value)}
            placeholder="Período (ex: 01–07 Dez)"
            className="ys-input"
          />
        </div>

        <div>
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (errors.title) setErrors((p) => ({ ...p, title: null }));
            }}
            placeholder="Título do report *"
            className="ys-input"
            style={{ borderColor: errors.title ? 'var(--color-danger)' : undefined }}
          />
          <FieldError message={errors.title} />
        </div>

        <div>
          <textarea
            rows={2}
            value={summary}
            onChange={(e) => {
              setSummary(e.target.value);
              if (errors.summary) setErrors((p) => ({ ...p, summary: null }));
            }}
            placeholder="Resumo executivo do andamento *"
            className="ys-input"
            style={{ borderColor: errors.summary ? 'var(--color-danger)' : undefined }}
          />
          <FieldError message={errors.summary} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.55rem' }}>
          <textarea rows={2} value={highlights} onChange={(e) => setHighlights(e.target.value)} placeholder="Destaques / Entregas realizadas" className="ys-input" />
          <textarea rows={2} value={risks} onChange={(e) => setRisks(e.target.value)} placeholder="Riscos e bloqueios identificados" className="ys-input" />
          <textarea rows={2} value={nextSteps} onChange={(e) => setNextSteps(e.target.value)} placeholder="Próximos passos" className="ys-input" />
        </div>

        <button type="submit" disabled={saving} className="ys-btn ys-btn-primary" style={{ alignSelf: 'flex-start' }}>
          {saving ? 'Salvando...' : 'Salvar Report Interno'}
        </button>
      </form>

      <div className="ys-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <FileBarChart2 size={16} color="var(--accent-primary)" /> Histórico de Reports ({detail.reports.length})
        </h3>
        {detail.reports.length === 0 ? (
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>Nenhum report registrado para este cliente ainda.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {detail.reports.map((r) => {
              const badge = HEALTH_BADGES[r.health_status] || HEALTH_BADGES.on_track;
              return (
                <div key={r.id} className="ys-card-elevated" style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.92rem' }}>{r.title}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <span style={{ fontSize: '0.72rem', padding: '0.18rem 0.5rem', borderRadius: '999px', background: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                        {TYPE_LABELS[r.report_type] || r.report_type}
                        {r.period_label ? ` · ${r.period_label}` : ''}
                      </span>
                      <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '0.18rem 0.5rem', borderRadius: '999px', background: badge.bg, color: badge.color }}>
                        {badge.label}
                      </span>
                    </div>
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>{r.summary}</div>
                  {r.highlights && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--color-success)' }}>
                      <strong>Destaques:</strong> {r.highlights}
                    </div>
                  )}
                  {r.risks && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--color-danger)' }}>
                      <strong>Riscos:</strong> {r.risks}
                    </div>
                  )}
                  {r.next_steps && (
                    <div style={{ fontSize: '0.78rem', color: '#93c5fd' }}>
                      <strong>Próximos passos:</strong> {r.next_steps}
                    </div>
                  )}
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {r.project_name ? `Projeto: ${r.project_name} · ` : ''}Por {r.author_email} em{' '}
                    {new Date(r.created_at).toLocaleString('pt-BR')}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

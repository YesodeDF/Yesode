import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import { useConsoleLang } from '@/i18n/consoleLocale';
import { useToast } from '@/presentation/components/ToastProvider';
import { FieldError } from '@/presentation/forms/FieldError';
import {
  getValidationSummaryTitle,
  hasValidationErrors,
  resolveInitialSelectValue,
  validateRequiredSelect,
  validateRequiredText,
} from '@/presentation/forms/formValidation';
import type { ProjectRecord, TaskRecord } from './ProjectsRepository';

interface CompanyOption {
  id: number;
  name: string;
}

export const ProjectsPage: React.FC = () => {
  const toast = useToast();
  const { lang } = useConsoleLang();
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectCompanyId, setNewProjectCompanyId] = useState('');
  const [newProjectScope, setNewProjectScope] = useState('');
  const [newProjectTargetDate, setNewProjectTargetDate] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskProjectId, setNewTaskProjectId] = useState('');
  const [newTaskDueDate, setNewTaskDueDate] = useState('');

  const [projectErrors, setProjectErrors] = useState<{ name?: string | null; companyId?: string | null }>({});
  const [taskErrors, setTaskErrors] = useState<{ title?: string | null }>({});

  const load = useCallback(async () => {
    const [pRes, tRes, cRes] = await Promise.all([
      adminFetch('/api/internal/os?action=projects'),
      adminFetch('/api/internal/os?action=tasks'),
      adminFetch('/api/internal/os?action=crm-companies&pageSize=100'),
    ]);
    if (pRes.ok) {
      const pList = ((await pRes.json()) as { items: ProjectRecord[] }).items || [];
      setProjects(pList);
    }
    if (tRes.ok) {
      setTasks(((await tRes.json()) as { items: TaskRecord[] }).items || []);
    }
    if (cRes.ok) {
      const cList = ((await cRes.json()) as { items: CompanyOption[] }).items || [];
      setCompanies(cList);
      setNewProjectCompanyId((prev) => resolveInitialSelectValue(prev, cList));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveCompanyId = resolveInitialSelectValue(newProjectCompanyId, companies);
    const errors = {
      name: validateRequiredText(newProjectName, 'o nome do projeto', lang),
      companyId: validateRequiredSelect(effectiveCompanyId, 'o cliente/empresa', lang),
    };
    setProjectErrors(errors);
    if (hasValidationErrors(errors)) {
      toast.warning(
        getValidationSummaryTitle(lang),
        errors.name || errors.companyId || undefined,
      );
      return;
    }

    const res = await adminFetch('/api/internal/os?action=project-create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyId: Number(effectiveCompanyId),
        name: newProjectName.trim(),
        scopeSummary: newProjectScope.trim(),
        targetEndDate: newProjectTargetDate || null,
        status: 'active',
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      toast.success('Projeto criado', newProjectName.trim());
      setNewProjectName('');
      setNewProjectScope('');
      setNewProjectTargetDate('');
      setProjectErrors({});
      void load();
    } else {
      toast.error('Erro ao criar projeto', data?.error);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = {
      title: validateRequiredText(newTaskTitle, 'o título da tarefa', lang),
    };
    setTaskErrors(errors);
    if (hasValidationErrors(errors)) {
      toast.warning(getValidationSummaryTitle(lang), errors.title || undefined);
      return;
    }

    const res = await adminFetch('/api/internal/os?action=task-create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: newTaskProjectId ? Number(newTaskProjectId) : null,
        title: newTaskTitle.trim(),
        dueDate: newTaskDueDate || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      toast.success('Tarefa criada', newTaskTitle.trim());
      setNewTaskTitle('');
      setTaskErrors({});
      void load();
    } else {
      toast.error('Erro ao criar tarefa', data?.error);
    }
  };

  const handleTaskStatus = async (taskId: number, status: string) => {
    const res = await adminFetch('/api/internal/os?action=task-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId, status }),
    });
    if (!res.ok) {
      toast.error('Erro ao atualizar status da tarefa');
    }
    void load();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: 'var(--text-primary)' }}>Projetos & Tarefas</h1>
        <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          Acompanhamento de entregas, status, prazos e bloqueios por cliente.
        </p>
      </div>

      <div className="ys-grid-2col">
        <section style={panelStyle}>
          <h2 style={h2Style}>Projetos ({projects.length})</h2>
          <form noValidate onSubmit={handleCreateProject} style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginBottom: '0.85rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: '170px' }}>
                <input
                  value={newProjectName}
                  onChange={(e) => {
                    const v = e.target.value;
                    setNewProjectName(v);
                    if (projectErrors.name) setProjectErrors((p) => ({ ...p, name: validateRequiredText(v, 'o nome do projeto', lang) }));
                  }}
                  onBlur={() => setProjectErrors((p) => ({ ...p, name: validateRequiredText(newProjectName, 'o nome do projeto', lang) }))}
                  placeholder="Nome do projeto *"
                  style={{ ...inputStyle, width: '100%', borderColor: projectErrors.name ? 'var(--color-danger)' : 'var(--border-strong)' }}
                />
                <FieldError message={projectErrors.name} />
              </div>
              <div style={{ minWidth: '170px' }}>
                <select
                  aria-label="Cliente / Empresa"
                  value={newProjectCompanyId}
                  onChange={(e) => {
                    setNewProjectCompanyId(e.target.value);
                    if (projectErrors.companyId) setProjectErrors((p) => ({ ...p, companyId: null }));
                  }}
                  style={{ ...inputStyle, width: '100%', borderColor: projectErrors.companyId ? 'var(--color-danger)' : 'var(--border-strong)' }}
                >
                  {companies.length === 0 ? (
                    <option value="">Nenhum cliente cadastrado</option>
                  ) : (
                    companies.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))
                  )}
                </select>
                <FieldError message={projectErrors.companyId} />
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              <input value={newProjectScope} onChange={(e) => setNewProjectScope(e.target.value)} placeholder="Resumo do escopo (opcional)" style={{ ...inputStyle, flex: 1 }} />
              <input type="date" value={newProjectTargetDate} onChange={(e) => setNewProjectTargetDate(e.target.value)} style={inputStyle} />
              <button type="submit" style={{ ...btnPrimary, display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontWeight: 600 }}>
                <Plus size={14} /> Novo Projeto
              </button>
            </div>
          </form>
          {projects.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>Nenhum projeto ativo.</div>
          ) : (
            projects.map((p) => (
              <div key={p.id} style={itemStyle}>
                <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{p.name}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  {p.companyName} · status: {p.status} · prazo: {p.targetEndDate || '-'}
                </div>
              </div>
            ))
          )}
        </section>

        <section style={panelStyle}>
          <h2 style={h2Style}>Tarefas ({tasks.length})</h2>
          <form noValidate onSubmit={handleCreateTask} style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              <input
                value={newTaskTitle}
                onChange={(e) => {
                  const v = e.target.value;
                  setNewTaskTitle(v);
                  if (taskErrors.title) setTaskErrors({ title: validateRequiredText(v, 'o título da tarefa', lang) });
                }}
                onBlur={() => setTaskErrors({ title: validateRequiredText(newTaskTitle, 'o título da tarefa', lang) })}
                placeholder="Nova tarefa..."
                style={{ ...inputStyle, flex: 1, borderColor: taskErrors.title ? 'var(--color-danger)' : 'var(--border-strong)' }}
              />
              <select value={newTaskProjectId} onChange={(e) => setNewTaskProjectId(e.target.value)} style={inputStyle}>
                <option value="">Sem projeto</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <input type="date" value={newTaskDueDate} onChange={(e) => setNewTaskDueDate(e.target.value)} style={inputStyle} />
              <button type="submit" style={btnPrimary}><Plus size={14} /></button>
            </div>
            <FieldError message={taskErrors.title} />
          </form>
          {tasks.map((t) => (
            <div key={t.id} style={{ ...itemStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <div>
                <div style={{ fontWeight: 600, color: t.isOverdue ? 'var(--color-danger)' : 'var(--text-primary)', fontSize: '0.84rem' }}>
                  {t.title} {t.isOverdue ? '⏰ Vencida' : ''}
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  {t.projectName || 'Geral'} · prazo: {t.dueDate || '-'}
                </div>
              </div>
              <select value={t.status} onChange={(e) => void handleTaskStatus(t.id, e.target.value)} style={inputStyle}>
                <option value="todo">A fazer</option>
                <option value="in_progress">Em andamento</option>
                <option value="blocked">Bloqueada</option>
                <option value="review">Revisão</option>
                <option value="done">Concluída</option>
              </select>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
};

const panelStyle: React.CSSProperties = { background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: '12px', padding: '1rem' };
const h2Style: React.CSSProperties = { margin: '0 0 0.75rem', fontSize: '0.95rem', color: 'var(--text-primary)' };
const itemStyle: React.CSSProperties = { padding: '0.6rem', borderRadius: '8px', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', marginBottom: '0.5rem' };
const inputStyle: React.CSSProperties = { padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--border-strong)', background: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: '0.8rem', boxSizing: 'border-box' };
const btnPrimary: React.CSSProperties = { padding: '0.4rem 0.65rem', borderRadius: '6px', border: 'none', background: 'var(--accent-primary)', color: '#fff', cursor: 'pointer' };

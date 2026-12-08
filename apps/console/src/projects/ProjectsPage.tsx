import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import { useToast } from '@/presentation/components/ToastProvider';
import type { ProjectRecord, TaskRecord } from './ProjectsRepository';

interface CompanyOption {
  id: number;
  name: string;
}

export const ProjectsPage: React.FC = () => {
  const toast = useToast();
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

  const load = useCallback(async () => {
    const [pRes, tRes, cRes] = await Promise.all([
      adminFetch('/api/internal/os?action=projects'),
      adminFetch('/api/internal/os?action=tasks'),
      adminFetch('/api/internal/os?action=crm-companies&pageSize=100'),
    ]);
    if (pRes.ok) setProjects(((await pRes.json()) as { items: ProjectRecord[] }).items || []);
    if (tRes.ok) setTasks(((await tRes.json()) as { items: TaskRecord[] }).items || []);
    if (cRes.ok) setCompanies(((await cRes.json()) as { items: CompanyOption[] }).items || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim() || !newProjectCompanyId) return;
    const res = await adminFetch('/api/internal/os?action=project-create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyId: Number(newProjectCompanyId),
        name: newProjectName,
        scopeSummary: newProjectScope,
        targetEndDate: newProjectTargetDate || null,
        status: 'active',
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      toast.success('Projeto criado', newProjectName);
      setNewProjectName('');
      setNewProjectScope('');
      setNewProjectTargetDate('');
      void load();
    } else {
      toast.error('Erro ao criar projeto', data?.error);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    const res = await adminFetch('/api/internal/os?action=task-create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: newTaskProjectId ? Number(newTaskProjectId) : null,
        title: newTaskTitle,
        dueDate: newTaskDueDate || null,
      }),
    });
    if (res.ok) {
      toast.success('Tarefa criada', newTaskTitle);
      setNewTaskTitle('');
      void load();
    } else {
      toast.error('Erro ao criar tarefa');
    }
  };

  const handleTaskStatus = async (taskId: number, status: string) => {
    await adminFetch('/api/internal/os?action=task-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId, status }),
    });
    void load();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: '#f8fafc' }}>Projetos & Tarefas</h1>
        <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: '#94a3b8' }}>
          Acompanhamento de entregas, status, prazos e bloqueios por cliente.
        </p>
      </div>

      <div className="ys-grid-2col">
        <section style={panelStyle}>
          <h2 style={h2Style}>Projetos ({projects.length})</h2>
          <form onSubmit={handleCreateProject} style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginBottom: '0.85rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              <input value={newProjectName} onChange={(e) => setNewProjectName(e.target.value)} placeholder="Nome do projeto *" required style={{ ...inputStyle, flex: 1 }} />
              <select value={newProjectCompanyId} onChange={(e) => setNewProjectCompanyId(e.target.value)} required style={inputStyle}>
                <option value="">Cliente / Empresa *</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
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
            <div style={{ color: '#64748b', fontSize: '0.84rem' }}>Nenhum projeto ativo.</div>
          ) : (
            projects.map((p) => (
              <div key={p.id} style={itemStyle}>
                <div style={{ fontWeight: 600, color: '#f8fafc' }}>{p.name}</div>
                <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                  {p.companyName} · status: {p.status} · prazo: {p.targetEndDate || '-'}
                </div>
              </div>
            ))
          )}
        </section>

        <section style={panelStyle}>
          <h2 style={h2Style}>Tarefas ({tasks.length})</h2>
          <form onSubmit={handleCreateTask} style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
            <input value={newTaskTitle} onChange={(e) => setNewTaskTitle(e.target.value)} placeholder="Nova tarefa..." required style={{ ...inputStyle, flex: 1 }} />
            <select value={newTaskProjectId} onChange={(e) => setNewTaskProjectId(e.target.value)} style={inputStyle}>
              <option value="">Sem projeto</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <input type="date" value={newTaskDueDate} onChange={(e) => setNewTaskDueDate(e.target.value)} style={inputStyle} />
            <button type="submit" style={btnPrimary}><Plus size={14} /></button>
          </form>
          {tasks.map((t) => (
            <div key={t.id} style={{ ...itemStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <div>
                <div style={{ fontWeight: 600, color: t.isOverdue ? '#fca5a5' : '#f8fafc', fontSize: '0.84rem' }}>
                  {t.title} {t.isOverdue ? '⏰ Vencida' : ''}
                </div>
                <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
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

const panelStyle: React.CSSProperties = { background: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px', padding: '1rem' };
const h2Style: React.CSSProperties = { margin: '0 0 0.75rem', fontSize: '0.95rem', color: '#f8fafc' };
const itemStyle: React.CSSProperties = { padding: '0.6rem', borderRadius: '8px', background: '#0b1120', border: '1px solid #1e293b', marginBottom: '0.5rem' };
const inputStyle: React.CSSProperties = { padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid #334155', background: '#0b1120', color: '#f8fafc', fontSize: '0.8rem' };
const btnPrimary: React.CSSProperties = { padding: '0.4rem 0.65rem', borderRadius: '6px', border: 'none', background: '#0284c7', color: '#fff', cursor: 'pointer' };

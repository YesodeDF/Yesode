import { useEffect, useState } from 'react';

type Project = { id: number; name: string; base_url: string };
type Run = { id: number; status: string; pages_crawled: number; pages_failed: number; finished_at: string };
type Finding = { issue_code: string; title: string; severity: string; affected_count: number };

async function readItems<T>(action: string, signal: AbortSignal, id?: number): Promise<T[]> {
  const response = await fetch('/api/portal?resource=search-intelligence&action=' + action + (id ? '&id=' + id : ''), { signal });
  if (!response.ok) throw new Error(response.status === 403 ? 'Produto ainda não contratado.' : 'Não foi possível carregar o workspace.');
  return (await response.json()).items;
}

export function SearchWorkspace() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState(0);
  const [runs, setRuns] = useState<Run[]>([]);
  const [runId, setRunId] = useState(0);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    readItems<Project>('projects', controller.signal).then(setProjects).catch(e => { if (!controller.signal.aborted) setError(e.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!projectId) return;
    const controller = new AbortController();
    readItems<Run>('runs', controller.signal, projectId).then(setRuns).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [projectId]);
  useEffect(() => {
    if (!runId) return;
    const controller = new AbortController();
    readItems<Finding>('findings', controller.signal, runId).then(setFindings).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [runId]);
  return <section className="space-y-5">
    <h1 className="text-2xl font-semibold">Search Intelligence</h1>
    <p className="text-sm text-brand-muted">Auditorias técnicas e histórico dos projetos contratados. Os resultados são observações do crawler, não posições no Google.</p>
    {loading && <p role="status">Carregando projetos…</p>}
    {error && <p role="alert" className="text-rose-600">{error}</p>}
    {!loading && !error && projects.length === 0 && <p>Nenhum projeto verificado disponível.</p>}
    {projects.length > 0 && <label className="block space-y-2">Projeto<select className="block w-full rounded-lg border border-brand-border bg-brand-surface p-3" value={projectId} onChange={e => { setProjectId(Number(e.target.value)); setRunId(0); setRuns([]); setFindings([]); setError(''); }}><option value={0}>Selecione um projeto</option>{projects.map(p => <option key={p.id} value={p.id}>{p.name} — {p.base_url}</option>)}</select></label>}
    {projectId > 0 && <label className="block space-y-2">Auditoria concluída<select className="block w-full rounded-lg border border-brand-border bg-brand-surface p-3" value={runId} onChange={e => { setRunId(Number(e.target.value)); setFindings([]); setError(''); }}><option value={0}>Selecione uma auditoria</option>{runs.map(r => <option key={r.id} value={r.id}>#{r.id} · {r.finished_at} · {r.pages_crawled} páginas · {r.pages_failed} falhas</option>)}</select></label>}
    {runId > 0 && <div className="space-y-3"><h2 className="text-lg font-semibold">Achados técnicos</h2>{findings.map(f => <article key={f.issue_code + f.severity} className="rounded-lg border border-brand-border bg-brand-surface p-4"><h3 className="font-medium">{f.title}</h3><p className="text-sm text-brand-muted">{f.severity} · {f.affected_count} ocorrências</p></article>)}</div>}
  </section>;
}

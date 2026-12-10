import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Download, FileCheck, FolderKanban, MessageSquarePlus, RefreshCw } from 'lucide-react';

interface ProjectItem {
  id: number;
  name: string;
  summary: string;
  externalStatus: string;
  nextSteps: string;
  startDate: string | null;
  targetEndDate: string | null;
}

export const PortalProjectsListPage: React.FC = () => {
  const [items, setItems] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/portal?resource=projects')
      .then((r) => r.json())
      .then((d) => setItems(d.items || []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="text-sm text-brand-muted">Carregando projetos...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-brand-ink">Projetos</h1>
        <p className="text-sm text-brand-muted">Projetos da sua organizacao compartilhados no Portal.</p>
      </div>
      {items.length === 0 ? (
        <div className="bg-brand-surface shadow-xs border border-brand-border rounded-xl p-6 text-sm text-brand-muted">
          Nenhum projeto habilitado para visualizacao externa.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((p) => (
            <Link
              key={p.id}
              to={`/projects/${p.id}`}
              className="bg-brand-surface shadow-xs border border-brand-border rounded-xl p-5 hover:border-brand-accent transition-colors space-y-2"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-brand-ink">
                  <FolderKanban className="w-4 h-4 text-brand-accent-text" />
                  {p.name}
                </div>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-brand-sand text-brand-accent-text">
                  {p.externalStatus}
                </span>
              </div>
              {p.summary && <p className="text-sm text-brand-muted">{p.summary}</p>}
              {p.nextSteps && (
                <div className="text-xs text-brand-ink-secondary pt-2 border-t border-brand-border">
                  <span className="text-brand-muted">Proximos passos:</span> {p.nextSteps}
                </div>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

export const PortalProjectDetailPage: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const [detail, setDetail] = useState<{
    project: ProjectItem;
    milestones: Array<{ id: number; title: string; dueDate: string | null; status: string }>;
    updates: Array<{ id: number; title: string; body: string; nextSteps: string; publishedAt: string | null }>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/portal?resource=project&projectId=${encodeURIComponent(projectId || '')}`)
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!ok) throw new Error(d.error || 'Projeto nao encontrado.');
        setDetail(d);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar projeto.'));
  }, [projectId]);

  if (error) return <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">{error}</div>;
  if (!detail) return <div className="text-sm text-brand-muted">Carregando detalhes do projeto...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-brand-ink">{detail.project.name}</h1>
          <p className="text-sm text-brand-muted mt-1">{detail.project.summary}</p>
        </div>
        <Link
          to={`/projects/${detail.project.id}/deliverables`}
          className="inline-flex items-center gap-2 bg-brand-accent hover:bg-brand-accent-hover text-brand-on-accent font-semibold text-sm px-4 py-2 rounded-lg"
        >
          <FileCheck className="w-4 h-4" />
          Ver Entregaveis
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-brand-surface shadow-xs border border-brand-border rounded-xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-brand-ink">Marcos Acordados</h2>
          {detail.milestones.length === 0 ? (
            <p className="text-sm text-brand-muted">Nenhum marco cadastrado.</p>
          ) : (
            <div className="space-y-2.5">
              {detail.milestones.map((m) => (
                <div key={m.id} className="flex items-center justify-between p-3 rounded-lg bg-brand-canvas border border-brand-border">
                  <div>
                    <div className="text-sm font-medium text-brand-ink">{m.title}</div>
                    {m.dueDate && <div className="text-xs text-brand-muted">Prazo: {m.dueDate}</div>}
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded bg-brand-sand text-brand-ink-secondary">{m.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-brand-surface shadow-xs border border-brand-border rounded-xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-brand-ink">Timeline de Atualizacoes</h2>
          {detail.updates.length === 0 ? (
            <p className="text-sm text-brand-muted">Nenhuma atualizacao publicada.</p>
          ) : (
            <div className="space-y-3">
              {detail.updates.map((u) => (
                <div key={u.id} className="p-3.5 rounded-lg bg-brand-canvas border border-brand-border space-y-1.5">
                  <div className="text-sm font-semibold text-brand-ink">{u.title}</div>
                  <p className="text-xs text-brand-ink-secondary whitespace-pre-line">{u.body}</p>
                  {u.nextSteps && <div className="text-xs text-brand-accent-text/90">Proximo passo: {u.nextSteps}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface DeliverableDto {
  deliverableId: number;
  projectId: number;
  title: string;
  description: string;
  activeVersion: {
    versionId: number;
    versionNumber: number;
    originalFilename: string;
    mimeType: string;
    sizeBytes: number;
    publishedAt: string | null;
  };
  reviews: Array<{
    id: number;
    userEmail: string;
    decision: string;
    commentText: string;
    createdAt: string;
  }>;
}

export const PortalDeliverablesPage: React.FC<{ canWrite: boolean }> = ({ canWrite }) => {
  const { projectId } = useParams<{ projectId: string }>();
  const [items, setItems] = useState<DeliverableDto[]>([]);
  const [commentByVersion, setCommentByVersion] = useState<Record<number, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch(`/api/portal?resource=deliverables&projectId=${encodeURIComponent(projectId || '')}`)
      .then((r) => r.json())
      .then((d) => setItems(d.items || []));
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDownload = async (versionId: number) => {
    const res = await fetch('/api/portal?resource=deliverable-download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ versionId }),
    });
    const data = await res.json();
    if (res.ok && data.url) {
      window.open(data.url, '_blank', 'noopener,noreferrer');
    } else {
      setFeedback(data.error || 'Erro ao gerar link de download.');
    }
  };

  const handleReview = async (
    versionId: number,
    decision: 'approved' | 'revision_requested' | 'comment',
    requestScopeChange = false
  ) => {
    const res = await fetch('/api/portal?resource=deliverable-review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        versionId,
        decision,
        commentText: commentByVersion[versionId] || '',
        requestScopeChange,
        idempotencyKey: `${versionId}-${decision}-${Date.now()}`,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback(data.error || 'Nao foi possivel registrar avaliacao.');
      return;
    }
    setCommentByVersion((prev) => ({ ...prev, [versionId]: '' }));
    setFeedback('Registro salvo com sucesso.');
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-brand-ink">Entregaveis e Documentos</h1>
        <p className="text-sm text-brand-muted">Versoes liberadas com controle de download temporario e aprovacao.</p>
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-brand-sand border border-brand-border-strong text-xs text-brand-accent-text">{feedback}</div>
      )}

      {items.length === 0 ? (
        <div className="bg-brand-surface shadow-xs border border-brand-border rounded-xl p-6 text-sm text-brand-muted">
          Nenhum entregavel publicado para este projeto.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <div key={item.deliverableId} className="bg-brand-surface shadow-xs border border-brand-border rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-brand-ink">
                    {item.title}{' '}
                    <span className="text-xs font-normal text-brand-accent-text ml-1">
                      v{item.activeVersion.versionNumber}
                    </span>
                  </h2>
                  <p className="text-xs text-brand-muted mt-0.5">
                    {item.activeVersion.originalFilename} ({Math.ceil(item.activeVersion.sizeBytes / 1024)} KB)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownload(item.activeVersion.versionId)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-brand-sand hover:bg-brand-sand text-xs font-medium text-brand-ink"
                >
                  <Download className="w-3.5 h-3.5" />
                  Baixar Versao
                </button>
              </div>

              {canWrite && (
                <div className="pt-3 border-t border-brand-border space-y-2.5">
                  <input
                    type="text"
                    value={commentByVersion[item.activeVersion.versionId] || ''}
                    onChange={(e) =>
                      setCommentByVersion((prev) => ({
                        ...prev,
                        [item.activeVersion.versionId]: e.target.value,
                      }))
                    }
                    placeholder="Comentario ou observacao sobre esta versao..."
                    className="w-full bg-brand-canvas border border-brand-border-strong rounded-lg px-3 py-2 text-xs text-brand-ink"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleReview(item.activeVersion.versionId, 'approved')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-800 text-xs"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Aprovar Versao
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview(item.activeVersion.versionId, 'revision_requested', false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-brand-accent-text text-xs"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Solicitar Revisao
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview(item.activeVersion.versionId, 'revision_requested', true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/20 border border-sky-500/40 text-sky-800 text-xs"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      Pedir Mudanca de Escopo
                    </button>
                  </div>
                </div>
              )}

              {item.reviews.length > 0 && (
                <div className="pt-3 border-t border-brand-border space-y-1.5">
                  <div className="text-[11px] uppercase tracking-wider text-brand-muted">Historico de Avaliacoes</div>
                  {item.reviews.map((rv) => (
                    <div key={rv.id} className="text-xs text-brand-ink-secondary">
                      <span className="font-medium text-brand-ink">{rv.decision}</span> por {rv.userEmail}
                      {rv.commentText ? ` — "${rv.commentText}"` : ''}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

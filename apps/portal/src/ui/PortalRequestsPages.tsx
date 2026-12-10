import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus, Send } from 'lucide-react';

interface RequestSummary {
  id: number;
  projectId: number | null;
  category: string;
  title: string;
  externalStatus: string;
  createdByEmail: string;
  updatedAt: string;
}

export const PortalRequestsListPage: React.FC<{ canWrite: boolean }> = ({ canWrite }) => {
  const [items, setItems] = useState<RequestSummary[]>([]);

  useEffect(() => {
    fetch('/api/portal?resource=requests')
      .then((r) => r.json())
      .then((d) => setItems(d.items || []));
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-brand-ink">Chamados</h1>
          <p className="text-sm text-brand-muted">Chamados e solicitações formais enviadas para a equipe Yesode.</p>
        </div>
        {canWrite && (
          <Link
            to="/requests/new"
            className="inline-flex items-center gap-2 bg-brand-accent hover:bg-brand-accent-hover text-brand-on-accent font-semibold text-sm px-4 py-2 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Abrir Chamado
          </Link>
        )}
      </div>

      {items.length === 0 ? (
        <div className="bg-brand-surface shadow-xs border border-brand-border rounded-xl p-6 text-sm text-brand-muted">
          Nenhum chamado aberto até o momento.
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((r) => (
            <Link
              key={r.id}
              to={`/requests/${r.id}`}
              className="flex items-center justify-between p-4 rounded-xl bg-brand-surface shadow-xs border border-brand-border hover:border-brand-accent"
            >
              <div>
                <div className="font-medium text-brand-ink text-sm">
                  #{r.id} — {r.title}
                </div>
                <div className="text-xs text-brand-muted mt-0.5">
                  Categoria: {r.category} • Por {r.createdByEmail}
                </div>
              </div>
              <span className="text-xs px-2.5 py-1 rounded-full bg-brand-sand text-brand-accent-text">
                {r.externalStatus}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

export const PortalNewRequestPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(searchParams.get('category') || 'support');
  const [projectId, setProjectId] = useState('');
  const [projects, setProjects] = useState<Array<{ id: number; name: string }>>([]);
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/portal?resource=projects')
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => setProjects(d.items || []))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (title.trim().length < 3) {
      setError('Informe o título do chamado (mín. 3 caracteres).');
      return;
    }
    if (description.trim().length < 5) {
      setError('Informe os detalhes do chamado (mín. 5 caracteres).');
      return;
    }
    const res = await fetch('/api/portal?resource=requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: title.trim(),
        category,
        projectId: projectId ? Number(projectId) : null,
        description: description.trim(),
        idempotencyKey: `req-${Date.now()}`,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Erro ao abrir chamado.');
      return;
    }
    navigate(`/requests/${data.id}`);
  };

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold text-brand-ink">Abrir Chamado</h1>
      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">{error}</div>}
      <form noValidate onSubmit={handleSubmit} className="bg-brand-surface shadow-xs border border-brand-border rounded-xl p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-brand-ink-secondary mb-1">Categoria</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full bg-brand-canvas border border-brand-border-strong rounded-lg px-3 py-2 text-sm text-brand-ink"
            >
              <option value="support">Suporte</option>
              <option value="deliverable_question">Dúvida sobre Entregável</option>
              <option value="scope_change">Pedido de Mudança de Escopo</option>
              <option value="access">Acesso / Credenciais</option>
              <option value="billing">Financeiro / Cobrança</option>
              <option value="other">Outro</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-brand-ink-secondary mb-1">Projeto Relacionado (opcional)</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full bg-brand-canvas border border-brand-border-strong rounded-lg px-3 py-2 text-sm text-brand-ink"
            >
              <option value="">Geral / Sem projeto específico</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className="block text-xs text-brand-ink-secondary mb-1">Título</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full bg-brand-canvas border border-brand-border-strong rounded-lg px-3 py-2 text-sm text-brand-ink"
          />
        </div>
        <div>
          <label className="block text-xs text-brand-ink-secondary mb-1">Descricao</label>
          <textarea
            rows={4}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full bg-brand-canvas border border-brand-border-strong rounded-lg px-3 py-2 text-sm text-brand-ink"
          />
        </div>
        <button type="submit" className="bg-brand-accent hover:bg-brand-accent-hover text-brand-on-accent font-semibold text-sm px-4 py-2 rounded-lg">
          Enviar Solicitacao
        </button>
      </form>
    </div>
  );
};

export const PortalRequestDetailPage: React.FC<{ canWrite: boolean }> = ({ canWrite }) => {
  const { requestId } = useParams<{ requestId: string }>();
  const [detail, setDetail] = useState<{
    request: RequestSummary & { description: string };
    messages: Array<{ id: number; authorType: string; authorEmail: string; body: string; createdAt: string }>;
  } | null>(null);
  const [reply, setReply] = useState('');

  const load = useCallback(() => {
    fetch(`/api/portal?resource=request&requestId=${encodeURIComponent(requestId || '')}`)
      .then((r) => r.json())
      .then((d) => setDetail(d));
  }, [requestId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reply.trim()) return;
    await fetch('/api/portal?resource=request-message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestId: Number(requestId),
        body: reply,
        idempotencyKey: `msg-${requestId}-${Date.now()}`,
      }),
    });
    setReply('');
    load();
  };

  if (!detail?.request) return <div className="text-sm text-brand-muted">Carregando solicitacao...</div>;

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="bg-brand-surface shadow-xs border border-brand-border rounded-xl p-6 space-y-2">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold text-brand-ink">
            #{detail.request.id} — {detail.request.title}
          </h1>
          <span className="text-xs px-2.5 py-1 rounded-full bg-brand-sand text-brand-accent-text">
            {detail.request.externalStatus}
          </span>
        </div>
        <p className="text-sm text-brand-ink-secondary whitespace-pre-line">{detail.request.description}</p>
      </div>

      <div className="space-y-3">
        {detail.messages.map((m) => (
          <div
            key={m.id}
            className={`p-4 rounded-xl border ${
              m.authorType === 'team'
                ? 'bg-amber-400/5 border-amber-400/20'
                : 'bg-brand-surface shadow-xs border-brand-border'
            }`}
          >
            <div className="text-xs text-brand-muted mb-1">
              {m.authorType === 'team' ? 'Equipe Yesode' : m.authorEmail}
            </div>
            <div className="text-sm text-brand-ink whitespace-pre-line">{m.body}</div>
          </div>
        ))}
      </div>

      {canWrite && (
        <form onSubmit={handleReply} className="flex gap-2">
          <input
            type="text"
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder="Escreva uma resposta..."
            className="flex-1 bg-brand-surface shadow-xs border border-brand-border-strong rounded-lg px-3 py-2 text-sm text-brand-ink"
          />
          <button type="submit" className="inline-flex items-center gap-1.5 bg-brand-accent text-brand-on-accent font-semibold text-sm px-4 py-2 rounded-lg">
            <Send className="w-4 h-4" />
            Enviar
          </button>
        </form>
      )}
    </div>
  );
};

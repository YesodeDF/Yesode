import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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
          <h1 className="text-2xl font-semibold text-white">Solicitacoes</h1>
          <p className="text-sm text-slate-400">Pedidos formais enviados para a equipe Yesode.</p>
        </div>
        {canWrite && (
          <Link
            to="/requests/new"
            className="inline-flex items-center gap-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm px-4 py-2 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Nova Solicitacao
          </Link>
        )}
      </div>

      {items.length === 0 ? (
        <div className="bg-[#0B1120] border border-slate-800 rounded-xl p-6 text-sm text-slate-400">
          Nenhuma solicitacao aberta ate o momento.
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((r) => (
            <Link
              key={r.id}
              to={`/requests/${r.id}`}
              className="flex items-center justify-between p-4 rounded-xl bg-[#0B1120] border border-slate-800 hover:border-amber-400/40"
            >
              <div>
                <div className="font-medium text-white text-sm">
                  #{r.id} — {r.title}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Categoria: {r.category} • Por {r.createdByEmail}
                </div>
              </div>
              <span className="text-xs px-2.5 py-1 rounded-full bg-slate-800 text-amber-300">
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
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('support');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Informe o título da solicitação.');
      return;
    }
    if (!description.trim()) {
      setError('Informe os detalhes da solicitação.');
      return;
    }
    const res = await fetch('/api/portal?resource=requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        category,
        description,
        idempotencyKey: `req-${Date.now()}`,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Erro ao criar solicitacao.');
      return;
    }
    navigate(`/requests/${data.id}`);
  };

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold text-white">Nova Solicitacao</h1>
      {error && <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-200 text-sm">{error}</div>}
      <form noValidate onSubmit={handleSubmit} className="bg-[#0B1120] border border-slate-800 rounded-xl p-6 space-y-4">
        <div>
          <label className="block text-xs text-slate-300 mb-1">Categoria</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full bg-[#070B14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
          >
            <option value="support">Suporte</option>
            <option value="deliverable_question">Duvida sobre Entregavel</option>
            <option value="scope_change">Pedido de Mudanca de Escopo</option>
            <option value="access">Acesso / Credenciais</option>
            <option value="billing">Financeiro / Cobranca</option>
            <option value="other">Outro</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-slate-300 mb-1">Titulo</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full bg-[#070B14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-300 mb-1">Descricao</label>
          <textarea
            rows={4}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full bg-[#070B14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
          />
        </div>
        <button type="submit" className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm px-4 py-2 rounded-lg">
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

  if (!detail?.request) return <div className="text-sm text-slate-400">Carregando solicitacao...</div>;

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="bg-[#0B1120] border border-slate-800 rounded-xl p-6 space-y-2">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold text-white">
            #{detail.request.id} — {detail.request.title}
          </h1>
          <span className="text-xs px-2.5 py-1 rounded-full bg-slate-800 text-amber-300">
            {detail.request.externalStatus}
          </span>
        </div>
        <p className="text-sm text-slate-300 whitespace-pre-line">{detail.request.description}</p>
      </div>

      <div className="space-y-3">
        {detail.messages.map((m) => (
          <div
            key={m.id}
            className={`p-4 rounded-xl border ${
              m.authorType === 'team'
                ? 'bg-amber-400/5 border-amber-400/20'
                : 'bg-[#0B1120] border-slate-800'
            }`}
          >
            <div className="text-xs text-slate-400 mb-1">
              {m.authorType === 'team' ? 'Equipe Yesode' : m.authorEmail}
            </div>
            <div className="text-sm text-slate-100 whitespace-pre-line">{m.body}</div>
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
            className="flex-1 bg-[#0B1120] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
          />
          <button type="submit" className="inline-flex items-center gap-1.5 bg-amber-400 text-slate-950 font-semibold text-sm px-4 py-2 rounded-lg">
            <Send className="w-4 h-4" />
            Enviar
          </button>
        </form>
      )}
    </div>
  );
};

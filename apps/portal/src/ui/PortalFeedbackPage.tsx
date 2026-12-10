import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, MessageSquareHeart, Star } from 'lucide-react';

interface FeedbackItem {
  id: number;
  projectId: number | null;
  projectName: string | null;
  authorEmail: string;
  category: 'delivery' | 'support' | 'platform' | 'general';
  rating: number;
  comment: string;
  createdAt: string;
}

interface ProjectOption {
  id: number;
  name: string;
}

const CATEGORY_LABELS: Record<FeedbackItem['category'], string> = {
  delivery: 'Qualidade das Entregas',
  support: 'Atendimento & Suporte',
  platform: 'Experiência no Portal',
  general: 'Parceria Geral',
};

export const PortalFeedbackPage: React.FC<{ canWrite: boolean }> = ({ canWrite }) => {
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [category, setCategory] = useState<FeedbackItem['category']>('delivery');
  const [projectId, setProjectId] = useState<string>('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [fbRes, prRes] = await Promise.all([
        fetch('/api/portal?resource=feedback'),
        fetch('/api/portal?resource=projects'),
      ]);
      if (fbRes.ok) {
        const d = (await fbRes.json()) as { items?: FeedbackItem[] };
        setItems(d.items || []);
      }
      if (prRes.ok) {
        const d = (await prRes.json()) as { items?: ProjectOption[] };
        setProjects(d.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (rating < 1 || rating > 5) {
      setError('Selecione uma nota entre 1 e 5 estrelas.');
      return;
    }
    if (comment.trim().length < 3) {
      setError('Escreva um comentário com pelo menos 3 caracteres.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/portal?resource=feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating,
          category,
          projectId: projectId ? Number(projectId) : null,
          comment: comment.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível enviar sua avaliação.');
      }
      setComment('');
      setRating(5);
      setProjectId('');
      setSuccess('Avaliação registrada com sucesso! Obrigado pelo seu feedback.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar avaliação.');
    } finally {
      setSubmitting(false);
    }
  };

  const avgRating =
    items.length > 0
      ? (items.reduce((acc, item) => acc + item.rating, 0) / items.length).toFixed(1)
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[#000022]">Avaliações & Feedback</h1>
          <p className="text-sm text-[#4A4E69]">
            Compartilhe sua percepção sobre entregas, atendimento e evolução da parceria.
          </p>
        </div>
        {avgRating && (
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white shadow-xs border border-[#E2D6D0] text-sm">
            <Star className="w-4 h-4 text-[#E28413] fill-[#E28413]" />
            <span className="font-semibold text-[#000022]">{avgRating}</span>
            <span className="text-xs text-[#4A4E69]">({items.length} avaliações)</span>
          </div>
        )}
      </div>

      {canWrite && (
        <form
          noValidate
          onSubmit={handleSubmit}
          className="bg-white shadow-xs border border-[#E2D6D0] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-[#000022]">
            <MessageSquareHeart className="w-4 h-4 text-[#E28413]" />
            Enviar Nova Avaliação
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {error}
            </div>
          )}
          {success && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#2B2D42] mb-2">
              Nota Geral (1 a 5 estrelas)
            </label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => {
                const active = (hoverRating ?? rating) >= star;
                return (
                  <button
                    key={star}
                    type="button"
                    aria-label={`${star} estrela${star > 1 ? 's' : ''}`}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(null)}
                    onClick={() => setRating(star)}
                    className="p-1.5 rounded-lg hover:bg-[#F0E7E3]/70 transition-colors"
                  >
                    <Star
                      className={`w-6 h-6 transition-colors ${
                        active ? 'text-[#E28413] fill-[#E28413]' : 'text-[#9A9BB0]'
                      }`}
                    />
                  </button>
                );
              })}
              <span className="ml-2 text-xs text-[#4A4E69]">
                {rating} de 5
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#2B2D42] mb-1">
                Categoria do Feedback
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FeedbackItem['category'])}
                className="w-full bg-[#FBF5F3] border border-[#CFC0B8] rounded-lg px-3 py-2 text-sm text-[#000022] focus:outline-none focus:border-[#E28413]"
              >
                <option value="delivery">Qualidade das Entregas</option>
                <option value="support">Atendimento & Suporte</option>
                <option value="platform">Experiência no Portal</option>
                <option value="general">Parceria Geral</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#2B2D42] mb-1">
                Projeto Relacionado (opcional)
              </label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full bg-[#FBF5F3] border border-[#CFC0B8] rounded-lg px-3 py-2 text-sm text-[#000022] focus:outline-none focus:border-[#E28413]"
              >
                <option value="">Geral / Todos os projetos</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#2B2D42] mb-1">
              Seu Comentário
            </label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => {
                setComment(e.target.value);
                if (error && e.target.value.trim().length >= 3) setError(null);
              }}
              placeholder="O que está funcionando bem? O que podemos melhorar na entrega ou comunicação?"
              className="w-full bg-[#FBF5F3] border border-[#CFC0B8] rounded-lg px-3 py-2 text-sm text-[#000022] focus:outline-none focus:border-[#E28413]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="bg-[#E28413] hover:bg-[#C9730F] disabled:opacity-60 text-white font-semibold text-sm px-5 py-2 rounded-lg transition-colors"
          >
            {submitting ? 'Enviando...' : 'Enviar Avaliação'}
          </button>
        </form>
      )}

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[#000022]">Histórico de Avaliações</h2>
        {loading ? (
          <div className="text-sm text-[#4A4E69]">Carregando avaliações...</div>
        ) : items.length === 0 ? (
          <div className="bg-white shadow-xs border border-[#E2D6D0] rounded-xl p-6 text-sm text-[#4A4E69]">
            Nenhuma avaliação enviada até o momento.
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <div
                key={item.id}
                className="bg-white shadow-xs border border-[#E2D6D0] rounded-xl p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3.5 h-3.5 ${
                            s <= item.rating ? 'text-[#E28413] fill-[#E28413]' : 'text-[#CFC0B8]'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-[#F0E7E3] text-[#B45309]">
                      {CATEGORY_LABELS[item.category] || item.category}
                    </span>
                    {item.projectName && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-700 border border-sky-500/20">
                        {item.projectName}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-[#4A4E69]">
                    {new Date(item.createdAt).toLocaleString('pt-BR')}
                  </span>
                </div>
                <p className="text-sm text-[#000022] whitespace-pre-wrap">{item.comment}</p>
                <div className="text-[11px] text-[#4A4E69]">Enviado por {item.authorEmail}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

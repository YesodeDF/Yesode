import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Megaphone, Newspaper, Sparkles } from 'lucide-react';

interface NewsItem {
  id: string;
  source: 'announcement' | 'project_update';
  category: string;
  title: string;
  body: string;
  projectId: number | null;
  projectName: string | null;
  isGlobal: boolean;
  publishedBy: string;
  publishedAt: string;
}

const CATEGORY_BADGES: Record<string, { label: string; classes: string }> = {
  news: { label: 'Novidade', classes: 'bg-brand-accent/15 text-brand-accent-text border-brand-accent/40' },
  release: { label: 'Lançamento', classes: 'bg-emerald-500/15 text-emerald-800 border-emerald-500/30' },
  maintenance: { label: 'Manutenção', classes: 'bg-rose-50 text-rose-800 border-rose-200' },
  milestone: { label: 'Marco', classes: 'bg-violet-500/15 text-violet-800 border-violet-500/30' },
  project_update: { label: 'Atualização de Projeto', classes: 'bg-sky-500/15 text-sky-800 border-sky-500/30' },
};

export const PortalNewsPage: React.FC = () => {
  const [items, setItems] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'announcement' | 'project_update'>('all');

  useEffect(() => {
    fetch('/api/portal?resource=news')
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => setItems(d.items || []))
      .finally(() => setLoading(false));
  }, []);

  const filtered =
    filter === 'all' ? items : items.filter((item) => item.source === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-brand-ink">Notícias & Novidades</h1>
          <p className="text-sm text-brand-muted">
            Comunicados da Yesode e atualizações publicadas nos seus projetos.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-brand-surface shadow-xs border border-brand-border gap-1 self-start">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filter === 'all' ? 'bg-brand-accent text-brand-on-accent' : 'text-brand-muted hover:text-brand-ink'
            }`}
          >
            Todas
          </button>
          <button
            type="button"
            onClick={() => setFilter('announcement')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filter === 'announcement' ? 'bg-brand-accent text-brand-on-accent' : 'text-brand-muted hover:text-brand-ink'
            }`}
          >
            Comunicados
          </button>
          <button
            type="button"
            onClick={() => setFilter('project_update')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filter === 'project_update' ? 'bg-brand-accent text-brand-on-accent' : 'text-brand-muted hover:text-brand-ink'
            }`}
          >
            Projetos
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-brand-muted">Carregando notícias e atualizações...</div>
      ) : filtered.length === 0 ? (
        <div className="bg-brand-surface shadow-xs border border-brand-border rounded-xl p-6 text-sm text-brand-muted flex items-center gap-3">
          <Newspaper className="w-5 h-5 text-brand-muted shrink-0" />
          <span>Nenhuma notícia ou comunicado publicado até o momento.</span>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const badge = CATEGORY_BADGES[item.category] || CATEGORY_BADGES.news;
            return (
              <article
                key={item.id}
                className="bg-brand-surface shadow-xs border border-brand-border rounded-xl p-5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${badge.classes}`}
                    >
                      {item.source === 'announcement' ? (
                        <Megaphone className="w-3 h-3" />
                      ) : (
                        <Sparkles className="w-3 h-3" />
                      )}
                      {badge.label}
                    </span>
                    {item.projectName && item.projectId && (
                      <Link
                        to={`/projects/${item.projectId}`}
                        className="text-xs text-brand-accent-text hover:underline"
                      >
                        {item.projectName}
                      </Link>
                    )}
                    {item.isGlobal && (
                      <span className="text-[11px] text-brand-muted">• Comunicado Geral</span>
                    )}
                  </div>
                  <span className="text-xs text-brand-muted">
                    {item.publishedAt ? new Date(item.publishedAt).toLocaleString('pt-BR') : ''}
                  </span>
                </div>

                <h2 className="text-base font-semibold text-brand-ink">{item.title}</h2>
                <p className="text-sm text-brand-ink-secondary whitespace-pre-wrap leading-relaxed">
                  {item.body}
                </p>
                <div className="text-[11px] text-brand-muted pt-1">
                  Publicado por {item.publishedBy}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

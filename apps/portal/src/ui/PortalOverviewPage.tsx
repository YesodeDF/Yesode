import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bell, FolderKanban, MessageSquare } from 'lucide-react';

interface OverviewPayload {
  organization: { id: number; name: string };
  projects: Array<{
    id: number;
    name: string;
    summary: string;
    externalStatus: string;
    nextSteps: string;
    targetEndDate: string | null;
  }>;
  recentUpdates: Array<{
    id: number;
    projectId: number;
    title: string;
    body: string;
    publishedAt: string | null;
  }>;
  openRequestsCount: number;
}

export const PortalOverviewPage: React.FC = () => {
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/portal?resource=overview')
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!ok) throw new Error(d.error || 'Erro ao carregar visao geral.');
        setData(d);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro desconhecido.'));
  }, []);

  if (error) {
    return <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-sm">{error}</div>;
  }
  if (!data) {
    return <div className="text-slate-400 text-sm">Carregando visao geral da organizacao...</div>;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-white">{data.organization.name}</h1>
          <p className="text-sm text-slate-400">Acompanhe projetos, marcos publicados, entregas e solicitacoes.</p>
        </div>
        <Link
          to="/requests/new"
          className="inline-flex items-center gap-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm px-4 py-2 rounded-lg"
        >
          Nova Solicitacao
          <ArrowRight className="w-4 h-4" />
        </Link>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#0B1120] border border-slate-800 rounded-xl p-5">
          <div className="flex items-center gap-2 text-xs text-slate-400 uppercase tracking-wider">
            <FolderKanban className="w-4 h-4 text-amber-300" />
            Projetos Compartilhados
          </div>
          <div className="text-3xl font-semibold text-white mt-2">{data.projects.length}</div>
        </div>
        <div className="bg-[#0B1120] border border-slate-800 rounded-xl p-5">
          <div className="flex items-center gap-2 text-xs text-slate-400 uppercase tracking-wider">
            <Bell className="w-4 h-4 text-emerald-300" />
            Atualizacoes Recentes
          </div>
          <div className="text-3xl font-semibold text-white mt-2">{data.recentUpdates.length}</div>
        </div>
        <div className="bg-[#0B1120] border border-slate-800 rounded-xl p-5">
          <div className="flex items-center gap-2 text-xs text-slate-400 uppercase tracking-wider">
            <MessageSquare className="w-4 h-4 text-sky-300" />
            Solicitacoes em Aberto
          </div>
          <div className="text-3xl font-semibold text-white mt-2">{data.openRequestsCount}</div>
        </div>
      </div>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#0B1120] border border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-white">Projetos Ativos</h2>
          {data.projects.length === 0 ? (
            <p className="text-sm text-slate-400">Nenhum projeto publicado no Portal ate o momento.</p>
          ) : (
            <div className="space-y-3">
              {data.projects.map((p) => (
                <Link
                  key={p.id}
                  to={`/projects/${p.id}`}
                  className="block p-4 rounded-lg bg-[#070B14] border border-slate-800/80 hover:border-amber-400/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-white">{p.name}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-amber-300">
                      {p.externalStatus}
                    </span>
                  </div>
                  {p.summary && <p className="text-xs text-slate-400 mt-1.5 line-clamp-2">{p.summary}</p>}
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#0B1120] border border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-white">Ultimas Atualizacoes Publicadas</h2>
          {data.recentUpdates.length === 0 ? (
            <p className="text-sm text-slate-400">Nenhuma atualizacao publicada recentemente.</p>
          ) : (
            <div className="space-y-3">
              {data.recentUpdates.map((u) => (
                <Link
                  key={u.id}
                  to={`/projects/${u.projectId}`}
                  className="block p-4 rounded-lg bg-[#070B14] border border-slate-800/80 hover:border-slate-700"
                >
                  <div className="font-medium text-sm text-white">{u.title}</div>
                  <p className="text-xs text-slate-400 mt-1 line-clamp-2">{u.body}</p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

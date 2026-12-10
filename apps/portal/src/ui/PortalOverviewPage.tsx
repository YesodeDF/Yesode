import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  FolderKanban,
  MessageSquare,
  Newspaper,
  PackageCheck,
  Star,
  Wallet,
} from 'lucide-react';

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
  latestNews?: Array<{
    id: string;
    title: string;
    body: string;
    projectName: string | null;
    publishedAt: string;
  }>;
  pendingDeliverables?: Array<{
    deliverableId: number;
    projectId: number;
    projectName: string;
    title: string;
    versionNumber: number;
    latestDecision: string | null;
  }>;
  totalDeliverablesCount?: number;
  openFinanceTotals?: {
    totalExpectedBrl: string;
    totalPaidBrl: string;
    totalOpenBrl: string;
  };
  upcomingPaymentsCount?: number;
}

export const PortalOverviewPage: React.FC = () => {
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/portal?resource=overview')
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!ok) throw new Error(d.error || 'Erro ao carregar visão geral.');
        setData(d);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro desconhecido.'));
  }, []);

  if (error) {
    return (
      <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
        {error}
      </div>
    );
  }
  if (!data) {
    return <div className="text-[#4A4E69] text-sm">Carregando visão geral da organização...</div>;
  }

  const pendingDeliverables = data.pendingDeliverables || [];
  const latestNews = data.latestNews || [];

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[#000022]">{data.organization.name}</h1>
          <p className="text-sm text-[#4A4E69]">
            Acompanhe projetos, entregas, pagamentos, notícias e chamados em um só lugar.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/feedback"
            className="inline-flex items-center gap-2 bg-white shadow-xs hover:bg-[#F0E7E3] border border-[#CFC0B8] text-[#000022] font-medium text-sm px-3.5 py-2 rounded-lg transition-colors"
          >
            <Star className="w-4 h-4 text-[#E28413]" />
            Enviar Avaliação
          </Link>
          <Link
            to="/requests/new"
            className="inline-flex items-center gap-2 bg-[#E28413] hover:bg-[#C9730F] text-white font-semibold text-sm px-4 py-2 rounded-lg transition-colors"
          >
            + Abrir Chamado
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to="/projects"
          className="bg-white shadow-xs border border-[#E2D6D0] hover:border-[#E28413] rounded-xl p-5 transition-colors"
        >
          <div className="flex items-center gap-2 text-xs text-[#4A4E69] uppercase tracking-wider">
            <FolderKanban className="w-4 h-4 text-[#E28413]" />
            Projetos Ativos
          </div>
          <div className="text-3xl font-semibold text-[#000022] mt-2">{data.projects.length}</div>
        </Link>
        <Link
          to="/projects"
          className="bg-white shadow-xs border border-[#E2D6D0] hover:border-[#E28413] rounded-xl p-5 transition-colors"
        >
          <div className="flex items-center gap-2 text-xs text-[#4A4E69] uppercase tracking-wider">
            <PackageCheck className="w-4 h-4 text-emerald-700" />
            Entregas Pendentes
          </div>
          <div className="text-3xl font-semibold text-[#000022] mt-2">{pendingDeliverables.length}</div>
        </Link>
        <Link
          to="/finance"
          className="bg-white shadow-xs border border-[#E2D6D0] hover:border-[#E28413] rounded-xl p-5 transition-colors"
        >
          <div className="flex items-center gap-2 text-xs text-[#4A4E69] uppercase tracking-wider">
            <Wallet className="w-4 h-4 text-[#E28413]" />
            A Pagar (BRL)
          </div>
          <div className="text-2xl font-semibold text-[#E28413] mt-2">
            R$ {data.openFinanceTotals?.totalOpenBrl || '0.00'}
          </div>
          <div className="text-[11px] text-[#4A4E69] mt-0.5">
            {data.upcomingPaymentsCount || 0} lançamento(s) em aberto
          </div>
        </Link>
        <Link
          to="/requests"
          className="bg-white shadow-xs border border-[#E2D6D0] hover:border-[#E28413] rounded-xl p-5 transition-colors"
        >
          <div className="flex items-center gap-2 text-xs text-[#4A4E69] uppercase tracking-wider">
            <MessageSquare className="w-4 h-4 text-sky-700" />
            Chamados em Aberto
          </div>
          <div className="text-3xl font-semibold text-[#000022] mt-2">{data.openRequestsCount}</div>
        </Link>
      </div>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white shadow-xs border border-[#E2D6D0] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#000022]">Entregas Aguardando Revisão</h2>
            <Link to="/projects" className="text-xs text-[#E28413] hover:underline">
              Ver projetos →
            </Link>
          </div>
          {pendingDeliverables.length === 0 ? (
            <p className="text-sm text-[#4A4E69]">
              Nenhuma entrega pendente de aprovação no momento.
            </p>
          ) : (
            <div className="space-y-3">
              {pendingDeliverables.map((d) => (
                <Link
                  key={`${d.deliverableId}-${d.versionNumber}`}
                  to={`/projects/${d.projectId}/deliverables`}
                  className="block p-4 rounded-lg bg-[#FBF5F3] border border-[#E2D6D0] hover:border-[#E28413] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#000022]">{d.title}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#E28413]/15 text-[#B45309] border border-[#E28413]/40">
                      v{d.versionNumber} • Aguardando
                    </span>
                  </div>
                  <p className="text-xs text-[#4A4E69] mt-1">{d.projectName}</p>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white shadow-xs border border-[#E2D6D0] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#000022] flex items-center gap-2">
              <Newspaper className="w-4 h-4 text-[#E28413]" />
              Últimas Notícias & Novidades
            </h2>
            <Link to="/news" className="text-xs text-[#E28413] hover:underline">
              Ver todas →
            </Link>
          </div>
          {latestNews.length === 0 ? (
            <p className="text-sm text-[#4A4E69]">
              Nenhuma notícia ou atualização publicada recentemente.
            </p>
          ) : (
            <div className="space-y-3">
              {latestNews.map((n) => (
                <Link
                  key={n.id}
                  to="/news"
                  className="block p-4 rounded-lg bg-[#FBF5F3] border border-[#E2D6D0] hover:border-[#E28413] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#000022] text-sm">{n.title}</span>
                    {n.projectName && (
                      <span className="text-[11px] text-[#E28413] shrink-0">{n.projectName}</span>
                    )}
                  </div>
                  <p className="text-xs text-[#4A4E69] mt-1 line-clamp-2">{n.body}</p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="bg-white shadow-xs border border-[#E2D6D0] rounded-xl p-5 space-y-4">
        <h2 className="text-base font-semibold text-[#000022]">Projetos Compartilhados</h2>
        {data.projects.length === 0 ? (
          <p className="text-sm text-[#4A4E69]">Nenhum projeto publicado no Portal até o momento.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.projects.map((p) => (
              <Link
                key={p.id}
                to={`/projects/${p.id}`}
                className="block p-4 rounded-lg bg-[#FBF5F3] border border-[#E2D6D0] hover:border-[#E28413] transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#000022]">{p.name}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-[#F0E7E3] text-[#E28413]">
                    {p.externalStatus}
                  </span>
                </div>
                {p.summary && (
                  <p className="text-xs text-[#4A4E69] mt-1.5 line-clamp-2">{p.summary}</p>
                )}
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

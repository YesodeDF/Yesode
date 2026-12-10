import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, MessageSquare } from 'lucide-react';
import type { PortalUserSummary } from './PortalLayout';

export const PortalMeetingsPage: React.FC = () => {
  const [items, setItems] = useState<
    Array<{ id: number; title: string; startsAt: string; meetingLink: string | null; clientSummary: string }>
  >([]);

  useEffect(() => {
    fetch('/api/portal?resource=meetings')
      .then((r) => r.json())
      .then((d) => setItems(d.items || []));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#000022]">Reunioes Compartilhadas</h1>
        <p className="text-sm text-[#4A4E69]">Agenda, pautas e proximos passos liberados para a sua organizacao.</p>
      </div>
      {items.length === 0 ? (
        <div className="bg-white shadow-xs border border-[#E2D6D0] rounded-xl p-6 text-sm text-[#4A4E69]">
          Nenhuma reuniao compartilhada ate o momento.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((m) => (
            <div key={m.id} className="bg-white shadow-xs border border-[#E2D6D0] rounded-xl p-5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold text-[#000022]">{m.title}</div>
                <span className="text-xs text-[#4A4E69]">{new Date(m.startsAt).toLocaleString('pt-BR')}</span>
              </div>
              {m.clientSummary && <p className="text-sm text-[#2B2D42]">{m.clientSummary}</p>}
              {m.meetingLink && (
                <a
                  href={m.meetingLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-xs text-[#E28413] underline pt-1"
                >
                  Link da reuniao
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const PortalFinancePage: React.FC = () => {
  const [data, setData] = useState<{
    totals: { totalExpectedBrl: string; totalPaidBrl: string; totalOpenBrl: string };
    items: Array<{
      id: number;
      description: string;
      expectedAmount: string;
      receivedAmount: string;
      remainingAmount: string;
      currency: string;
      dueDate: string;
      status: string;
      invoiceRef: string | null;
      clientNotes?: string;
    }>;
  } | null>(null);

  useEffect(() => {
    fetch('/api/portal?resource=finance')
      .then((r) => r.json())
      .then((d) => setData(d));
  }, []);

  if (!data) return <div className="text-sm text-[#4A4E69]">Carregando visão financeira...</div>;

  const todayIso = new Date().toISOString().slice(0, 10);
  const openItems = data.items.filter((it) => it.status !== 'paid');
  const paidItems = data.items.filter((it) => it.status === 'paid');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[#000022]">Pagamentos & Financeiro</h1>
          <p className="text-sm text-[#4A4E69]">
            Acompanhe pagamentos a realizar, vencimentos e histórico quitado da sua organização.
          </p>
        </div>
        <Link
          to="/requests/new?category=billing"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white shadow-xs hover:bg-[#F0E7E3] border border-[#CFC0B8] text-xs font-medium text-[#B45309] transition-colors self-start"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          Tirar dúvida / Enviar comprovante
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white shadow-xs border border-[#E2D6D0] rounded-xl p-4">
          <div className="text-xs text-[#4A4E69]">Total Contratado (BRL)</div>
          <div className="text-xl font-semibold text-[#000022] mt-1">R$ {data.totals.totalExpectedBrl}</div>
        </div>
        <div className="bg-white shadow-xs border border-[#E2D6D0] rounded-xl p-4">
          <div className="text-xs text-[#4A4E69]">Total Pago (BRL)</div>
          <div className="text-xl font-semibold text-emerald-700 mt-1">R$ {data.totals.totalPaidBrl}</div>
        </div>
        <div className="bg-white shadow-xs border border-[#E28413]/50 rounded-xl p-4">
          <div className="text-xs text-[#B45309]">Pagamentos a Realizar (BRL)</div>
          <div className="text-xl font-semibold text-[#E28413] mt-1">R$ {data.totals.totalOpenBrl}</div>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[#000022] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#E28413]" />
          Pagamentos a Realizar ({openItems.length})
        </h2>
        {openItems.length === 0 ? (
          <div className="bg-white shadow-xs border border-[#E2D6D0] rounded-xl p-5 text-sm text-[#4A4E69]">
            Nenhum pagamento pendente ou a vencer no momento.
          </div>
        ) : (
          <div className="bg-white shadow-xs border border-[#E2D6D0] rounded-xl overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F0E7E3] text-xs text-[#4A4E69] uppercase">
                <tr>
                  <th className="px-4 py-3">Descrição</th>
                  <th className="px-4 py-3">Vencimento</th>
                  <th className="px-4 py-3">Valor em Aberto</th>
                  <th className="px-4 py-3">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2D6D0]">
                {openItems.map((it) => {
                  const isOverdue = it.status === 'overdue' || it.dueDate < todayIso;
                  return (
                    <tr key={it.id}>
                      <td className="px-4 py-3 text-[#000022]">
                        <div>{it.description}</div>
                        {it.invoiceRef && (
                          <div className="text-[11px] text-[#4A4E69]">Ref: {it.invoiceRef}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[#2B2D42]">{it.dueDate}</td>
                      <td className="px-4 py-3 font-medium text-[#E28413]">
                        {it.currency} {it.remainingAmount}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-xs px-2.5 py-0.5 rounded-full border ${
                            isOverdue
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : 'bg-[#E28413]/15 text-[#B45309] border-[#E28413]/40'
                          }`}
                        >
                          {isOverdue ? 'Vencido' : 'A vencer'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[#000022] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          Pagamentos Realizados ({paidItems.length})
        </h2>
        {paidItems.length === 0 ? (
          <div className="bg-white shadow-xs border border-[#E2D6D0] rounded-xl p-5 text-sm text-[#4A4E69]">
            Nenhum pagamento quitado registrado até o momento.
          </div>
        ) : (
          <div className="bg-white shadow-xs border border-[#E2D6D0] rounded-xl overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F0E7E3] text-xs text-[#4A4E69] uppercase">
                <tr>
                  <th className="px-4 py-3">Descrição</th>
                  <th className="px-4 py-3">Data</th>
                  <th className="px-4 py-3">Valor Pago</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2D6D0]">
                {paidItems.map((it) => (
                  <tr key={it.id}>
                    <td className="px-4 py-3 text-[#000022]">{it.description}</td>
                    <td className="px-4 py-3 text-[#4A4E69]">{it.dueDate}</td>
                    <td className="px-4 py-3 text-emerald-700">
                      {it.currency} {it.receivedAmount}
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-800 border border-emerald-500/30">
                        Pago
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export const PortalProfilePage: React.FC<{ user: PortalUserSummary }> = ({ user }) => {
  const [fullName, setFullName] = useState(user.fullName);
  const [saved, setSaved] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    const res = await fetch('/api/portal?resource=profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName }),
    });
    if (res.ok) setSaved(true);
  };

  return (
    <div className="max-w-lg space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#000022]">Perfil e Preferencias</h1>
        <p className="text-sm text-[#4A4E69]">{user.email} • {user.companyName}</p>
      </div>
      {saved && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 text-xs">
          Perfil atualizado com sucesso.
        </div>
      )}
      <form onSubmit={handleSave} className="bg-white shadow-xs border border-[#E2D6D0] rounded-xl p-6 space-y-4">
        <div>
          <label className="block text-xs text-[#2B2D42] mb-1">Nome completo</label>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full bg-[#FBF5F3] border border-[#CFC0B8] rounded-lg px-3 py-2 text-sm text-[#000022]"
          />
        </div>
        <button type="submit" className="bg-[#E28413] text-white font-semibold text-sm px-4 py-2 rounded-lg">
          Salvar Alteracoes
        </button>
      </form>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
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
        <h1 className="text-2xl font-semibold text-white">Reunioes Compartilhadas</h1>
        <p className="text-sm text-slate-400">Agenda, pautas e proximos passos liberados para a sua organizacao.</p>
      </div>
      {items.length === 0 ? (
        <div className="bg-[#0B1120] border border-slate-800 rounded-xl p-6 text-sm text-slate-400">
          Nenhuma reuniao compartilhada ate o momento.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((m) => (
            <div key={m.id} className="bg-[#0B1120] border border-slate-800 rounded-xl p-5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold text-white">{m.title}</div>
                <span className="text-xs text-slate-400">{new Date(m.startsAt).toLocaleString('pt-BR')}</span>
              </div>
              {m.clientSummary && <p className="text-sm text-slate-300">{m.clientSummary}</p>}
              {m.meetingLink && (
                <a
                  href={m.meetingLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-xs text-amber-300 underline pt-1"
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
    }>;
  } | null>(null);

  useEffect(() => {
    fetch('/api/portal?resource=finance')
      .then((r) => r.json())
      .then((d) => setData(d));
  }, []);

  if (!data) return <div className="text-sm text-slate-400">Carregando visao financeira...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Financeiro (Somente Leitura)</h1>
        <p className="text-sm text-slate-400">Marcos de cobranca e documentos liberados para sua organizacao.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#0B1120] border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Previsto (BRL)</div>
          <div className="text-xl font-semibold text-white mt-1">R$ {data.totals.totalExpectedBrl}</div>
        </div>
        <div className="bg-[#0B1120] border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Pago (BRL)</div>
          <div className="text-xl font-semibold text-emerald-300 mt-1">R$ {data.totals.totalPaidBrl}</div>
        </div>
        <div className="bg-[#0B1120] border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Em Aberto (BRL)</div>
          <div className="text-xl font-semibold text-amber-300 mt-1">R$ {data.totals.totalOpenBrl}</div>
        </div>
      </div>

      <div className="bg-[#0B1120] border border-slate-800 rounded-xl overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-900/60 text-xs text-slate-400 uppercase">
            <tr>
              <th className="px-4 py-3">Descricao</th>
              <th className="px-4 py-3">Vencimento</th>
              <th className="px-4 py-3">Valor</th>
              <th className="px-4 py-3">Pago</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {data.items.map((it) => (
              <tr key={it.id}>
                <td className="px-4 py-3 text-white">{it.description}</td>
                <td className="px-4 py-3 text-slate-400">{it.dueDate}</td>
                <td className="px-4 py-3 text-slate-200">{it.currency} {it.expectedAmount}</td>
                <td className="px-4 py-3 text-emerald-300">{it.currency} {it.receivedAmount}</td>
                <td className="px-4 py-3 text-xs text-amber-300">{it.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
        <h1 className="text-2xl font-semibold text-white">Perfil e Preferencias</h1>
        <p className="text-sm text-slate-400">{user.email} • {user.companyName}</p>
      </div>
      {saved && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-xs">
          Perfil atualizado com sucesso.
        </div>
      )}
      <form onSubmit={handleSave} className="bg-[#0B1120] border border-slate-800 rounded-xl p-6 space-y-4">
        <div>
          <label className="block text-xs text-slate-300 mb-1">Nome completo</label>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full bg-[#070B14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
          />
        </div>
        <button type="submit" className="bg-amber-400 text-slate-950 font-semibold text-sm px-4 py-2 rounded-lg">
          Salvar Alteracoes
        </button>
      </form>
    </div>
  );
};

import React, { useCallback, useEffect, useState } from 'react';

interface PortalQueueRequest {
  id: number;
  company_id: number;
  company_name?: string;
  legal_name?: string;
  category: string;
  title: string;
  external_status: string;
  internal_priority: string;
  linked_task_id: number | null;
  created_by_email: string;
}

export const PortalOpsPage: React.FC = () => {
  const [requests, setRequests] = useState<PortalQueueRequest[]>([]);
  const [companyId, setCompanyId] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'client_owner' | 'client_member' | 'client_viewer'>('client_member');
  const [inviteResult, setInviteResult] = useState<string | null>(null);

  const [projectId, setProjectId] = useState('');
  const [publicName, setPublicName] = useState('');
  const [publicSummary, setPublicSummary] = useState('');
  const [updateTitle, setUpdateTitle] = useState('');
  const [updateBody, setUpdateBody] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadQueue = useCallback(() => {
    fetch('/api/internal/os?action=portal-requests')
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => setRequests(d.items || []));
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteResult(null);
    const res = await fetch('/api/internal/os?action=portal-invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyId: Number(companyId),
        email: inviteEmail,
        role: inviteRole,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setInviteResult(`Codigo de Ativacao: ${data.activationCode} | Link: ${data.inviteUrl}`);
      setInviteEmail('');
    } else {
      setInviteResult(data.error || 'Erro ao gerar convite.');
    }
  };

  const handleEnableProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const res = await fetch('/api/internal/os?action=portal-project-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: Number(projectId),
        isEnabled: true,
        publicName: publicName || undefined,
        publicSummary: publicSummary || undefined,
      }),
    });
    const data = await res.json();
    setStatusMsg(res.ok ? 'Projeto compartilhado no Portal.' : data.error || 'Erro ao compartilhar.');
  };

  const handlePublishUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const res = await fetch('/api/internal/os?action=portal-project-update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: Number(projectId),
        title: updateTitle,
        body: updateBody,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setStatusMsg('Atualizacao publicada no Portal.');
      setUpdateTitle('');
      setUpdateBody('');
    } else {
      setStatusMsg(data.error || 'Erro ao publicar atualizacao.');
    }
  };

  const handleConvertTask = async (requestId: number) => {
    await fetch('/api/internal/os?action=portal-request-task', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId }),
    });
    loadQueue();
  };

  return (
    <div className="space-y-6 text-slate-100">
      <div>
        <h1 className="text-2xl font-semibold text-white">Portal do Cliente (Operacao Interna)</h1>
        <p className="text-sm text-slate-400">
          Gerencie convites externos, compartilhamento de projetos, publicacoes e fila de solicitacoes.
        </p>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-lg bg-slate-800 border border-slate-700 text-xs text-amber-200">{statusMsg}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleInvite} className="bg-[#0b1120] border border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-white">Convidar Membro Externo</h2>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              required
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
              placeholder="ID da Empresa"
              className="bg-[#070B14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as typeof inviteRole)}
              className="bg-[#070B14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
            >
              <option value="client_owner">client_owner</option>
              <option value="client_member">client_member</option>
              <option value="client_viewer">client_viewer</option>
            </select>
          </div>
          <input
            type="email"
            required
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="E-mail do cliente"
            className="w-full bg-[#070B14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
          />
          <button type="submit" className="bg-amber-400 text-slate-950 font-semibold text-xs px-4 py-2 rounded-lg">
            Gerar Convite Seguro
          </button>
          {inviteResult && <div className="text-xs text-emerald-300 break-all">{inviteResult}</div>}
        </form>

        <div className="bg-[#0b1120] border border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-white">Compartilhar Projeto e Publicar Atualizacao</h2>
          <form onSubmit={handleEnableProject} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                required
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                placeholder="ID do Projeto"
                className="bg-[#070B14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
              />
              <input
                type="text"
                value={publicName}
                onChange={(e) => setPublicName(e.target.value)}
                placeholder="Nome publico (opcional)"
                className="bg-[#070B14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>
            <input
              type="text"
              value={publicSummary}
              onChange={(e) => setPublicSummary(e.target.value)}
              placeholder="Resumo compartilhavel para o cliente"
              className="w-full bg-[#070B14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
            />
            <button type="submit" className="bg-slate-800 hover:bg-slate-700 text-white text-xs px-3 py-1.5 rounded-lg">
              Habilitar Projeto no Portal
            </button>
          </form>

          <form onSubmit={handlePublishUpdate} className="pt-3 border-t border-slate-800 space-y-2">
            <input
              type="text"
              required
              value={updateTitle}
              onChange={(e) => setUpdateTitle(e.target.value)}
              placeholder="Titulo da atualizacao"
              className="w-full bg-[#070B14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
            />
            <textarea
              rows={2}
              required
              value={updateBody}
              onChange={(e) => setUpdateBody(e.target.value)}
              placeholder="Conteudo aprovado para o cliente..."
              className="w-full bg-[#070B14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
            />
            <button type="submit" className="bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-xs px-3 py-1.5 rounded-lg">
              Publicar Atualizacao
            </button>
          </form>
        </div>
      </div>

      <div className="bg-[#0b1120] border border-slate-800 rounded-xl p-5 space-y-3">
        <h2 className="text-base font-semibold text-white">Fila de Solicitacoes de Clientes</h2>
        {requests.length === 0 ? (
          <p className="text-sm text-slate-400">Nenhuma solicitacao na fila.</p>
        ) : (
          <div className="space-y-2">
            {requests.map((r) => (
              <div key={r.id} className="flex items-center justify-between p-3 rounded-lg bg-[#070B14] border border-slate-800">
                <div>
                  <div className="text-sm font-medium text-white">
                    #{r.id} — {r.title}
                  </div>
                  <div className="text-xs text-slate-400">
                    {r.company_name || r.legal_name} • {r.category} • Status: {r.external_status}
                  </div>
                </div>
                {r.linked_task_id ? (
                  <span className="text-xs text-emerald-300">Tarefa #{r.linked_task_id}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleConvertTask(r.id)}
                    className="text-xs px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-200"
                  >
                    Converter em Tarefa
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

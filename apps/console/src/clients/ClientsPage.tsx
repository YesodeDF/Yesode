import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import type { ClientSummary } from './ClientsRepository';
import type { OpportunityRecord } from '../crm/CrmRepository';

export const ClientsPage: React.FC = () => {
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [wonOpps, setWonOpps] = useState<OpportunityRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, oRes] = await Promise.all([
        adminFetch('/api/internal/os?action=clients'),
        adminFetch('/api/internal/os?action=crm-opportunities&stage=won'),
      ]);
      if (cRes.ok) setClients(((await cRes.json()) as { items: ClientSummary[] }).items || []);
      if (oRes.ok) setWonOpps(((await oRes.json()) as { items: OpportunityRecord[] }).items || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const convertOpp = async (opportunityId: number, createProject: boolean) => {
    const res = await adminFetch('/api/internal/os?action=client-convert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ opportunityId, createProject }),
    });
    const json = await res.json().catch(() => ({}));
    setFeedback(res.ok ? `Conversão concluída (contrato #${json.contractId}).` : json?.error || 'Erro ao converter.');
    void load();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: '#f8fafc' }}>Clientes & Conversões</h1>
        <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: '#94a3b8' }}>
          Fonte única de verdade sobre empresas convertidas, contratos e projetos vinculados.
        </p>
      </div>
      {feedback && <div style={{ color: '#34d399', fontSize: '0.85rem' }}>{feedback}</div>}
      {loading && <div style={{ color: '#94a3b8' }}>Carregando clientes...</div>}

      {wonOpps.length > 0 && (
        <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: '10px', padding: '1rem' }}>
          <h2 style={{ margin: '0 0 0.65rem', fontSize: '0.95rem', color: '#fbbf24' }}>
            Oportunidades Ganhas (Conversão Explícita)
          </h2>
          {wonOpps.map((o) => (
            <div key={o.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.45rem 0' }}>
              <span style={{ color: '#e2e8f0', fontSize: '0.85rem' }}>
                {o.title} — {o.companyName} ({o.currency} {o.estimatedValue})
              </span>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button type="button" onClick={() => void convertOpp(o.id, false)} style={btnStyle}>Converter Cliente</button>
                <button type="button" onClick={() => void convertOpp(o.id, true)} style={btnStyle}>Converter + Criar Projeto</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
        {clients.length === 0 ? (
          <div style={{ color: '#64748b', fontSize: '0.85rem' }}>Nenhum cliente ativo ainda.</div>
        ) : (
          clients.map((c) => (
            <div key={c.id} style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: '10px', padding: '0.95rem', display: 'flex', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontWeight: 600, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <CheckCircle2 size={15} color="#34d399" /> {c.name}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                  {c.activeProjectsCount} projeto(s) ativo(s) · Contratado: R$ {c.totalContracted}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

const btnStyle: React.CSSProperties = {
  padding: '0.35rem 0.7rem',
  borderRadius: '6px',
  border: 'none',
  background: '#0284c7',
  color: '#fff',
  fontSize: '0.78rem',
  cursor: 'pointer',
};

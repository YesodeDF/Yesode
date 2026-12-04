import React, { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import type { CashflowSummary, PayableRecord, ReceivableRecord } from './FinanceRepository';

export const FinancePage: React.FC = () => {
  const [summary, setSummary] = useState<CashflowSummary | null>(null);
  const [receivables, setReceivables] = useState<ReceivableRecord[]>([]);
  const [payables, setPayables] = useState<PayableRecord[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [sRes, rRes, pRes] = await Promise.all([
      adminFetch('/api/internal/os?action=finance-summary'),
      adminFetch('/api/internal/os?action=receivables'),
      adminFetch('/api/internal/os?action=payables'),
    ]);
    if (sRes.ok) setSummary((await sRes.json()) as CashflowSummary);
    if (rRes.ok) setReceivables(((await rRes.json()) as { items: ReceivableRecord[] }).items || []);
    if (pRes.ok) setPayables(((await pRes.json()) as { items: PayableRecord[] }).items || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const settleReceivable = async (receivableId: number, remainingAmount: string) => {
    const res = await adminFetch('/api/internal/os?action=receivable-settle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ receivableId, accountId: 1, amount: remainingAmount }),
    });
    const json = await res.json().catch(() => ({}));
    setFeedback(res.ok ? `Baixa registrada (tx #${json.transactionId}).` : json?.error || 'Erro ao baixar.');
    void load();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: '#f8fafc' }}>Financeiro Gerencial</h1>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: '#94a3b8' }}>
            Recebíveis, pagáveis, baixas parciais e fluxo de caixa realizado vs. previsto (BRL).
          </p>
        </div>
        <a
          href="/api/internal/os?action=finance-csv"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.5rem 0.85rem',
            borderRadius: '8px',
            border: '1px solid #334155',
            color: '#e2e8f0',
            textDecoration: 'none',
            fontSize: '0.82rem',
          }}
        >
          <Download size={14} /> Exportar CSV
        </a>
      </div>

      {feedback && <div style={{ color: '#34d399', fontSize: '0.84rem' }}>{feedback}</div>}

      {summary && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.85rem' }}>
          <StatBox label="Entradas Realizadas" value={`R$ ${summary.realizedInflow}`} color="#34d399" />
          <StatBox label="Saídas Realizadas" value={`R$ ${summary.realizedOutflow}`} color="#fca5a5" />
          <StatBox label="Saldo Líquido Realizado" value={`R$ ${summary.netRealized}`} color="#38bdf8" />
          <StatBox label="A Receber (Aberto)" value={`R$ ${summary.projectedReceivablesOpen}`} color="#fbbf24" />
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
        <section style={panelStyle}>
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', color: '#f8fafc' }}>Contas a Receber ({receivables.length})</h2>
          {receivables.map((r) => (
            <div key={r.id} style={itemStyle}>
              <div style={{ fontWeight: 600, color: '#f8fafc', fontSize: '0.85rem' }}>
                {r.description} · {r.companyName}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                Previsto: R$ {r.expectedAmount} · Recebido: R$ {r.receivedAmount} · Venc.: {r.dueDate} · {r.status}
              </div>
              {r.status !== 'paid' && r.status !== 'cancelled' && (
                <button
                  type="button"
                  onClick={() => void settleReceivable(r.id, r.remainingAmount)}
                  style={{ marginTop: '0.4rem', padding: '0.28rem 0.6rem', borderRadius: '6px', border: 'none', background: '#0284c7', color: '#fff', fontSize: '0.75rem', cursor: 'pointer' }}
                >
                  Registrar Recebimento (R$ {r.remainingAmount})
                </button>
              )}
            </div>
          ))}
        </section>

        <section style={panelStyle}>
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', color: '#f8fafc' }}>Contas a Pagar ({payables.length})</h2>
          {payables.length === 0 ? (
            <div style={{ color: '#64748b', fontSize: '0.84rem' }}>Nenhuma despesa registrada.</div>
          ) : (
            payables.map((p) => (
              <div key={p.id} style={itemStyle}>
                <div style={{ fontWeight: 600, color: '#f8fafc', fontSize: '0.85rem' }}>{p.vendorName} — {p.description}</div>
                <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                  R$ {p.expectedAmount} · Venc.: {p.dueDate} · {p.status}
                </div>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
};

const panelStyle: React.CSSProperties = { background: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px', padding: '1rem' };
const itemStyle: React.CSSProperties = { padding: '0.6rem', borderRadius: '8px', background: '#0b1120', border: '1px solid #1e293b', marginBottom: '0.5rem' };
const StatBox: React.FC<{ label: string; value: string; color: string }> = ({ label, value, color }) => (
  <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: '10px', padding: '0.9rem' }}>
    <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>{label}</div>
    <div style={{ fontSize: '1.2rem', fontWeight: 700, color, marginTop: '0.2rem' }}>{value}</div>
  </div>
);

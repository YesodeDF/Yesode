import React, { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import { ConfirmActionDialog } from '@/presentation/components/ConfirmActionDialog';
import { InlineFeedback } from '@/presentation/components/InlineFeedback';
import { PageHeader } from '@/presentation/components/PageHeader';
import type { CashflowSummary, PayableRecord, ReceivableRecord } from './FinanceRepository';

interface FinancialAccountOption {
  id: number;
  name: string;
  kind: string;
  currency: string;
}

export const FinancePage: React.FC = () => {
  const [summary, setSummary] = useState<CashflowSummary | null>(null);
  const [receivables, setReceivables] = useState<ReceivableRecord[]>([]);
  const [payables, setPayables] = useState<PayableRecord[]>([]);
  const [accounts, setAccounts] = useState<FinancialAccountOption[]>([]);
  const [feedback, setFeedback] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(null);

  const [pendingSettle, setPendingSettle] = useState<ReceivableRecord | null>(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState<number | ''>('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    const [sRes, rRes, pRes, mRes] = await Promise.all([
      adminFetch('/api/internal/os?action=finance-summary'),
      adminFetch('/api/internal/os?action=receivables'),
      adminFetch('/api/internal/os?action=payables'),
      adminFetch('/api/internal/os?action=finance-meta'),
    ]);
    if (sRes.ok) setSummary((await sRes.json()) as CashflowSummary);
    if (rRes.ok) setReceivables(((await rRes.json()) as { items: ReceivableRecord[] }).items || []);
    if (pRes.ok) setPayables(((await pRes.json()) as { items: PayableRecord[] }).items || []);
    if (mRes.ok) {
      const meta = (await mRes.json()) as { accounts?: FinancialAccountOption[] };
      const list = meta.accounts || [];
      setAccounts(list);
      if (list.length > 0) {
        setSelectedAccountId((prev) => (prev === '' ? list[0].id : prev));
      }
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openSettleDialog = (rec: ReceivableRecord) => {
    setPendingSettle(rec);
    setSettleAmount(rec.remainingAmount);
    if (accounts.length > 0 && selectedAccountId === '') {
      setSelectedAccountId(accounts[0].id);
    }
  };

  const confirmSettleReceivable = async () => {
    if (!pendingSettle || selectedAccountId === '') return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await adminFetch('/api/internal/os?action=receivable-settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          receivableId: pendingSettle.id,
          accountId: Number(selectedAccountId),
          amount: settleAmount,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setFeedback({
          text: `Recebimento confirmado (tx #${json.transactionId}) · Novo status: ${json.newStatus}.`,
          tone: 'success',
        });
        setPendingSettle(null);
        await load();
      } else {
        setFeedback({
          text: json?.error || 'Erro ao registrar recebimento.',
          tone: 'error',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageHeader
        title="Financeiro Gerencial"
        subtitle="Recebíveis, pagáveis, baixas parciais e fluxo de caixa realizado vs. previsto (BRL)."
        actions={
          <a href="/api/internal/os?action=finance-csv" className="ys-btn" style={{ textDecoration: 'none' }}>
            <Download size={15} />
            <span>Exportar CSV</span>
          </a>
        }
      />

      <InlineFeedback message={feedback?.text || null} tone={feedback?.tone || 'info'} />

      {summary && (
        <div className="ys-grid-kpis">
          <StatBox label="Entradas Realizadas" value={`R$ ${summary.realizedInflow}`} color="#34d399" />
          <StatBox label="Saídas Realizadas" value={`R$ ${summary.realizedOutflow}`} color="#fca5a5" />
          <StatBox label="Saldo Líquido Realizado" value={`R$ ${summary.netRealized}`} color="#38bdf8" />
          <StatBox label="A Receber (Aberto)" value={`R$ ${summary.projectedReceivablesOpen}`} color="#fbbf24" />
        </div>
      )}

      <div className="ys-grid-2col">
        <section className="ys-card">
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '0.98rem', color: '#f8fafc' }}>
            Contas a Receber ({receivables.length})
          </h2>
          {receivables.length === 0 ? (
            <div style={{ color: '#64748b', fontSize: '0.84rem' }}>Nenhum recebível registrado.</div>
          ) : (
            receivables.map((r) => (
              <div key={r.id} className="ys-card-elevated" style={{ marginBottom: '0.6rem' }}>
                <div style={{ fontWeight: 600, color: '#f8fafc', fontSize: '0.88rem' }}>
                  {r.description} · {r.companyName}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: '0.2rem' }}>
                  Previsto: R$ {r.expectedAmount} · Recebido: R$ {r.receivedAmount} · Saldo: R$ {r.remainingAmount} · Venc.: {r.dueDate} ·{' '}
                  <strong>{r.status}</strong>
                </div>
                {r.status !== 'paid' && r.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => openSettleDialog(r)}
                    className="ys-btn ys-btn-primary"
                    style={{ marginTop: '0.55rem', fontSize: '0.8rem' }}
                  >
                    Registrar Recebimento (R$ {r.remainingAmount})
                  </button>
                )}
              </div>
            ))
          )}
        </section>

        <section className="ys-card">
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '0.98rem', color: '#f8fafc' }}>
            Contas a Pagar ({payables.length})
          </h2>
          {payables.length === 0 ? (
            <div style={{ color: '#64748b', fontSize: '0.84rem' }}>Nenhuma despesa registrada.</div>
          ) : (
            payables.map((p) => (
              <div key={p.id} className="ys-card-elevated" style={{ marginBottom: '0.6rem' }}>
                <div style={{ fontWeight: 600, color: '#f8fafc', fontSize: '0.88rem' }}>
                  {p.vendorName} — {p.description}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: '0.2rem' }}>
                  R$ {p.expectedAmount} · Venc.: {p.dueDate} · <strong>{p.status}</strong>
                </div>
              </div>
            ))
          )}
        </section>
      </div>

      <ConfirmActionDialog
        open={Boolean(pendingSettle)}
        title="Confirmar Recebimento"
        description="Revise os dados do título e selecione a conta de destino antes de registrar a entrada financeira."
        details={
          pendingSettle
            ? [
                { label: 'Título', value: pendingSettle.description },
                { label: 'Cliente', value: pendingSettle.companyName || `Empresa #${pendingSettle.companyId}` },
                { label: 'Vencimento', value: pendingSettle.dueDate },
                { label: 'Saldo restante', value: `${pendingSettle.currency} ${pendingSettle.remainingAmount}` },
              ]
            : []
        }
        confirmLabel="Confirmar Recebimento"
        loading={submitting}
        onCancel={() => {
          if (!submitting) setPendingSettle(null);
        }}
        onConfirm={() => void confirmSettleReceivable()}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <label htmlFor="ys-settle-account" style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.3rem' }}>
              Conta financeira de destino
            </label>
            <select
              id="ys-settle-account"
              value={selectedAccountId}
              onChange={(e) => setSelectedAccountId(Number(e.target.value) || '')}
              className="ys-select"
              required
            >
              {accounts.length === 0 ? (
                <option value="">Nenhuma conta financeira ativa</option>
              ) : (
                accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.kind} · {acc.currency})
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label htmlFor="ys-settle-amount" style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.3rem' }}>
              Valor a receber ({pendingSettle?.currency || 'BRL'})
            </label>
            <input
              id="ys-settle-amount"
              type="text"
              inputMode="decimal"
              value={settleAmount}
              onChange={(e) => setSettleAmount(e.target.value)}
              className="ys-input"
              required
            />
          </div>
        </div>
      </ConfirmActionDialog>
    </div>
  );
};

const StatBox: React.FC<{ label: string; value: string; color: string }> = ({ label, value, color }) => (
  <div className="ys-card">
    <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>{label}</div>
    <div style={{ fontSize: '1.2rem', fontWeight: 700, color, marginTop: '0.2rem' }}>{value}</div>
  </div>
);

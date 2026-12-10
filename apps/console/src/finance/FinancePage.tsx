import React, { useCallback, useEffect, useState } from 'react';
import { Download, Plus, Repeat, Wallet } from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import { useConsoleLang } from '@/i18n/consoleLocale';
import { ConfirmActionDialog } from '@/presentation/components/ConfirmActionDialog';
import { InlineFeedback } from '@/presentation/components/InlineFeedback';
import { PageHeader } from '@/presentation/components/PageHeader';
import { useToast } from '@/presentation/components/ToastProvider';
import { FieldError } from '@/presentation/forms/FieldError';
import { maskCurrencyBrl, parseCurrencyBrlToDecimal } from '@/presentation/forms/formMasks';
import {
  getValidationSummaryTitle,
  hasValidationErrors,
  validatePositiveNumber,
  validateRequiredDate,
  validateRequiredSelect,
  validateRequiredText,
} from '@/presentation/forms/formValidation';
import type {
  CashflowSummary,
  FinanceBudgetRecord,
  PayableRecord,
  ReceivableRecord,
} from './FinanceRepository';

interface FinancialAccountOption {
  id: number;
  name: string;
  kind: string;
  currency: string;
}

interface CompanyOption {
  id: number;
  name: string;
}

type ActiveForm = 'none' | 'receivable' | 'payable' | 'budget';

export const FinancePage: React.FC = () => {
  const toast = useToast();
  const { lang } = useConsoleLang();
  const [formErrors, setFormErrors] = useState<Record<string, string | null>>({});
  const [summary, setSummary] = useState<CashflowSummary | null>(null);
  const [receivables, setReceivables] = useState<ReceivableRecord[]>([]);
  const [payables, setPayables] = useState<PayableRecord[]>([]);
  const [budgets, setBudgets] = useState<FinanceBudgetRecord[]>([]);
  const [accounts, setAccounts] = useState<FinancialAccountOption[]>([]);
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [feedback, setFeedback] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(null);

  const [activeForm, setActiveForm] = useState<ActiveForm>('none');
  const [monthKey, setMonthKey] = useState(() => new Date().toISOString().slice(0, 7));

  // New Receivable / Aporte form
  const [recEntryType, setRecEntryType] = useState<'revenue' | 'capital_contribution'>('revenue');
  const [recCompanyId, setRecCompanyId] = useState('');
  const [recDesc, setRecDesc] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recDueDate, setRecDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [recRecurring, setRecRecurring] = useState(false);
  const [recInterval, setRecInterval] = useState('monthly');

  // New Payable / Operational Cost form
  const [payVendor, setPayVendor] = useState('');
  const [payDesc, setPayDesc] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payDueDate, setPayDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payRecurring, setPayRecurring] = useState(true);
  const [payInterval, setPayInterval] = useState('monthly');

  // Budget form
  const [budgetCategory, setBudgetCategory] = useState('Infraestrutura & Cloud');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [budgetNotes, setBudgetNotes] = useState('');

  // Settle modal (receivable or payable)
  const [pendingSettle, setPendingSettle] = useState<ReceivableRecord | null>(null);
  const [pendingPaySettle, setPendingPaySettle] = useState<PayableRecord | null>(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState<number | ''>('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    const [sRes, rRes, pRes, mRes, bRes, cRes] = await Promise.all([
      adminFetch('/api/internal/os?action=finance-summary'),
      adminFetch('/api/internal/os?action=receivables'),
      adminFetch('/api/internal/os?action=payables'),
      adminFetch('/api/internal/os?action=finance-meta'),
      adminFetch(`/api/internal/os?action=finance-budgets&monthKey=${encodeURIComponent(monthKey)}`),
      adminFetch('/api/internal/os?action=crm-companies&pageSize=100'),
    ]);
    if (sRes.ok) setSummary((await sRes.json()) as CashflowSummary);
    if (rRes.ok) setReceivables(((await rRes.json()) as { items: ReceivableRecord[] }).items || []);
    if (pRes.ok) setPayables(((await pRes.json()) as { items: PayableRecord[] }).items || []);
    if (bRes.ok) setBudgets(((await bRes.json()) as { items: FinanceBudgetRecord[] }).items || []);
    if (cRes.ok) setCompanies(((await cRes.json()) as { items: CompanyOption[] }).items || []);
    if (mRes.ok) {
      const meta = (await mRes.json()) as { accounts?: FinancialAccountOption[] };
      const list = meta.accounts || [];
      setAccounts(list);
      if (list.length > 0) {
        setSelectedAccountId((prev) => (prev === '' ? list[0].id : prev));
      }
    }
  }, [monthKey]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateReceivable = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = {
      recCompanyId:
        recEntryType === 'revenue'
          ? validateRequiredSelect(recCompanyId, 'o cliente', lang)
          : null,
      recDesc: validateRequiredText(recDesc, 'a descrição', lang),
      recAmount: validatePositiveNumber(recAmount, 'O valor', lang, false),
      recDueDate: validateRequiredDate(recDueDate, 'a data de vencimento', lang),
    };
    setFormErrors(errs);
    if (hasValidationErrors(errs)) {
      toast.warning(
        getValidationSummaryTitle(lang),
        Object.values(errs).find(Boolean) || undefined,
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await adminFetch('/api/internal/os?action=receivable-create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entryType: recEntryType,
          companyId: recCompanyId ? Number(recCompanyId) : null,
          description: recDesc.trim(),
          expectedAmount: parseCurrencyBrlToDecimal(recAmount),
          dueDate: recDueDate,
          isRecurring: recRecurring,
          recurrenceInterval: recRecurring ? recInterval : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(
          recEntryType === 'capital_contribution' ? 'Aporte registrado' : 'Entrada registrada',
          `${recDesc} · R$ ${recAmount}`,
        );
        setRecDesc('');
        setRecAmount('');
        setActiveForm('none');
        await load();
      } else {
        toast.error('Erro ao registrar entrada', json?.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreatePayable = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = {
      payVendor: validateRequiredText(payVendor, 'o fornecedor', lang),
      payDesc: validateRequiredText(payDesc, 'a descrição', lang),
      payAmount: validatePositiveNumber(payAmount, 'O valor', lang, false),
      payDueDate: validateRequiredDate(payDueDate, 'a data de vencimento', lang),
    };
    setFormErrors(errs);
    if (hasValidationErrors(errs)) {
      toast.warning(
        getValidationSummaryTitle(lang),
        Object.values(errs).find(Boolean) || undefined,
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await adminFetch('/api/internal/os?action=payable-create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vendorName: payVendor.trim(),
          description: payDesc.trim(),
          expectedAmount: parseCurrencyBrlToDecimal(payAmount),
          dueDate: payDueDate,
          entryType: payRecurring ? 'recurring' : 'operational_cost',
          isRecurring: payRecurring,
          recurrenceInterval: payRecurring ? payInterval : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success('Custo operacional registrado', `${payVendor} · R$ ${payAmount}`);
        setPayVendor('');
        setPayDesc('');
        setPayAmount('');
        setActiveForm('none');
        await load();
      } else {
        toast.error('Erro ao registrar custo', json?.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpsertBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = {
      budgetCategory: validateRequiredText(budgetCategory, 'a categoria', lang),
      budgetAmount: validatePositiveNumber(budgetAmount, 'O teto mensal', lang, true),
    };
    setFormErrors(errs);
    if (hasValidationErrors(errs)) {
      toast.warning(
        getValidationSummaryTitle(lang),
        Object.values(errs).find(Boolean) || undefined,
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await adminFetch('/api/internal/os?action=finance-budget-upsert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categoryName: budgetCategory.trim(),
          monthKey,
          budgetAmount: parseCurrencyBrlToDecimal(budgetAmount),
          notes: budgetNotes,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success('Budget salvo', `${budgetCategory} (${monthKey}) · R$ ${budgetAmount}`);
        setBudgetAmount('');
        setBudgetNotes('');
        setActiveForm('none');
        await load();
      } else {
        toast.error('Erro ao salvar budget', json?.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const openSettleDialog = (rec: ReceivableRecord) => {
    setPendingPaySettle(null);
    setPendingSettle(rec);
    setSettleAmount(rec.remainingAmount);
    if (accounts.length > 0 && selectedAccountId === '') {
      setSelectedAccountId(accounts[0].id);
    }
  };

  const openPaySettleDialog = (pay: PayableRecord) => {
    setPendingSettle(null);
    setPendingPaySettle(pay);
    setSettleAmount(pay.remainingAmount);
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
        const msg = `Recebimento confirmado (tx #${json.transactionId}) · Status: ${json.newStatus}.`;
        setFeedback({ text: msg, tone: 'success' });
        toast.success('Recebimento registrado', msg);
        setPendingSettle(null);
        await load();
      } else {
        const errMsg = json?.error || 'Erro ao registrar recebimento.';
        setFeedback({ text: errMsg, tone: 'error' });
        toast.error('Falha no recebimento', errMsg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const confirmSettlePayable = async () => {
    if (!pendingPaySettle || selectedAccountId === '') return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await adminFetch('/api/internal/os?action=payable-settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payableId: pendingPaySettle.id,
          accountId: Number(selectedAccountId),
          amount: settleAmount,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        const msg = `Pagamento confirmado (tx #${json.transactionId}) · Status: ${json.newStatus}.`;
        setFeedback({ text: msg, tone: 'success' });
        toast.success('Pagamento registrado', msg);
        setPendingPaySettle(null);
        await load();
      } else {
        const errMsg = json?.error || 'Erro ao registrar pagamento.';
        setFeedback({ text: errMsg, tone: 'error' });
        toast.error('Falha no pagamento', errMsg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageHeader
        title="Financeiro Gerencial"
        subtitle="Aportes, receitas, custos operacionais, pagamentos recorrentes e budgets mensais (BRL)."
        actions={
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setActiveForm((prev) => (prev === 'receivable' ? 'none' : 'receivable'))}
              className="ys-btn ys-btn-primary"
            >
              <Plus size={14} /> Entrada / Aporte
            </button>
            <button
              type="button"
              onClick={() => setActiveForm((prev) => (prev === 'payable' ? 'none' : 'payable'))}
              className="ys-btn"
            >
              <Plus size={14} /> Custo Operacional
            </button>
            <button
              type="button"
              onClick={() => setActiveForm((prev) => (prev === 'budget' ? 'none' : 'budget'))}
              className="ys-btn"
            >
              <Wallet size={14} /> Definir Budget
            </button>
            <a href="/api/internal/os?action=finance-csv" className="ys-btn" style={{ textDecoration: 'none' }}>
              <Download size={15} />
              <span>Exportar CSV</span>
            </a>
          </div>
        }
      />

      <InlineFeedback message={feedback?.text || null} tone={feedback?.tone || 'info'} />

      {activeForm === 'receivable' && (
        <form noValidate onSubmit={handleCreateReceivable} className="ys-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.95rem' }}>Nova Entrada ou Aporte de Capital</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.6rem' }}>
            <select value={recEntryType} onChange={(e) => { setRecEntryType(e.target.value as 'revenue' | 'capital_contribution'); setFormErrors({}); }} className="ys-select">
              <option value="revenue">Receita de Cliente</option>
              <option value="capital_contribution">Aporte de Capital</option>
            </select>
            <div>
              <select value={recCompanyId} onChange={(e) => { setRecCompanyId(e.target.value); if (formErrors.recCompanyId) setFormErrors((p) => ({ ...p, recCompanyId: null })); }} className="ys-select" style={{ borderColor: formErrors.recCompanyId ? 'var(--color-danger)' : undefined }}>
                <option value="">{recEntryType === 'capital_contribution' ? 'Interno / Sócios (sem cliente)' : 'Selecione o cliente...'}</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <FieldError message={formErrors.recCompanyId} />
            </div>
            <div>
              <input value={recDesc} onChange={(e) => { setRecDesc(e.target.value); if (formErrors.recDesc) setFormErrors((p) => ({ ...p, recDesc: null })); }} placeholder="Descrição (ex: Aporte inicial, Mensalidade)" className="ys-input" style={{ borderColor: formErrors.recDesc ? 'var(--color-danger)' : undefined }} />
              <FieldError message={formErrors.recDesc} />
            </div>
            <div>
              <input type="text" inputMode="decimal" value={recAmount} onChange={(e) => { const m = maskCurrencyBrl(e.target.value); setRecAmount(m); setFormErrors((p) => ({ ...p, recAmount: validatePositiveNumber(m, 'O valor', lang, false) })); }} placeholder="Valor (R$)" className="ys-input" style={{ borderColor: formErrors.recAmount ? 'var(--color-danger)' : undefined }} />
              <FieldError message={formErrors.recAmount} />
            </div>
            <div>
              <input type="date" value={recDueDate} onChange={(e) => { setRecDueDate(e.target.value); if (formErrors.recDueDate) setFormErrors((p) => ({ ...p, recDueDate: null })); }} className="ys-input" style={{ borderColor: formErrors.recDueDate ? 'var(--color-danger)' : undefined }} />
              <FieldError message={formErrors.recDueDate} />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <input type="checkbox" checked={recRecurring} onChange={(e) => setRecRecurring(e.target.checked)} />
                <Repeat size={13} /> Recorrente
              </label>
              {recRecurring && (
                <select value={recInterval} onChange={(e) => setRecInterval(e.target.value)} className="ys-select" style={{ width: 'auto' }}>
                  <option value="monthly">Mensal</option>
                  <option value="quarterly">Trimestral</option>
                  <option value="yearly">Anual</option>
                </select>
              )}
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" onClick={() => setActiveForm('none')} className="ys-btn">Cancelar</button>
              <button type="submit" disabled={submitting} className="ys-btn ys-btn-primary">Salvar Entrada</button>
            </div>
          </div>
        </form>
      )}

      {activeForm === 'payable' && (
        <form noValidate onSubmit={handleCreatePayable} className="ys-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.95rem' }}>Novo Custo Operacional / Pagamento Recorrente</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.6rem' }}>
            <div>
              <input value={payVendor} onChange={(e) => { setPayVendor(e.target.value); if (formErrors.payVendor) setFormErrors((p) => ({ ...p, payVendor: null })); }} placeholder="Fornecedor (ex: Vercel, Neon, Cloudflare) *" className="ys-input" style={{ borderColor: formErrors.payVendor ? 'var(--color-danger)' : undefined }} />
              <FieldError message={formErrors.payVendor} />
            </div>
            <div>
              <input value={payDesc} onChange={(e) => { setPayDesc(e.target.value); if (formErrors.payDesc) setFormErrors((p) => ({ ...p, payDesc: null })); }} placeholder="Descrição (ex: Plano Pro Mensal) *" className="ys-input" style={{ borderColor: formErrors.payDesc ? 'var(--color-danger)' : undefined }} />
              <FieldError message={formErrors.payDesc} />
            </div>
            <div>
              <input type="text" inputMode="decimal" value={payAmount} onChange={(e) => { const m = maskCurrencyBrl(e.target.value); setPayAmount(m); setFormErrors((p) => ({ ...p, payAmount: validatePositiveNumber(m, 'O valor', lang, false) })); }} placeholder="Valor (R$) *" className="ys-input" style={{ borderColor: formErrors.payAmount ? 'var(--color-danger)' : undefined }} />
              <FieldError message={formErrors.payAmount} />
            </div>
            <div>
              <input type="date" value={payDueDate} onChange={(e) => { setPayDueDate(e.target.value); if (formErrors.payDueDate) setFormErrors((p) => ({ ...p, payDueDate: null })); }} className="ys-input" style={{ borderColor: formErrors.payDueDate ? 'var(--color-danger)' : undefined }} />
              <FieldError message={formErrors.payDueDate} />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <input type="checkbox" checked={payRecurring} onChange={(e) => setPayRecurring(e.target.checked)} />
                <Repeat size={13} /> Pagamento recorrente
              </label>
              {payRecurring && (
                <select value={payInterval} onChange={(e) => setPayInterval(e.target.value)} className="ys-select" style={{ width: 'auto' }}>
                  <option value="monthly">Mensal</option>
                  <option value="quarterly">Trimestral</option>
                  <option value="yearly">Anual</option>
                </select>
              )}
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" onClick={() => setActiveForm('none')} className="ys-btn">Cancelar</button>
              <button type="submit" disabled={submitting} className="ys-btn ys-btn-primary">Salvar Custo</button>
            </div>
          </div>
        </form>
      )}

      {activeForm === 'budget' && (
        <form noValidate onSubmit={handleUpsertBudget} className="ys-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.95rem' }}>Definir Orçamento Mensal (Budget)</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.6rem' }}>
            <div>
              <input value={budgetCategory} onChange={(e) => { setBudgetCategory(e.target.value); if (formErrors.budgetCategory) setFormErrors((p) => ({ ...p, budgetCategory: null })); }} placeholder="Categoria (ex: Cloud, Marketing, Operação)" className="ys-input" style={{ borderColor: formErrors.budgetCategory ? 'var(--color-danger)' : undefined }} />
              <FieldError message={formErrors.budgetCategory} />
            </div>
            <input type="month" value={monthKey} onChange={(e) => setMonthKey(e.target.value)} className="ys-input" />
            <div>
              <input type="text" inputMode="decimal" value={budgetAmount} onChange={(e) => { const m = maskCurrencyBrl(e.target.value); setBudgetAmount(m); setFormErrors((p) => ({ ...p, budgetAmount: validatePositiveNumber(m, 'O teto mensal', lang, true) })); }} placeholder="Teto mensal (R$)" className="ys-input" style={{ borderColor: formErrors.budgetAmount ? 'var(--color-danger)' : undefined }} />
              <FieldError message={formErrors.budgetAmount} />
            </div>
            <input value={budgetNotes} onChange={(e) => setBudgetNotes(e.target.value)} placeholder="Observações (opcional)" className="ys-input" />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" onClick={() => setActiveForm('none')} className="ys-btn">Cancelar</button>
            <button type="submit" disabled={submitting} className="ys-btn ys-btn-primary">Salvar Budget</button>
          </div>
        </form>
      )}

      {summary && (
        <div className="ys-grid-kpis">
          <StatBox label="Entradas Realizadas" value={`R$ ${summary.realizedInflow}`} color="var(--color-success)" />
          <StatBox label="Saídas Realizadas" value={`R$ ${summary.realizedOutflow}`} color="var(--color-danger)" />
          <StatBox label="Saldo Líquido Realizado" value={`R$ ${summary.netRealized}`} color="var(--accent-primary)" />
          <StatBox label="A Receber (Aberto)" value={`R$ ${summary.projectedReceivablesOpen}`} color="#b45309" />
        </div>
      )}

      <section className="ys-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '0.75rem' }}>
          <h2 style={{ margin: 0, fontSize: '0.98rem', color: 'var(--text-primary)' }}>
            Budgets Mensais ({monthKey})
          </h2>
          <input type="month" value={monthKey} onChange={(e) => setMonthKey(e.target.value)} className="ys-input" style={{ width: 'auto' }} />
        </div>
        {budgets.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>
            Nenhum budget definido para {monthKey}. Clique em &ldquo;Definir Budget&rdquo; acima para acompanhar limites operacionais.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.65rem' }}>
            {budgets.map((b) => (
              <div key={b.id} className="ys-card-elevated">
                <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.86rem' }}>{b.categoryName}</div>
                <div style={{ fontSize: '0.82rem', color: 'var(--accent-primary)', fontWeight: 700, marginTop: '0.2rem' }}>
                  Teto: R$ {b.budgetAmount}
                </div>
                {b.notes && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>{b.notes}</div>}
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="ys-grid-2col">
        <section className="ys-card">
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '0.98rem', color: 'var(--text-primary)' }}>
            Entradas & Recebíveis ({receivables.length})
          </h2>
          {receivables.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>Nenhum recebível ou aporte registrado.</div>
          ) : (
            receivables.map((r) => (
              <div key={r.id} className="ys-card-elevated" style={{ marginBottom: '0.6rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.88rem' }}>
                    {r.description} · {r.companyName || 'Aporte / Interno'}
                  </div>
                  <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                    {r.entryType === 'capital_contribution' && (
                      <span style={badgeStyle('var(--color-success)', 'rgba(52,211,153,0.12)')}>Aporte</span>
                    )}
                    {r.isRecurring && (
                      <span style={badgeStyle('var(--accent-primary)', 'rgba(56,189,248,0.12)')}>
                        Recorrente ({r.recurrenceInterval || 'monthly'})
                      </span>
                    )}
                  </div>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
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
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '0.98rem', color: 'var(--text-primary)' }}>
            Custos Operacionais & Contas a Pagar ({payables.length})
          </h2>
          {payables.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>Nenhuma despesa registrada.</div>
          ) : (
            payables.map((p) => (
              <div key={p.id} className="ys-card-elevated" style={{ marginBottom: '0.6rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.88rem' }}>
                    {p.vendorName} — {p.description}
                  </div>
                  {p.isRecurring && (
                    <span style={badgeStyle('#b45309', 'rgba(251,191,36,0.12)')}>
                      Recorrente ({p.recurrenceInterval || 'monthly'})
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                  Previsto: R$ {p.expectedAmount} · Pago: R$ {p.paidAmount} · Venc.: {p.dueDate} · <strong>{p.status}</strong>
                </div>
                {p.status !== 'paid' && p.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => openPaySettleDialog(p)}
                    className="ys-btn"
                    style={{ marginTop: '0.55rem', fontSize: '0.8rem' }}
                  >
                    Registrar Pagamento (R$ {p.remainingAmount})
                  </button>
                )}
              </div>
            ))
          )}
        </section>
      </div>

      <ConfirmActionDialog
        open={Boolean(pendingSettle || pendingPaySettle)}
        title={pendingSettle ? 'Confirmar Recebimento' : 'Confirmar Pagamento'}
        description={
          pendingSettle
            ? 'Revise os dados do título e selecione a conta de destino antes de registrar a entrada financeira.'
            : 'Revise os dados da despesa e selecione a conta de origem antes de registrar a saída financeira.'
        }
        details={
          pendingSettle
            ? [
                { label: 'Título', value: pendingSettle.description },
                { label: 'Origem', value: pendingSettle.companyName || 'Aporte / Interno' },
                { label: 'Vencimento', value: pendingSettle.dueDate },
                { label: 'Saldo restante', value: `${pendingSettle.currency} ${pendingSettle.remainingAmount}` },
              ]
            : pendingPaySettle
            ? [
                { label: 'Fornecedor', value: pendingPaySettle.vendorName },
                { label: 'Descrição', value: pendingPaySettle.description },
                { label: 'Vencimento', value: pendingPaySettle.dueDate },
                { label: 'Saldo restante', value: `${pendingPaySettle.currency} ${pendingPaySettle.remainingAmount}` },
              ]
            : []
        }
        confirmLabel={pendingSettle ? 'Confirmar Recebimento' : 'Confirmar Pagamento'}
        loading={submitting}
        onCancel={() => {
          if (!submitting) {
            setPendingSettle(null);
            setPendingPaySettle(null);
          }
        }}
        onConfirm={() => void (pendingSettle ? confirmSettleReceivable() : confirmSettlePayable())}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <label htmlFor="ys-settle-account" style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.3rem' }}>
              Conta financeira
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
              Valor ({(pendingSettle || pendingPaySettle)?.currency || 'BRL'})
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
    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{label}</div>
    <div style={{ fontSize: '1.2rem', fontWeight: 700, color, marginTop: '0.2rem' }}>{value}</div>
  </div>
);

const badgeStyle = (color: string, bg: string): React.CSSProperties => ({
  fontSize: '0.7rem',
  fontWeight: 700,
  color,
  background: bg,
  padding: '0.15rem 0.45rem',
  borderRadius: '999px',
});

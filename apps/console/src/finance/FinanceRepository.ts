import { normalizePagination, type InternalSqlRunner, type PaginatedResult } from '../internal-os/InternalOsDb.ts';
import { AuditLogService } from '../audit/AuditLogService.ts';

export function toCents(amount: string | number): number {
  const str = String(amount).trim().replace(',', '.');
  if (!/^-?\d+(\.\d{1,2})?$/.test(str)) {
    throw new Error(`Invalid monetary amount: ${amount}`);
  }
  const negative = str.startsWith('-');
  const abs = negative ? str.slice(1) : str;
  const [whole, frac = ''] = abs.split('.');
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return negative ? -cents : cents;
}

export function fromCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(cents));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${sign}${whole}.${frac}`;
}

export interface ReceivableRecord {
  id: number;
  companyId: number;
  companyName?: string;
  projectId: number | null;
  description: string;
  expectedAmount: string;
  receivedAmount: string;
  remainingAmount: string;
  currency: string;
  dueDate: string;
  status: string;
  invoiceRef: string | null;
}

export interface PayableRecord {
  id: number;
  vendorName: string;
  projectId: number | null;
  description: string;
  expectedAmount: string;
  paidAmount: string;
  remainingAmount: string;
  currency: string;
  dueDate: string;
  status: string;
}

export interface CashflowSummary {
  currency: string;
  realizedInflow: string;
  realizedOutflow: string;
  netRealized: string;
  projectedReceivablesOpen: string;
  projectedPayablesOpen: string;
  overdueReceivablesAmount: string;
  overduePayablesAmount: string;
}

export class FinanceRepository {
  private readonly sql: InternalSqlRunner;
  constructor(sql: InternalSqlRunner) {
    this.sql = sql;
  }

  public async listAccountsAndCategories(): Promise<{
    accounts: Array<{ id: number; name: string; kind: string; currency: string }>;
    categories: Array<{ id: number; name: string; direction: string }>;
  }> {
    const [accounts, categories] = await Promise.all([
      this.sql.query(`SELECT id, name, kind, currency FROM internal_os.financial_accounts WHERE is_active = TRUE ORDER BY id`),
      this.sql.query(`SELECT id, name, direction FROM internal_os.financial_categories ORDER BY direction, name`),
    ]);
    return {
      accounts: accounts.map((a) => ({
        id: Number(a.id),
        name: String(a.name),
        kind: String(a.kind),
        currency: String(a.currency),
      })),
      categories: categories.map((c) => ({
        id: Number(c.id),
        name: String(c.name),
        direction: String(c.direction),
      })),
    };
  }

  public async listReceivables(params: {
    status?: string;
    page?: unknown;
    pageSize?: unknown;
  }): Promise<PaginatedResult<ReceivableRecord>> {
    const { page, pageSize, offset } = normalizePagination(params.page, params.pageSize);
    const where: string[] = [];
    const values: unknown[] = [];
    if (params.status?.trim()) {
      values.push(params.status.trim());
      where.push(`r.status = $${values.length}`);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const countRows = await this.sql.query(
      `SELECT COUNT(*)::int AS total FROM internal_os.receivables r ${whereSql}`,
      values
    );
    const total = Number(countRows[0]?.total || 0);
    const listValues = [...values, pageSize, offset];

    const rows = await this.sql.query(
      `SELECT r.*, co.name AS company_name
       FROM internal_os.receivables r
       JOIN internal_os.companies co ON co.id = r.company_id
       ${whereSql}
       ORDER BY r.due_date ASC, r.id DESC
       LIMIT $${listValues.length - 1} OFFSET $${listValues.length}`,
      listValues
    );

    return {
      total,
      page,
      pageSize,
      items: rows.map((r) => {
        const expCents = toCents(String(r.expected_amount));
        const recCents = toCents(String(r.received_amount));
        return {
          id: Number(r.id),
          companyId: Number(r.company_id),
          companyName: String(r.company_name),
          projectId: r.project_id != null ? Number(r.project_id) : null,
          description: String(r.description),
          expectedAmount: fromCents(expCents),
          receivedAmount: fromCents(recCents),
          remainingAmount: fromCents(Math.max(0, expCents - recCents)),
          currency: String(r.currency),
          dueDate: String(r.due_date).slice(0, 10),
          status: String(r.status),
          invoiceRef: r.invoice_ref ? String(r.invoice_ref) : null,
        };
      }),
    };
  }

  public async createReceivable(
    input: {
      companyId: number;
      projectId?: number | null;
      categoryId?: number | null;
      description: string;
      expectedAmount: string | number;
      currency?: string;
      dueDate: string;
      invoiceRef?: string;
    },
    actor: { id: number; email: string }
  ): Promise<ReceivableRecord> {
    const cents = toCents(input.expectedAmount);
    if (cents <= 0) throw new Error('Expected amount must be positive.');
    const rows = await this.sql.query(
      `INSERT INTO internal_os.receivables (
         company_id, project_id, category_id, description, expected_amount, currency, due_date, status, invoice_ref, created_by
       ) VALUES ($1, $2, $3, $4, $5::numeric, $6, $7::date, $8, $9, $10)
       RETURNING *`,
      [
        input.companyId,
        input.projectId ?? null,
        input.categoryId ?? null,
        input.description.trim(),
        fromCents(cents),
        (input.currency || 'BRL').toUpperCase(),
        input.dueDate,
        input.invoiceRef ? 'invoiced' : 'planned',
        input.invoiceRef?.trim() || null,
        actor.id,
      ]
    );
    const r = rows[0];
    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'receivable',
      entityId: Number(r.id),
      action: 'create',
      summary: { expectedAmount: fromCents(cents), dueDate: input.dueDate },
    });
    return {
      id: Number(r.id),
      companyId: Number(r.company_id),
      projectId: r.project_id != null ? Number(r.project_id) : null,
      description: String(r.description),
      expectedAmount: fromCents(cents),
      receivedAmount: '0.00',
      remainingAmount: fromCents(cents),
      currency: String(r.currency),
      dueDate: String(r.due_date).slice(0, 10),
      status: String(r.status),
      invoiceRef: r.invoice_ref ? String(r.invoice_ref) : null,
    };
  }

  public async settleReceivable(
    receivableId: number,
    input: { accountId: number; amount: string | number; description?: string },
    actor: { id: number; email: string }
  ): Promise<{ receivableId: number; transactionId: number; newStatus: string; receivedAmount: string }> {
    const recRows = await this.sql.query(
      `SELECT * FROM internal_os.receivables WHERE id = $1 LIMIT 1`,
      [receivableId]
    );
    if (!recRows[0]) throw new Error('Receivable not found.');
    const rec = recRows[0];
    if (String(rec.status) === 'cancelled') throw new Error('Cannot settle a cancelled receivable.');

    const payCents = toCents(input.amount);
    if (payCents <= 0) throw new Error('Settlement amount must be positive.');

    const expCents = toCents(String(rec.expected_amount));
    const currentCents = toCents(String(rec.received_amount));
    const nextReceivedCents = currentCents + payCents;
    if (nextReceivedCents > expCents) {
      throw new Error('Settlement exceeds remaining receivable balance.');
    }

    const newStatus = nextReceivedCents >= expCents ? 'paid' : 'partial';
    const txRows = await this.sql.query(
      `INSERT INTO internal_os.financial_transactions (
         account_id, category_id, receivable_id, direction, kind, amount, currency, description, reconciled, created_by
       ) VALUES ($1, $2, $3, 'inflow', 'settlement', $4::numeric, $5, $6, TRUE, $7)
       RETURNING id`,
      [
        input.accountId,
        rec.category_id ?? null,
        receivableId,
        fromCents(payCents),
        String(rec.currency || 'BRL'),
        input.description?.trim() || `Recebimento: ${String(rec.description)}`,
        actor.id,
      ]
    );

    await this.sql.query(
      `UPDATE internal_os.receivables
       SET received_amount = $2::numeric, status = $3, updated_at = NOW()
       WHERE id = $1`,
      [receivableId, fromCents(nextReceivedCents), newStatus]
    );

    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'receivable',
      entityId: receivableId,
      action: 'settle',
      summary: { amount: fromCents(payCents), newStatus },
    });

    return {
      receivableId,
      transactionId: Number(txRows[0].id),
      newStatus,
      receivedAmount: fromCents(nextReceivedCents),
    };
  }

  public async reverseTransaction(
    transactionId: number,
    reason: string,
    actor: { id: number; email: string }
  ): Promise<{ reversalId: number }> {
    const rows = await this.sql.query(
      `SELECT * FROM internal_os.financial_transactions WHERE id = $1 LIMIT 1`,
      [transactionId]
    );
    if (!rows[0]) throw new Error('Transaction not found.');
    const tx = rows[0];
    if (String(tx.kind) === 'reversal') throw new Error('Cannot reverse a reversal transaction.');

    const existingReversal = await this.sql.query(
      `SELECT id FROM internal_os.financial_transactions WHERE reversed_transaction_id = $1 LIMIT 1`,
      [transactionId]
    );
    if (existingReversal[0]) {
      return { reversalId: Number(existingReversal[0].id) };
    }

    const amountCents = toCents(String(tx.amount));
    const oppositeDir = String(tx.direction) === 'inflow' ? 'outflow' : 'inflow';

    const revRows = await this.sql.query(
      `INSERT INTO internal_os.financial_transactions (
         account_id, category_id, receivable_id, payable_id, direction, kind, amount, currency,
         description, reconciled, reversed_transaction_id, created_by
       ) VALUES ($1, $2, $3, $4, $5, 'reversal', $6::numeric, $7, $8, TRUE, $9, $10)
       RETURNING id`,
      [
        tx.account_id,
        tx.category_id ?? null,
        tx.receivable_id ?? null,
        tx.payable_id ?? null,
        oppositeDir,
        fromCents(amountCents),
        String(tx.currency || 'BRL'),
        `Estorno: ${reason.trim() || String(tx.description)}`,
        transactionId,
        actor.id,
      ]
    );

    if (tx.receivable_id != null) {
      const recRows = await this.sql.query(
        `SELECT expected_amount, received_amount FROM internal_os.receivables WHERE id = $1`,
        [tx.receivable_id]
      );
      if (recRows[0]) {
        const expCents = toCents(String(recRows[0].expected_amount));
        const curCents = toCents(String(recRows[0].received_amount));
        const nextCents = Math.max(0, curCents - amountCents);
        const nextStatus = nextCents === 0 ? 'planned' : nextCents >= expCents ? 'paid' : 'partial';
        await this.sql.query(
          `UPDATE internal_os.receivables SET received_amount = $2::numeric, status = $3, updated_at = NOW() WHERE id = $1`,
          [tx.receivable_id, fromCents(nextCents), nextStatus]
        );
      }
    }

    if (tx.payable_id != null) {
      const payRows = await this.sql.query(
        `SELECT expected_amount, paid_amount FROM internal_os.payables WHERE id = $1`,
        [tx.payable_id]
      );
      if (payRows[0]) {
        const expCents = toCents(String(payRows[0].expected_amount));
        const curCents = toCents(String(payRows[0].paid_amount));
        const nextCents = Math.max(0, curCents - amountCents);
        const nextStatus = nextCents === 0 ? 'planned' : nextCents >= expCents ? 'paid' : 'partial';
        await this.sql.query(
          `UPDATE internal_os.payables SET paid_amount = $2::numeric, status = $3, updated_at = NOW() WHERE id = $1`,
          [tx.payable_id, fromCents(nextCents), nextStatus]
        );
      }
    }

    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'financial_transaction',
      entityId: transactionId,
      action: 'reverse',
      summary: { reversalId: Number(revRows[0].id), amount: fromCents(amountCents), reason },
    });

    return { reversalId: Number(revRows[0].id) };
  }

  public async listPayables(params: {
    status?: string;
    page?: unknown;
    pageSize?: unknown;
  }): Promise<PaginatedResult<PayableRecord>> {
    const { page, pageSize, offset } = normalizePagination(params.page, params.pageSize);
    const where: string[] = [];
    const values: unknown[] = [];
    if (params.status?.trim()) {
      values.push(params.status.trim());
      where.push(`status = $${values.length}`);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const countRows = await this.sql.query(
      `SELECT COUNT(*)::int AS total FROM internal_os.payables ${whereSql}`,
      values
    );
    const total = Number(countRows[0]?.total || 0);
    const listValues = [...values, pageSize, offset];

    const rows = await this.sql.query(
      `SELECT * FROM internal_os.payables ${whereSql} ORDER BY due_date ASC, id DESC LIMIT $${listValues.length - 1} OFFSET $${listValues.length}`,
      listValues
    );

    return {
      total,
      page,
      pageSize,
      items: rows.map((r) => {
        const expCents = toCents(String(r.expected_amount));
        const paidCents = toCents(String(r.paid_amount));
        return {
          id: Number(r.id),
          vendorName: String(r.vendor_name),
          projectId: r.project_id != null ? Number(r.project_id) : null,
          description: String(r.description),
          expectedAmount: fromCents(expCents),
          paidAmount: fromCents(paidCents),
          remainingAmount: fromCents(Math.max(0, expCents - paidCents)),
          currency: String(r.currency),
          dueDate: String(r.due_date).slice(0, 10),
          status: String(r.status),
        };
      }),
    };
  }

  public async createPayable(
    input: {
      vendorName: string;
      projectId?: number | null;
      categoryId?: number | null;
      description: string;
      expectedAmount: string | number;
      currency?: string;
      dueDate: string;
    },
    actor: { id: number; email: string }
  ): Promise<PayableRecord> {
    const cents = toCents(input.expectedAmount);
    if (cents <= 0) throw new Error('Expected amount must be positive.');
    const rows = await this.sql.query(
      `INSERT INTO internal_os.payables (
         vendor_name, project_id, category_id, description, expected_amount, currency, due_date, status, created_by
       ) VALUES ($1, $2, $3, $4, $5::numeric, $6, $7::date, 'planned', $8)
       RETURNING *`,
      [
        input.vendorName.trim(),
        input.projectId ?? null,
        input.categoryId ?? null,
        input.description.trim(),
        fromCents(cents),
        (input.currency || 'BRL').toUpperCase(),
        input.dueDate,
        actor.id,
      ]
    );
    const r = rows[0];
    return {
      id: Number(r.id),
      vendorName: String(r.vendor_name),
      projectId: r.project_id != null ? Number(r.project_id) : null,
      description: String(r.description),
      expectedAmount: fromCents(cents),
      paidAmount: '0.00',
      remainingAmount: fromCents(cents),
      currency: String(r.currency),
      dueDate: String(r.due_date).slice(0, 10),
      status: String(r.status),
    };
  }

  public async getCashflowSummary(currency = 'BRL'): Promise<CashflowSummary> {
    const [txRows, recRows, payRows] = await Promise.all([
      this.sql.query(
        `SELECT direction, COALESCE(SUM(amount), 0.00) AS total
         FROM internal_os.financial_transactions
         WHERE currency = $1
           AND kind != 'reversal'
           AND id NOT IN (
             SELECT reversed_transaction_id
             FROM internal_os.financial_transactions
             WHERE reversed_transaction_id IS NOT NULL
           )
         GROUP BY direction`,
        [currency]
      ),
      this.sql.query(
        `SELECT COALESCE(SUM(expected_amount - received_amount), 0.00) AS open_total,
                COALESCE(SUM(CASE WHEN due_date < CURRENT_DATE THEN expected_amount - received_amount ELSE 0 END), 0.00) AS overdue_total
         FROM internal_os.receivables
         WHERE currency = $1 AND status NOT IN ('paid', 'cancelled')`,
        [currency]
      ),
      this.sql.query(
        `SELECT COALESCE(SUM(expected_amount - paid_amount), 0.00) AS open_total,
                COALESCE(SUM(CASE WHEN due_date < CURRENT_DATE THEN expected_amount - paid_amount ELSE 0 END), 0.00) AS overdue_total
         FROM internal_os.payables
         WHERE currency = $1 AND status NOT IN ('paid', 'cancelled')`,
        [currency]
      ),
    ]);

    let inflowCents = 0;
    let outflowCents = 0;
    for (const row of txRows) {
      const c = toCents(String(row.total));
      if (String(row.direction) === 'inflow') inflowCents = c;
      if (String(row.direction) === 'outflow') outflowCents = c;
    }

    return {
      currency,
      realizedInflow: fromCents(inflowCents),
      realizedOutflow: fromCents(outflowCents),
      netRealized: fromCents(inflowCents - outflowCents),
      projectedReceivablesOpen: fromCents(toCents(String(recRows[0]?.open_total || '0.00'))),
      projectedPayablesOpen: fromCents(toCents(String(payRows[0]?.open_total || '0.00'))),
      overdueReceivablesAmount: fromCents(toCents(String(recRows[0]?.overdue_total || '0.00'))),
      overduePayablesAmount: fromCents(toCents(String(payRows[0]?.overdue_total || '0.00'))),
    };
  }

  public async exportTransactionsCsv(): Promise<string> {
    const rows = await this.sql.query(
      `SELECT id, occurred_at, direction, kind, amount, currency, description, reconciled
       FROM internal_os.financial_transactions
       ORDER BY occurred_at DESC, id DESC
       LIMIT 1000`
    );
    const header = 'id,occurred_at,direction,kind,amount,currency,reconciled,description';
    const lines = rows.map((r) => {
      const desc = `"${String(r.description || '').replace(/"/g, '""')}"`;
      return `${r.id},${new Date(String(r.occurred_at)).toISOString()},${r.direction},${r.kind},${r.amount},${r.currency},${r.reconciled},${desc}`;
    });
    return [header, ...lines].join('\n');
  }
}

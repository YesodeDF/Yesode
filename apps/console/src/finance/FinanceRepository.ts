import {
  normalizePagination,
  resolveUnitOfWork,
  type InternalSqlRunner,
  type PaginatedResult,
} from '../internal-os/InternalOsDb.ts';
import { AuditLogService } from '../audit/AuditLogService.ts';
import { fromCents, toCents } from './domain/Money.ts';
import {
  ReverseTransactionUseCase,
  SettlePayableUseCase,
  SettleReceivableUseCase,
} from './application/FinanceUseCases.ts';
import { PostgresFinancePersistenceAdapter } from './infrastructure/PostgresFinancePersistenceAdapter.ts';

export { fromCents, toCents };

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
    actor: { id: number; email: string },
  ): Promise<{ receivableId: number; transactionId: number; newStatus: string; receivedAmount: string }> {
    const useCase = new SettleReceivableUseCase(
      resolveUnitOfWork(this.sql),
      new PostgresFinancePersistenceAdapter(),
    );
    return useCase.execute(receivableId, input, actor);
  }

  public async settlePayable(
    payableId: number,
    input: { accountId: number; amount: string | number; description?: string },
    actor: { id: number; email: string },
  ): Promise<{ payableId: number; transactionId: number; newStatus: string; paidAmount: string }> {
    const useCase = new SettlePayableUseCase(
      resolveUnitOfWork(this.sql),
      new PostgresFinancePersistenceAdapter(),
    );
    return useCase.execute(payableId, input, actor);
  }

  public async reverseTransaction(
    transactionId: number,
    reason: string,
    actor: { id: number; email: string },
  ): Promise<{ reversalId: number }> {
    const useCase = new ReverseTransactionUseCase(
      resolveUnitOfWork(this.sql),
      new PostgresFinancePersistenceAdapter(),
    );
    return useCase.execute(transactionId, reason, actor);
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

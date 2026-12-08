import type { SqlExecutor } from '../../platform/persistence/UnitOfWork.ts';
import { Money } from '../domain/Money.ts';
import { Receivable, type ReceivableStatus } from '../domain/Receivable.ts';
import { Payable, type PayableStatus } from '../domain/Payable.ts';
import {
  FinancialTransaction,
  type TransactionDirection,
  type TransactionKind,
} from '../domain/FinancialTransaction.ts';
import type { FinancePersistencePort } from '../application/FinanceUseCases.ts';

export class PostgresFinancePersistenceAdapter implements FinancePersistencePort {
  public async findReceivableForUpdate(
    tx: SqlExecutor,
    receivableId: number,
  ): Promise<Receivable | null> {
    const rows = await tx.query(
      `SELECT * FROM internal_os.receivables WHERE id = $1 LIMIT 1 FOR UPDATE`,
      [receivableId],
    );
    const r = rows[0];
    if (!r) return null;
    const currency = String(r.currency || 'BRL');
    return Receivable.rehydrate({
      id: Number(r.id),
      companyId: Number(r.company_id),
      projectId: r.project_id != null ? Number(r.project_id) : null,
      categoryId: r.category_id != null ? Number(r.category_id) : null,
      description: String(r.description),
      expected: Money.fromDecimal(String(r.expected_amount), currency),
      received: Money.fromDecimal(String(r.received_amount), currency),
      dueDate: String(r.due_date).slice(0, 10),
      status: String(r.status) as ReceivableStatus,
      invoiceRef: r.invoice_ref ? String(r.invoice_ref) : null,
    });
  }

  public async saveReceivableState(tx: SqlExecutor, receivable: Receivable): Promise<void> {
    await tx.query(
      `UPDATE internal_os.receivables
       SET received_amount = $2::numeric, status = $3, updated_at = NOW()
       WHERE id = $1`,
      [receivable.id, receivable.received.toDecimalString(), receivable.status],
    );
  }

  public async findPayableForUpdate(tx: SqlExecutor, payableId: number): Promise<Payable | null> {
    const rows = await tx.query(
      `SELECT * FROM internal_os.payables WHERE id = $1 LIMIT 1 FOR UPDATE`,
      [payableId],
    );
    const r = rows[0];
    if (!r) return null;
    const currency = String(r.currency || 'BRL');
    return Payable.rehydrate({
      id: Number(r.id),
      vendorName: String(r.vendor_name),
      projectId: r.project_id != null ? Number(r.project_id) : null,
      categoryId: r.category_id != null ? Number(r.category_id) : null,
      description: String(r.description),
      expected: Money.fromDecimal(String(r.expected_amount), currency),
      paid: Money.fromDecimal(String(r.paid_amount), currency),
      dueDate: String(r.due_date).slice(0, 10),
      status: String(r.status) as PayableStatus,
    });
  }

  public async savePayableState(tx: SqlExecutor, payable: Payable): Promise<void> {
    await tx.query(
      `UPDATE internal_os.payables
       SET paid_amount = $2::numeric, status = $3, updated_at = NOW()
       WHERE id = $1`,
      [payable.id, payable.paid.toDecimalString(), payable.status],
    );
  }

  public async findTransactionForUpdate(
    tx: SqlExecutor,
    transactionId: number,
  ): Promise<FinancialTransaction | null> {
    const rows = await tx.query(
      `SELECT * FROM internal_os.financial_transactions WHERE id = $1 LIMIT 1 FOR UPDATE`,
      [transactionId],
    );
    const r = rows[0];
    if (!r) return null;
    const currency = String(r.currency || 'BRL');
    return FinancialTransaction.rehydrate({
      id: Number(r.id),
      accountId: Number(r.account_id),
      categoryId: r.category_id != null ? Number(r.category_id) : null,
      receivableId: r.receivable_id != null ? Number(r.receivable_id) : null,
      payableId: r.payable_id != null ? Number(r.payable_id) : null,
      direction: String(r.direction) as TransactionDirection,
      kind: String(r.kind) as TransactionKind,
      amount: Money.fromDecimal(String(r.amount), currency),
      description: String(r.description),
      reversedTransactionId:
        r.reversed_transaction_id != null ? Number(r.reversed_transaction_id) : null,
    });
  }

  public async findExistingReversalId(
    tx: SqlExecutor,
    originalTransactionId: number,
  ): Promise<number | null> {
    const rows = await tx.query(
      `SELECT id FROM internal_os.financial_transactions WHERE reversed_transaction_id = $1 LIMIT 1`,
      [originalTransactionId],
    );
    return rows[0] ? Number(rows[0].id) : null;
  }

  public async insertTransaction(
    tx: SqlExecutor,
    input: {
      accountId: number;
      categoryId: number | null;
      receivableId: number | null;
      payableId: number | null;
      direction: 'inflow' | 'outflow';
      kind: 'settlement' | 'reversal';
      amount: Money;
      description: string;
      reversedTransactionId: number | null;
      actorId: number;
    },
  ): Promise<number> {
    const rows = await tx.query(
      `INSERT INTO internal_os.financial_transactions (
         account_id, category_id, receivable_id, payable_id, direction, kind, amount, currency,
         description, reconciled, reversed_transaction_id, created_by
       ) VALUES ($1, $2, $3, $4, $5, $6, $7::numeric, $8, $9, TRUE, $10, $11)
       RETURNING id`,
      [
        input.accountId,
        input.categoryId,
        input.receivableId,
        input.payableId,
        input.direction,
        input.kind,
        input.amount.toDecimalString(),
        input.amount.currency,
        input.description,
        input.reversedTransactionId,
        input.actorId,
      ],
    );
    return Number(rows[0].id);
  }
}

import type { SqlExecutor, UnitOfWork } from '../../platform/persistence/UnitOfWork.ts';
import { AuditLogService } from '../../audit/AuditLogService.ts';
import { Money } from '../domain/Money.ts';
import { Receivable } from '../domain/Receivable.ts';
import { Payable } from '../domain/Payable.ts';
import { FinancialTransaction } from '../domain/FinancialTransaction.ts';

export interface FinancePersistencePort {
  findReceivableForUpdate(tx: SqlExecutor, receivableId: number): Promise<Receivable | null>;
  saveReceivableState(tx: SqlExecutor, receivable: Receivable): Promise<void>;
  findPayableForUpdate(tx: SqlExecutor, payableId: number): Promise<Payable | null>;
  savePayableState(tx: SqlExecutor, payable: Payable): Promise<void>;
  findTransactionForUpdate(tx: SqlExecutor, transactionId: number): Promise<FinancialTransaction | null>;
  findExistingReversalId(tx: SqlExecutor, originalTransactionId: number): Promise<number | null>;
  insertTransaction(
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
  ): Promise<number>;
}

export class SettleReceivableUseCase {
  private readonly uow: UnitOfWork;
  private readonly port: FinancePersistencePort;

  constructor(uow: UnitOfWork, port: FinancePersistencePort) {
    this.uow = uow;
    this.port = port;
  }

  public async execute(
    receivableId: number,
    input: { accountId: number; amount: string | number; description?: string },
    actor: { id: number; email: string },
  ): Promise<{ receivableId: number; transactionId: number; newStatus: string; receivedAmount: string }> {
    return this.uow.execute(async (tx) => {
      const receivable = await this.port.findReceivableForUpdate(tx, receivableId);
      if (!receivable) throw new Error('Receivable not found.');

      const payment = Money.fromDecimal(input.amount, receivable.expected.currency);
      receivable.settle(payment);

      const transactionId = await this.port.insertTransaction(tx, {
        accountId: input.accountId,
        categoryId: receivable.categoryId,
        receivableId,
        payableId: null,
        direction: 'inflow',
        kind: 'settlement',
        amount: payment,
        description: input.description?.trim() || `Recebimento: ${receivable.description}`,
        reversedTransactionId: null,
        actorId: actor.id,
      });

      await this.port.saveReceivableState(tx, receivable);

      await AuditLogService.record(tx, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'receivable',
        entityId: receivableId,
        action: 'settle',
        summary: { amount: payment.toDecimalString(), newStatus: receivable.status },
      });

      return {
        receivableId,
        transactionId,
        newStatus: receivable.status,
        receivedAmount: receivable.received.toDecimalString(),
      };
    });
  }
}

export class SettlePayableUseCase {
  private readonly uow: UnitOfWork;
  private readonly port: FinancePersistencePort;

  constructor(uow: UnitOfWork, port: FinancePersistencePort) {
    this.uow = uow;
    this.port = port;
  }

  public async execute(
    payableId: number,
    input: { accountId: number; amount: string | number; description?: string },
    actor: { id: number; email: string },
  ): Promise<{ payableId: number; transactionId: number; newStatus: string; paidAmount: string }> {
    return this.uow.execute(async (tx) => {
      const payable = await this.port.findPayableForUpdate(tx, payableId);
      if (!payable) throw new Error('Payable not found.');

      const payment = Money.fromDecimal(input.amount, payable.expected.currency);
      payable.settle(payment);

      const transactionId = await this.port.insertTransaction(tx, {
        accountId: input.accountId,
        categoryId: payable.categoryId,
        receivableId: null,
        payableId,
        direction: 'outflow',
        kind: 'settlement',
        amount: payment,
        description: input.description?.trim() || `Pagamento: ${payable.description}`,
        reversedTransactionId: null,
        actorId: actor.id,
      });

      await this.port.savePayableState(tx, payable);

      await AuditLogService.record(tx, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'payable',
        entityId: payableId,
        action: 'settle',
        summary: { amount: payment.toDecimalString(), newStatus: payable.status },
      });

      return {
        payableId,
        transactionId,
        newStatus: payable.status,
        paidAmount: payable.paid.toDecimalString(),
      };
    });
  }
}

export class ReverseTransactionUseCase {
  private readonly uow: UnitOfWork;
  private readonly port: FinancePersistencePort;

  constructor(uow: UnitOfWork, port: FinancePersistencePort) {
    this.uow = uow;
    this.port = port;
  }

  public async execute(
    transactionId: number,
    reason: string,
    actor: { id: number; email: string },
  ): Promise<{ reversalId: number }> {
    return this.uow.execute(async (tx) => {
      const existingReversalId = await this.port.findExistingReversalId(tx, transactionId);
      if (existingReversalId !== null) {
        return { reversalId: existingReversalId };
      }

      const original = await this.port.findTransactionForUpdate(tx, transactionId);
      if (!original) throw new Error('Transaction not found.');

      const spec = original.createReversalSpec(reason);
      const reversalId = await this.port.insertTransaction(tx, {
        accountId: spec.accountId,
        categoryId: spec.categoryId,
        receivableId: spec.receivableId,
        payableId: spec.payableId,
        direction: spec.direction,
        kind: 'reversal',
        amount: spec.amount,
        description: spec.description,
        reversedTransactionId: spec.reversedTransactionId,
        actorId: actor.id,
      });

      if (spec.receivableId !== null) {
        const receivable = await this.port.findReceivableForUpdate(tx, spec.receivableId);
        if (receivable) {
          receivable.applyReversal(spec.amount);
          await this.port.saveReceivableState(tx, receivable);
        }
      }

      if (spec.payableId !== null) {
        const payable = await this.port.findPayableForUpdate(tx, spec.payableId);
        if (payable) {
          payable.applyReversal(spec.amount);
          await this.port.savePayableState(tx, payable);
        }
      }

      await AuditLogService.record(tx, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'financial_transaction',
        entityId: transactionId,
        action: 'reverse',
        summary: {
          reversalId,
          amount: spec.amount.toDecimalString(),
          reason,
        },
      });

      return { reversalId };
    });
  }
}

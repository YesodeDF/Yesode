import test from 'node:test';
import assert from 'node:assert/strict';
import { Money } from '../../apps/console/src/finance/domain/Money.ts';
import { Receivable } from '../../apps/console/src/finance/domain/Receivable.ts';
import { Payable } from '../../apps/console/src/finance/domain/Payable.ts';
import { FinancialTransaction } from '../../apps/console/src/finance/domain/FinancialTransaction.ts';

test('Fase 2 Finance Domain: Money enforces currency compatibility and integer cents', () => {
  const brl = Money.fromDecimal('150.50', 'BRL');
  const usd = Money.fromDecimal('10.00', 'USD');
  assert.equal(brl.cents, 15050);
  assert.equal(brl.add(Money.fromDecimal('49.50', 'BRL')).toDecimalString(), '200.00');
  assert.throws(() => brl.add(usd), /Currency mismatch/);
  assert.throws(() => Money.fromDecimal('abc', 'BRL'), /Invalid monetary amount/);
});

test('Fase 2 Finance Domain: Receivable & Payable enforce partial/full settlement, over-settlement, and reversal', () => {
  const rec = Receivable.rehydrate({
    id: 1,
    companyId: 10,
    projectId: null,
    categoryId: null,
    description: 'Projeto Alpha',
    expected: Money.fromDecimal('1000.00', 'BRL'),
    received: Money.zero('BRL'),
    dueDate: '2026-12-31',
    status: 'invoiced',
    invoiceRef: 'NF-01',
  });

  rec.settle(Money.fromDecimal('400.00', 'BRL'));
  assert.equal(rec.status, 'partial');
  assert.equal(rec.remaining.toDecimalString(), '600.00');

  assert.throws(() => rec.settle(Money.fromDecimal('700.00', 'BRL')), /exceeds remaining/);
  rec.settle(Money.fromDecimal('600.00', 'BRL'));
  assert.equal(rec.status, 'paid');

  rec.applyReversal(Money.fromDecimal('1000.00', 'BRL'));
  assert.equal(rec.status, 'invoiced');
  assert.equal(rec.received.toDecimalString(), '0.00');

  const pay = Payable.rehydrate({
    id: 2,
    vendorName: 'Cloud',
    projectId: null,
    categoryId: null,
    description: 'Infra',
    expected: Money.fromDecimal('200.00', 'BRL'),
    paid: Money.zero('BRL'),
    dueDate: '2026-12-31',
    status: 'planned',
  });
  pay.settle(Money.fromDecimal('200.00', 'BRL'));
  assert.equal(pay.status, 'paid');

  const tx = FinancialTransaction.rehydrate({
    id: 99,
    accountId: 1,
    categoryId: null,
    receivableId: 1,
    payableId: null,
    direction: 'inflow',
    kind: 'reversal',
    amount: Money.fromDecimal('100.00', 'BRL'),
    description: 'Estorno',
    reversedTransactionId: 98,
  });
  assert.throws(() => tx.createReversalSpec('duplicado'), /Cannot reverse a reversal/);
});

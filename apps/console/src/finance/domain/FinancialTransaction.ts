import { Money } from './Money.ts';

export type TransactionDirection = 'inflow' | 'outflow';
export type TransactionKind = 'settlement' | 'reversal' | 'adjustment';

export interface FinancialTransactionProps {
  id: number;
  accountId: number;
  categoryId: number | null;
  receivableId: number | null;
  payableId: number | null;
  direction: TransactionDirection;
  kind: TransactionKind;
  amount: Money;
  description: string;
  reversedTransactionId: number | null;
}

export class FinancialTransaction {
  public readonly props: FinancialTransactionProps;

  private constructor(props: FinancialTransactionProps) {
    this.props = props;
  }

  public static rehydrate(props: FinancialTransactionProps): FinancialTransaction {
    return new FinancialTransaction({ ...props });
  }

  public createReversalSpec(reason: string): {
    accountId: number;
    categoryId: number | null;
    receivableId: number | null;
    payableId: number | null;
    direction: TransactionDirection;
    amount: Money;
    description: string;
    reversedTransactionId: number;
  } {
    if (this.props.kind === 'reversal') {
      throw new Error('Cannot reverse a reversal transaction.');
    }
    const oppositeDirection: TransactionDirection =
      this.props.direction === 'inflow' ? 'outflow' : 'inflow';
    return {
      accountId: this.props.accountId,
      categoryId: this.props.categoryId,
      receivableId: this.props.receivableId,
      payableId: this.props.payableId,
      direction: oppositeDirection,
      amount: this.props.amount,
      description: `Estorno: ${reason.trim() || this.props.description}`,
      reversedTransactionId: this.props.id,
    };
  }
}

import { Money } from './Money.ts';

export type PayableStatus = 'planned' | 'partial' | 'paid' | 'cancelled';

export interface PayableProps {
  id: number;
  vendorName: string;
  projectId: number | null;
  categoryId: number | null;
  description: string;
  expected: Money;
  paid: Money;
  dueDate: string;
  status: PayableStatus;
}

export class Payable {
  private props: PayableProps;

  private constructor(props: PayableProps) {
    this.props = props;
  }

  public static rehydrate(props: PayableProps): Payable {
    return new Payable({ ...props });
  }

  public get id(): number {
    return this.props.id;
  }

  public get categoryId(): number | null {
    return this.props.categoryId;
  }

  public get description(): string {
    return this.props.description;
  }

  public get expected(): Money {
    return this.props.expected;
  }

  public get paid(): Money {
    return this.props.paid;
  }

  public get status(): PayableStatus {
    return this.props.status;
  }

  public settle(payment: Money): void {
    if (this.props.status === 'cancelled') {
      throw new Error('Cannot settle a cancelled payable.');
    }
    if (this.props.status === 'paid') {
      throw new Error('Payable is already fully paid.');
    }
    if (!payment.isPositive()) {
      throw new Error('Settlement amount must be positive.');
    }
    const nextPaid = this.props.paid.add(payment);
    if (nextPaid.isGreaterThan(this.props.expected)) {
      throw new Error('Settlement exceeds remaining payable balance.');
    }
    this.props.paid = nextPaid;
    this.props.status = nextPaid.cents >= this.props.expected.cents ? 'paid' : 'partial';
  }

  public applyReversal(reversedAmount: Money): void {
    const nextCents = Math.max(0, this.props.paid.subtract(reversedAmount).cents);
    this.props.paid = Money.fromCents(nextCents, this.props.expected.currency);
    if (nextCents === 0) {
      this.props.status = 'planned';
    } else if (nextCents >= this.props.expected.cents) {
      this.props.status = 'paid';
    } else {
      this.props.status = 'partial';
    }
  }
}

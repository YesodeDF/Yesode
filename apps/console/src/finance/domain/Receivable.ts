import { Money } from './Money.ts';

export type ReceivableStatus = 'planned' | 'invoiced' | 'partial' | 'paid' | 'cancelled';

export interface ReceivableProps {
  id: number;
  companyId: number;
  projectId: number | null;
  categoryId: number | null;
  description: string;
  expected: Money;
  received: Money;
  dueDate: string;
  status: ReceivableStatus;
  invoiceRef: string | null;
}

export class Receivable {
  private props: ReceivableProps;

  private constructor(props: ReceivableProps) {
    this.props = props;
  }

  public static rehydrate(props: ReceivableProps): Receivable {
    return new Receivable({ ...props });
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

  public get received(): Money {
    return this.props.received;
  }

  public get remaining(): Money {
    const diff = this.props.expected.subtract(this.props.received);
    return diff.cents < 0 ? Money.zero(this.props.expected.currency) : diff;
  }

  public get status(): ReceivableStatus {
    return this.props.status;
  }

  public settle(payment: Money): void {
    if (this.props.status === 'cancelled') {
      throw new Error('Cannot settle a cancelled receivable.');
    }
    if (this.props.status === 'paid') {
      throw new Error('Receivable is already fully paid.');
    }
    if (!payment.isPositive()) {
      throw new Error('Settlement amount must be positive.');
    }
    const nextReceived = this.props.received.add(payment);
    if (nextReceived.isGreaterThan(this.props.expected)) {
      throw new Error('Settlement exceeds remaining receivable balance.');
    }
    this.props.received = nextReceived;
    this.props.status = nextReceived.cents >= this.props.expected.cents ? 'paid' : 'partial';
  }

  public applyReversal(reversedAmount: Money): void {
    const nextCents = Math.max(0, this.props.received.subtract(reversedAmount).cents);
    this.props.received = Money.fromCents(nextCents, this.props.expected.currency);
    if (nextCents === 0) {
      this.props.status = this.props.invoiceRef ? 'invoiced' : 'planned';
    } else if (nextCents >= this.props.expected.cents) {
      this.props.status = 'paid';
    } else {
      this.props.status = 'partial';
    }
  }

  public cancel(): void {
    if (this.props.status === 'paid' || this.props.received.isPositive()) {
      throw new Error('Cannot cancel a receivable with recorded settlements.');
    }
    this.props.status = 'cancelled';
  }
}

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

export class Money {
  public readonly cents: number;
  public readonly currency: string;

  private constructor(cents: number, currency: string) {
    if (!Number.isInteger(cents)) {
      throw new Error(`Money cents must be an integer: ${cents}`);
    }
    const cleanCurrency = currency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(cleanCurrency)) {
      throw new Error(`Invalid ISO currency code: ${currency}`);
    }
    this.cents = cents;
    this.currency = cleanCurrency;
  }

  public static fromCents(cents: number, currency = 'BRL'): Money {
    return new Money(Math.trunc(cents), currency);
  }

  public static fromDecimal(amount: string | number, currency = 'BRL'): Money {
    return new Money(toCents(amount), currency);
  }

  public static zero(currency = 'BRL'): Money {
    return new Money(0, currency);
  }

  public isPositive(): boolean {
    return this.cents > 0;
  }

  public isZero(): boolean {
    return this.cents === 0;
  }

  private assertSameCurrency(other: Money): void {
    if (this.currency !== other.currency) {
      throw new Error(`Currency mismatch: expected ${this.currency}, got ${other.currency}`);
    }
  }

  public add(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.cents + other.cents, this.currency);
  }

  public subtract(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.cents - other.cents, this.currency);
  }

  public isGreaterThan(other: Money): boolean {
    this.assertSameCurrency(other);
    return this.cents > other.cents;
  }

  public toDecimalString(): string {
    return fromCents(this.cents);
  }
}

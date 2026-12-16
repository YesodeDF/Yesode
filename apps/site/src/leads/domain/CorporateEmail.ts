import { DomainError } from './LeadErrors.ts';

export const BLOCKED_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'hotmail.com',
  'outlook.com',
  'yahoo.com',
  'yahoo.com.br',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'proton.me',
  'protonmail.com',
  'bol.com.br',
  'uol.com.br',
  'terra.com.br',
  'ig.com.br',
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export class CorporateEmail {
  private readonly _value: string;

  private constructor(value: string) {
    this._value = value;
  }

  public static create(raw: string): CorporateEmail {
    const trimmed = (raw || '').trim().toLowerCase();
    if (!trimmed) {
      throw new DomainError('email', 'validation_email_required', 'Email is required.');
    }
    if (trimmed.length > 180 || !EMAIL_RE.test(trimmed)) {
      throw new DomainError('email', 'validation_email_invalid', 'Invalid email format.');
    }
    return new CorporateEmail(trimmed);
  }

  public get value(): string {
    return this._value;
  }

  public get domain(): string {
    return this._value.split('@')[1];
  }
}

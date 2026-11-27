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
      throw new DomainError('email', 'validation_email_required', 'Corporate email is required.');
    }
    if (!EMAIL_RE.test(trimmed)) {
      throw new DomainError('email', 'validation_email_invalid', 'Invalid email format.');
    }
    const domain = trimmed.split('@')[1];
    if (BLOCKED_EMAIL_DOMAINS.has(domain)) {
      throw new DomainError(
        'email',
        'validation_email_personal',
        'Please use a corporate email address (not a personal provider).'
      );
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

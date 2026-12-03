export type LeadField = 'name' | 'email' | 'company';

export type LeadValidationErrorCode =
  | 'validation_name_required'
  | 'validation_name_short'
  | 'validation_email_required'
  | 'validation_email_invalid'
  | 'validation_email_personal'
  | 'validation_company_required'
  | 'validation_company_short';

export class DomainError extends Error {
  public readonly field: LeadField;
  public readonly code: LeadValidationErrorCode;

  constructor(field: LeadField, code: LeadValidationErrorCode, message: string) {
    super(message);
    this.name = this.constructor.name;
    this.field = field;
    this.code = code;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

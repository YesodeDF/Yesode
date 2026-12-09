import type { ConsoleLang } from '@/i18n/consoleLocale';

const VALIDATION_MESSAGES: Record<
  ConsoleLang,
  {
    requiredText: (label: string) => string;
    requiredSelect: (label: string) => string;
    requiredDate: (label: string) => string;
    invalidEmail: string;
    requiredEmail: string;
    invalidPhone: string;
    requiredPhone: string;
    invalidUrl: string;
    requiredUrl: string;
    invalidNumber: (label: string, allowZero: boolean) => string;
    summaryTitle: string;
  }
> = {
  pt: {
    requiredText: (label) => `Informe ${label}.`,
    requiredSelect: (label) => `Selecione ${label}.`,
    requiredDate: (label) => `Informe ${label}.`,
    invalidEmail: 'Informe um e-mail válido (ex: nome@empresa.com).',
    requiredEmail: 'Informe o e-mail.',
    invalidPhone: 'Informe um telefone válido com DDD (10 ou 11 dígitos).',
    requiredPhone: 'Informe o telefone.',
    invalidUrl: 'Informe uma URL válida iniciando com https:// ou http://.',
    requiredUrl: 'Informe a URL.',
    invalidNumber: (label, allowZero) =>
      allowZero
        ? `${label} deve ser um número maior ou igual a zero.`
        : `${label} deve ser um número maior que zero.`,
    summaryTitle: 'Verifique os campos obrigatórios',
  },
  en: {
    requiredText: (label) => `Please enter ${label}.`,
    requiredSelect: (label) => `Please select ${label}.`,
    requiredDate: (label) => `Please enter ${label}.`,
    invalidEmail: 'Please enter a valid email address (e.g. name@company.com).',
    requiredEmail: 'Please enter an email address.',
    invalidPhone: 'Please enter a valid phone number with area code (10 or 11 digits).',
    requiredPhone: 'Please enter a phone number.',
    invalidUrl: 'Please enter a valid URL starting with https:// or http://.',
    requiredUrl: 'Please enter a URL.',
    invalidNumber: (label, allowZero) =>
      allowZero
        ? `${label} must be zero or greater.`
        : `${label} must be greater than zero.`,
    summaryTitle: 'Please check the required fields',
  },
  es: {
    requiredText: (label) => `Ingresa ${label}.`,
    requiredSelect: (label) => `Selecciona ${label}.`,
    requiredDate: (label) => `Ingresa ${label}.`,
    invalidEmail: 'Ingresa un correo válido (ej: nombre@empresa.com).',
    requiredEmail: 'Ingresa el correo electrónico.',
    invalidPhone: 'Ingresa un teléfono válido con código de área (10 u 11 dígitos).',
    requiredPhone: 'Ingresa el teléfono.',
    invalidUrl: 'Ingresa una URL válida que comience con https:// o http://.',
    requiredUrl: 'Ingresa la URL.',
    invalidNumber: (label, allowZero) =>
      allowZero
        ? `${label} debe ser mayor o igual a cero.`
        : `${label} debe ser mayor que cero.`,
    summaryTitle: 'Revisa los campos obligatorios',
  },
};

export function getValidationSummaryTitle(lang: ConsoleLang): string {
  return VALIDATION_MESSAGES[lang].summaryTitle;
}

export function validateRequiredText(
  value: string,
  fieldLabel: string,
  lang: ConsoleLang = 'pt',
): string | null {
  if (!value.trim()) {
    return VALIDATION_MESSAGES[lang].requiredText(fieldLabel);
  }
  return null;
}

export function validateRequiredSelect(
  value: string,
  fieldLabel: string,
  lang: ConsoleLang = 'pt',
): string | null {
  if (!String(value || '').trim()) {
    return VALIDATION_MESSAGES[lang].requiredSelect(fieldLabel);
  }
  return null;
}

export function validateRequiredDate(
  value: string,
  fieldLabel: string,
  lang: ConsoleLang = 'pt',
): string | null {
  if (!value.trim()) {
    return VALIDATION_MESSAGES[lang].requiredDate(fieldLabel);
  }
  return null;
}

export function validateEmail(
  value: string,
  lang: ConsoleLang = 'pt',
  required = true,
): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return required ? VALIDATION_MESSAGES[lang].requiredEmail : null;
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(trimmed)) {
    return VALIDATION_MESSAGES[lang].invalidEmail;
  }
  return null;
}

export function validatePhone(
  value: string,
  lang: ConsoleLang = 'pt',
  required = false,
): string | null {
  const digits = value.replace(/\D/g, '');
  if (!digits) {
    return required ? VALIDATION_MESSAGES[lang].requiredPhone : null;
  }
  if (digits.length < 10 || digits.length > 11) {
    return VALIDATION_MESSAGES[lang].invalidPhone;
  }
  return null;
}

export function validateUrl(
  value: string,
  lang: ConsoleLang = 'pt',
  required = true,
): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return required ? VALIDATION_MESSAGES[lang].requiredUrl : null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return VALIDATION_MESSAGES[lang].invalidUrl;
    }
    return null;
  } catch {
    return VALIDATION_MESSAGES[lang].invalidUrl;
  }
}

export function validatePositiveNumber(
  value: string,
  fieldLabel: string,
  lang: ConsoleLang = 'pt',
  allowZero = false,
): string | null {
  const raw = value.trim();
  const normalized = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw;
  if (!normalized) {
    return VALIDATION_MESSAGES[lang].invalidNumber(fieldLabel, allowZero);
  }
  const num = Number(normalized);
  if (!Number.isFinite(num) || (allowZero ? num < 0 : num <= 0)) {
    return VALIDATION_MESSAGES[lang].invalidNumber(fieldLabel, allowZero);
  }
  return null;
}

export function resolveInitialSelectValue<T extends { id: number | string }>(
  currentValue: string,
  items: T[],
): string {
  if (items.length === 0) return '';
  if (currentValue && items.some((item) => String(item.id) === String(currentValue))) {
    return String(currentValue);
  }
  return String(items[0].id);
}

export function hasValidationErrors(
  errors: Record<string, string | null | undefined>,
): boolean {
  return Object.values(errors).some((err) => Boolean(err));
}

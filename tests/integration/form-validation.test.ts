import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveInitialSelectValue,
  validateEmail,
  validatePhone,
  validatePositiveNumber,
  validateRequiredSelect,
  validateRequiredText,
  validateUrl,
} from '../../apps/console/src/presentation/forms/formValidation.ts';
import {
  maskCurrencyBrl,
  maskDigitsOnly,
  maskPhoneBr,
  parseCurrencyBrlToDecimal,
  sanitizeDomainInput,
} from '../../apps/console/src/presentation/forms/formMasks.ts';

test('Form Validation: resolveInitialSelectValue auto-selects first item when empty or stale', () => {
  const companies = [
    { id: 12, name: 'Moven' },
    { id: 15, name: 'See You' },
  ];
  assert.equal(resolveInitialSelectValue('', companies), '12');
  assert.equal(resolveInitialSelectValue('999', companies), '12');
  assert.equal(resolveInitialSelectValue('15', companies), '15');
  assert.equal(resolveInitialSelectValue('', []), '');
});

test('Form Validation: returns localized messages for pt, en, and es', () => {
  assert.equal(validateRequiredText('   ', 'o nome do projeto', 'pt'), 'Informe o nome do projeto.');
  assert.equal(validateRequiredText('', 'project name', 'en'), 'Please enter project name.');
  assert.equal(validateRequiredText('', 'el nombre del proyecto', 'es'), 'Ingresa el nombre del proyecto.');

  assert.equal(validateRequiredSelect('', 'o cliente/empresa', 'pt'), 'Selecione o cliente/empresa.');
  assert.equal(validateRequiredSelect('12', 'o cliente/empresa', 'pt'), null);

  assert.match(validateEmail('invalido', 'pt') || '', /e-mail válido/i);
  assert.match(validateEmail('invalid', 'en') || '', /valid email/i);
  assert.match(validateEmail('invalido', 'es') || '', /correo válido/i);
  assert.equal(validateEmail('', 'pt', false), null);
  assert.equal(validateEmail('contato@yesode.com', 'pt'), null);

  assert.match(validateUrl('ftp://site.com', 'pt') || '', /https:\/\//i);
  assert.equal(validateUrl('https://yesode.com', 'pt'), null);

  assert.match(validatePositiveNumber('0', 'O valor', 'pt', false) || '', /maior que zero/i);
  assert.equal(validatePositiveNumber('0', 'O valor', 'pt', true), null);
  assert.equal(validatePositiveNumber('150.50', 'O valor', 'pt', false), null);
  assert.equal(validatePositiveNumber('1.250,00', 'O valor', 'pt', false), null);

  assert.match(validatePhone('11999', 'pt', false) || '', /10 ou 11 dígitos/);
  assert.match(validatePhone('', 'en', true) || '', /phone number/i);
  assert.equal(validatePhone('(11) 99999-8888', 'pt', true), null);
});

test('Form Masks: blocks letters in phone, formats BRL currency, and sanitizes domains', () => {
  assert.equal(maskPhoneBr('abc11def999998888xyz'), '(11) 99999-8888');
  assert.equal(maskPhoneBr('1133334444'), '(11) 3333-4444');
  assert.equal(maskPhoneBr('abcdef'), '');

  assert.equal(maskDigitsOnly('a1b2c3d4e5f6g7', 6), '123456');

  assert.equal(maskCurrencyBrl('125000abc'), '1.250,00');
  assert.equal(parseCurrencyBrlToDecimal('1.250,00'), '1250.00');
  assert.equal(parseCurrencyBrlToDecimal('99,50'), '99.50');

  assert.equal(sanitizeDomainInput('  HTTPS://Yesode.com/sobre  '), 'yesode.com');
});

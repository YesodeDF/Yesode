import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveInitialSelectValue,
  validateEmail,
  validatePositiveNumber,
  validateRequiredSelect,
  validateRequiredText,
  validateUrl,
} from '../../apps/console/src/presentation/forms/formValidation.ts';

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
});

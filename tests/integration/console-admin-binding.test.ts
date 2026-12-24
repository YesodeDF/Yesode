import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAdminBinding } from '../../apps/console/src/auth/bff/AdminBinding.ts';

const first = { issuer: 'https://admin.example', subject: 'abc', adminId: 71 };
const second = { ...first, subject: 'def', adminId: 82 };
const config = JSON.stringify([first, second]);

test('issuer and subject select distinct existing admin IDs', () => {
  assert.equal(resolveAdminBinding(first.issuer, 'abc', config), 71);
  assert.equal(resolveAdminBinding(first.issuer, 'def', config), 82);
  assert.equal(resolveAdminBinding('https://customer.example', 'abc', config), null);
  assert.equal(resolveAdminBinding(first.issuer, 'unknown', config), null);
});

test('missing, malformed and ambiguous bindings fail closed', () => {
  for (const value of ['', '{', '{}', 'null', '[null]', JSON.stringify([first, first]),
    JSON.stringify([first, { ...second, adminId: 71 }]),
    JSON.stringify([first, { ...first, adminId: 82 }]),
    JSON.stringify([{ ...first, adminId: 0 }])]) {
    assert.equal(resolveAdminBinding(first.issuer, 'abc', value), null);
  }
});

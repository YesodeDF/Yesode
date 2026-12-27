import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ensureAddress, fileMessage, pilotAllowed } from '../../apps/mail/src/mailbox';
import { APP_SURFACES } from '../../packages/shared/src/app-surface';

test('Mail fixtures require development on loopback and never run on the canonical host', () => {
  assert.equal(APP_SURFACES.mail.visibility, 'private');
  assert.equal(pilotAllowed('localhost', true), true);
  for (const host of [APP_SURFACES.mail.canonicalHost, 'localhost.example', 'console.yesode.com']) {
    assert.equal(pilotAllowed(host, true), false);
  }
  assert.equal(pilotAllowed('127.0.0.1', false), false);
});

test('Mail refuses header injection and ambiguous recipients', () => {
  assert.equal(ensureAddress('Ana@EXAMPLE.invalid'), 'ana@example.invalid');
  for (const bad of ['ana@example.invalid\r\n', 'ana@x@y.net', 'a@b.com,c@d.com', 'a@.com', 'a..b@c.com']) {
    assert.equal(ensureAddress(bad), null);
  }
});

test('Saving or sending the same draft replaces the existing item', () => {
  const item = {
    id: '1',
    name: 'A',
    address: 'a@b.net',
    time: '10:40',
    subject: 'Test',
    body: 'Message',
    unread: false,
    folder: 'drafts' as const,
  };
  const drafts = fileMessage([item], { ...item, body: 'Second' });
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].body, 'Second');
  const sent = fileMessage(drafts, { ...drafts[0], folder: 'sent' });
  assert.deepEqual(fileMessage(sent, sent[0]), sent);
  assert.equal(sent[0].folder, 'sent');
});

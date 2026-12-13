import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Base64Codec,
  RegexEvaluator,
  UuidGenerator,
  validateQrPayload,
} from '../../apps/labs/src/developer-tools/domain/DeveloperToolsDomain.ts';

test('Base64Codec handles UTF-8, URL-safe encoding, and rejects malformed Base64', () => {
  const sample = 'Yesode Engenharia — São Paulo 🚀';
  const std = Base64Codec.encode(sample, false);
  assert.equal(Base64Codec.decode(std), sample);

  const urlSafe = Base64Codec.encode('{"alg":"HS256","sub":"123+45/67="}', true);
  assert.equal(urlSafe.includes('+'), false);
  assert.equal(urlSafe.includes('/'), false);
  assert.equal(urlSafe.includes('='), false);
  assert.equal(Base64Codec.decode(urlSafe), '{"alg":"HS256","sub":"123+45/67="}');

  assert.throws(() => Base64Codec.decode('!!!not-base64!!!'), /Invalid Base64/);
});

test('UuidGenerator creates valid UUID v4, hex-32, and token-base64url batches within bounds', () => {
  const uuids = UuidGenerator.generateBatch(5, 'uuid-v4');
  assert.equal(uuids.length, 5);
  assert.equal(new Set(uuids).size, 5);
  for (const id of uuids) {
    assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  }

  const hex = UuidGenerator.generateBatch(2, 'hex-32');
  assert.match(hex[0], /^[0-9a-f]{32}$/);

  const tokens = UuidGenerator.generateBatch(2, 'token-base64url');
  assert.match(tokens[0], /^[A-Za-z0-9_-]{32}$/);

  assert.throws(() => UuidGenerator.generateBatch(0, 'uuid-v4'));
  assert.throws(() => UuidGenerator.generateBatch(101, 'uuid-v4'));
});

test('validateQrPayload enforces non-empty payload and 2048 char limit', () => {
  assert.throws(() => validateQrPayload('   ', 256, 'M'));
  assert.throws(() => validateQrPayload('a'.repeat(2049), 256, 'M'));
  const ok = validateQrPayload('https://yesode.com', 320, 'H');
  assert.deepEqual(ok, { text: 'https://yesode.com', size: 320, ecLevel: 'H' });
});

test('RegexEvaluator matches capture groups and blocks nested-quantifier ReDoS patterns', () => {
  const res = RegexEvaluator.evaluate('([a-z]+)@([a-z]+\\.com)', 'gi', 'a@yesode.com b@labs.com');
  assert.equal(res.matches.length, 2);
  assert.deepEqual(res.matches[0].groups, ['a', 'yesode.com']);

  assert.throws(() => RegexEvaluator.evaluate('(a+)+$', 'g', 'aaaaaaaaaaaaaaaaX'), /ReDoS/);
  assert.throws(() => RegexEvaluator.evaluate('a', 'g', 'a'.repeat(50_001)), /50000/);
});

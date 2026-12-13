import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JsonDocument } from '../../apps/labs/src/json-formatter/domain/JsonDocument.ts';

test('JSON formatting preserves numeric literals, strings, duplicate keys and empty containers', () => {
  const source = '{"id":9007199254740993, "id":1e-9, "name":"a \\" b", "items":[],"object":{}}';
  const document = JsonDocument.create(source);
  assert.equal(document.minify(), '{"id":9007199254740993,"id":1e-9,"name":"a \\" b","items":[],"object":{}}');
  assert.equal(JsonDocument.create(document.format()).minify(), document.minify());
});

test('invalid JSON is rejected instead of silently repaired', () => {
  assert.throws(() => JsonDocument.create('{"a":1,}'));
  assert.throws(() => JsonDocument.create(''));
  assert.throws(() => JsonDocument.create(' '.repeat(1000001)));
});

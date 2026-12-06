import { test } from 'node:test';
import assert from 'node:assert/strict';
import { structuredCall, AIError } from '../lib/openai.js';

const call = () =>
  structuredCall({ system: 's', user: 'u', schemaName: 'x', schema: { type: 'object' } });

test('missing key gives a clear 503', async () => {
  delete process.env.OPENAI_API_KEY;
  await assert.rejects(call, (e) => e instanceof AIError && e.status === 503);
});

test('sends a strict json_schema request and parses the answer', async () => {
  process.env.OPENAI_API_KEY = 'test-key';
  let sent;
  globalThis.fetch = async (url, opts) => {
    sent = { url, body: JSON.parse(opts.body), auth: opts.headers.Authorization };
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }), { status: 200 });
  };
  const out = await call();
  assert.deepEqual(out, { ok: true });
  assert.equal(sent.url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(sent.auth, 'Bearer test-key');
  assert.equal(sent.body.response_format.type, 'json_schema');
  assert.equal(sent.body.response_format.json_schema.strict, true);
});

test('rate limit from OpenAI becomes a friendly 429', async () => {
  process.env.OPENAI_API_KEY = 'test-key';
  globalThis.fetch = async () => new Response(JSON.stringify({ error: { message: 'slow down' } }), { status: 429 });
  await assert.rejects(call, (e) => e.status === 429 && /Too many/.test(e.message));
});

test('unreadable content becomes a 502', async () => {
  process.env.OPENAI_API_KEY = 'test-key';
  globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: 'not json' } }] }), { status: 200 });
  await assert.rejects(call, (e) => e.status === 502);
});

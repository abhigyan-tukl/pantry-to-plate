import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { structuredCall, AIError, providerConfig, parseJSON } from '../lib/openai.js';

const call = () =>
  structuredCall({ system: 's', user: 'u', schemaName: 'x', schema: { type: 'object' } });

beforeEach(() => {
  for (const k of ['AI_PROVIDER', 'AI_API_KEY', 'AI_MODEL', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'GROQ_API_KEY']) delete process.env[k];
});

test('missing key gives a clear 503', async () => {
  await assert.rejects(call, (e) => e instanceof AIError && e.status === 503);
});

test('defaults to Gemini through its OpenAI-compatible endpoint', async () => {
  process.env.AI_API_KEY = 'g-key';
  let sent;
  globalThis.fetch = async (url, opts) => {
    sent = { url, body: JSON.parse(opts.body), auth: opts.headers.Authorization };
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }), { status: 200 });
  };
  assert.deepEqual(await call(), { ok: true });
  assert.equal(sent.url, 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
  assert.equal(sent.auth, 'Bearer g-key');
  assert.equal(sent.body.model, 'gemini-3.6-flash');
  assert.equal(sent.body.response_format.type, 'json_schema');
});

test('switches to OpenAI and honours AI_MODEL', () => {
  process.env.AI_PROVIDER = 'openai';
  process.env.OPENAI_API_KEY = 'o-key';
  process.env.AI_MODEL = 'some-model';
  const cfg = providerConfig();
  assert.equal(cfg.url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(cfg.key, 'o-key');
  assert.equal(cfg.model, 'some-model');
  assert.deepEqual(cfg.extra, {});
});

test('rate limit becomes a friendly 429, bad key a clear message', async () => {
  process.env.AI_API_KEY = 'k';
  globalThis.fetch = async () => new Response(JSON.stringify({ error: { message: 'slow down' } }), { status: 429 });
  await assert.rejects(call, (e) => e.status === 429 && /Too many/.test(e.message));
  globalThis.fetch = async () => new Response('{}', { status: 401 });
  await assert.rejects(call, (e) => /API key/.test(e.message));
});

test('parseJSON accepts fenced JSON and rejects garbage', () => {
  assert.deepEqual(parseJSON('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseJSON('Here you go: {"a":2}'), { a: 2 });
  assert.throws(() => parseJSON('not json'), (e) => e.status === 502);
});

test('a busy model falls back to the second Gemini model', async () => {
  process.env.AI_API_KEY = 'k';
  const models = [];
  globalThis.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body);
    models.push(body.model);
    if (models.length === 1) return new Response(JSON.stringify({ error: { message: 'high demand' } }), { status: 503 });
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":1}' } }] }), { status: 200 });
  };
  assert.deepEqual(await call(), { ok: 1 });
  assert.deepEqual(models, ['gemini-3.6-flash', 'gemini-3.1-flash-lite']);
});

test('an unsupported thinking level is retried without it', async () => {
  process.env.AI_API_KEY = 'k';
  const bodies = [];
  globalThis.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body);
    bodies.push(body);
    if (bodies.length === 1) return new Response(JSON.stringify({ error: { message: 'Thinking level LOW is not supported' } }), { status: 400 });
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":2}' } }] }), { status: 200 });
  };
  assert.deepEqual(await call(), { ok: 2 });
  assert.equal(bodies[0].reasoning_effort, 'low');
  assert.equal(bodies[1].reasoning_effort, undefined);
});

test('a bad key is not retried on another model', async () => {
  process.env.AI_API_KEY = 'k';
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response('{}', { status: 401 }); };
  await assert.rejects(call, (e) => /API key/.test(e.message));
  assert.equal(calls, 1);
});

test('fast tasks try the lighter model first', async () => {
  process.env.AI_API_KEY = 'k';
  let model;
  globalThis.fetch = async (url, opts) => {
    model = JSON.parse(opts.body).model;
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":3}' } }] }), { status: 200 });
  };
  await structuredCall({ system: 's', user: 'u', schemaName: 'x', schema: {}, fast: true });
  assert.equal(model, 'gemini-3.1-flash-lite');
});

test('with GROQ_API_KEY, Groq goes first and Gemini is the backup', async () => {
  process.env.AI_API_KEY = 'g';
  process.env.GROQ_API_KEY = 'q';
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body);
    calls.push({ url, model: body.model, format: body.response_format.type, auth: opts.headers.Authorization });
    if (calls.length === 1) return new Response(JSON.stringify({ error: { message: 'Failed to generate JSON' } }), { status: 400 });
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":4}' } }] }), { status: 200 });
  };
  assert.deepEqual(await call(), { ok: 4 });
  assert.equal(calls[0].url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(calls[0].auth, 'Bearer q');
  assert.equal(calls[0].format, 'json_object');
  assert.equal(calls[1].model, 'openai/gpt-oss-20b');
});

test('only Groq configured still works', async () => {
  process.env.GROQ_API_KEY = 'q';
  globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":5}' } }] }), { status: 200 });
  assert.deepEqual(await call(), { ok: 5 });
});

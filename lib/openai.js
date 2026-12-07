// Minimal AI client: one structured-output call to any OpenAI-compatible
// chat endpoint. Pick the provider with AI_PROVIDER (gemini, openai or groq).

export class AIError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

const PROVIDERS = {
  gemini: {
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    // 3.6 Flash gives good recipes on the free tier; Flash-Lite is the faster backup.
    model: 'gemini-3.6-flash',
    fallbackModel: 'gemini-3.1-flash-lite',
    keyNames: ['AI_API_KEY', 'GEMINI_API_KEY'],
    extra: { reasoning_effort: 'low' },
  },
  openai: {
    url: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
    fallbackModel: '',
    keyNames: ['AI_API_KEY', 'OPENAI_API_KEY'],
    extra: {},
  },
  groq: {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'openai/gpt-oss-120b',
    fallbackModel: '',
    keyNames: ['AI_API_KEY', 'GROQ_API_KEY'],
    extra: {},
  },
};

export function providerConfig() {
  const name = (process.env.AI_PROVIDER || 'gemini').toLowerCase().trim();
  const preset = PROVIDERS[name] || PROVIDERS.gemini;
  const key = preset.keyNames.map((k) => process.env[k]).find(Boolean) || '';
  return {
    name: PROVIDERS[name] ? name : 'gemini',
    url: preset.url,
    model: process.env.AI_MODEL || preset.model,
    fallbackModel: process.env.AI_FALLBACK_MODEL ?? preset.fallbackModel,
    key,
    extra: preset.extra,
  };
}

export function hasKey() {
  return plan().length > 0;
}

// Errors worth one more try on another model: busy, rate-limited, slow or unknown model.
const RETRYABLE = new Set([404, 408, 429, 500, 502, 503, 504]);

// The order of models to try. A second provider (Groq) joins as an automatic
// backup when GROQ_API_KEY is set, so a busy free tier doesn't leave people waiting.
// The order of models to try. With GROQ_API_KEY set, Groq goes first (it answers
// in about a second), and Gemini becomes the backup; Gemini's free tier is often busy.
export function plan({ fast = false } = {}) {
  const cfg = providerConfig();
  const main = (model) => ({ ...cfg, model, jsonMode: 'schema' });
  const steps = [];
  const groqKey = process.env.GROQ_API_KEY;
  if (groqKey && cfg.name !== 'groq') {
    const groq = (model) => ({
      name: 'groq',
      url: PROVIDERS.groq.url,
      key: groqKey,
      model,
      extra: { reasoning_effort: 'low' },
      jsonMode: 'object',
    });
    // Groq sometimes garbles its JSON; a second Groq model is a faster retry than Gemini.
    steps.push(groq(process.env.GROQ_MODEL || PROVIDERS.groq.model));
    steps.push(groq(process.env.GROQ_FALLBACK_MODEL || 'openai/gpt-oss-20b'));
  }
  const first = fast ? cfg.fallbackModel || cfg.model : cfg.model;
  const second = fast ? cfg.model : cfg.fallbackModel;
  if (cfg.key && first) steps.push(main(first));
  if (cfg.key && second && second !== first) steps.push(main(second));
  return steps;
}

export async function structuredCall({ system, user, schemaName, schema, temperature = 0.7, timeoutMs = 25000, fast = false }) {
  const steps = plan({ fast });
  if (steps.length === 0) throw new AIError('The recipe service is not set up yet (missing AI_API_KEY).', 503);

  const started = Date.now();
  let lastError;

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const isLast = i === steps.length - 1;
    const remaining = timeoutMs - (Date.now() - started);
    if (remaining < 3000) break;
    // Earlier steps get part of the time left, so a busy model leaves room for the next.
    const budget = isLast ? remaining : Math.round(remaining * (steps.length - i > 2 ? 0.4 : 0.5));
    const t0 = Date.now();
    try {
      const out = await attempt(step, step.model, { system, user, schemaName, schema, temperature, timeoutMs: budget });
      console.log(`AI ok: ${schemaName} via ${step.name}/${step.model} in ${Date.now() - t0} ms`);
      return out;
    } catch (err) {
      lastError = err;
      const retryable = err.timedOut || RETRYABLE.has(err.httpStatus) || err.badAnswer;
      if (!retryable || isLast) break;
      console.error(`Retrying with ${steps[i + 1].name}/${steps[i + 1].model} after: ${err.message}`);
    }
  }
  throw lastError || new AIError('The recipe service took too long. Please try again.', 504);
}

async function attempt(cfg, model, { system, user, schemaName, schema, temperature, timeoutMs }, withExtra = true) {
  let res;
  try {
    res = await fetch(cfg.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.key}`,
      },
      body: JSON.stringify({
        model,
        temperature,
        messages: [
          {
            role: 'system',
            content:
              cfg.jsonMode === 'object'
                ? `${system}\n\nReply with only a JSON object that matches this JSON schema:\n${JSON.stringify(schema)}`
                : system,
          },
          { role: 'user', content: user },
        ],
        response_format:
          cfg.jsonMode === 'object'
            ? { type: 'json_object' }
            : { type: 'json_schema', json_schema: { name: schemaName, strict: true, schema } },
        ...(withExtra ? cfg.extra : {}),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
    const e = new AIError(timedOut ? 'The recipe service took too long. Please try again.' : 'Could not reach the recipe service.', 504);
    e.timedOut = true;
    throw e;
  }

  if (!res.ok) {
    let detail = '';
    try {
      const body = await res.json();
      detail = body?.error?.message || JSON.stringify(body).slice(0, 300);
    } catch {}
    console.error(`AI error from ${cfg.name} (${model})`, res.status, detail);
    // A model that rejects the reasoning setting: try once more without it.
    if (res.status === 400 && withExtra && Object.keys(cfg.extra).length && /think|reason/i.test(detail)) {
      return attempt(cfg, model, { system, user, schemaName, schema, temperature, timeoutMs }, false);
    }
    let e;
    if (res.status === 400 && /json|generat/i.test(detail)) {
      e = new AIError('The recipe service sent an unreadable answer. Please try again.', 502);
      e.badAnswer = true;
      e.httpStatus = 400;
      throw e;
    }
    if (res.status === 429) e = new AIError('Too many requests right now. Please try again in a minute.', 429);
    else if (res.status === 401 || res.status === 403) e = new AIError('The recipe service rejected the API key. Check AI_API_KEY in Vercel.', 502);
    else if (res.status === 404) e = new AIError('The AI model was not found. Check AI_MODEL in Vercel.', 502);
    else if (res.status === 503) e = new AIError('The recipe service is busy right now. Please try again in a moment.', 503);
    else e = new AIError('The recipe service returned an error. Please try again.', 502);
    e.httpStatus = res.status;
    throw e;
  }

  const data = await res.json();
  const choice = data?.choices?.[0];
  if (choice?.message?.refusal) throw new AIError('The recipe service could not answer that request.', 422);
  try {
    return parseJSON(choice?.message?.content);
  } catch (err) {
    err.badAnswer = true;
    throw err;
  }
}

// Some providers wrap JSON in ```json fences; accept that too.
export function parseJSON(content) {
  if (typeof content !== 'string') throw new AIError('The recipe service sent an empty answer. Please try again.', 502);
  const trimmed = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {}
    }
    throw new AIError('The recipe service sent an unreadable answer. Please try again.', 502);
  }
}

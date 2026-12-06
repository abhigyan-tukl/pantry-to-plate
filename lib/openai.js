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
    model: 'gemini-3.8-flash',
    keyNames: ['AI_API_KEY', 'GEMINI_API_KEY'],
    extra: { reasoning_effort: 'minimal' },
  },
  openai: {
    url: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
    keyNames: ['AI_API_KEY', 'OPENAI_API_KEY'],
    extra: {},
  },
  groq: {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'openai/gpt-oss-120b',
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
    key,
    extra: preset.extra,
  };
}

export function hasKey() {
  return Boolean(providerConfig().key);
}

export async function structuredCall({ system, user, schemaName, schema, temperature = 0.7, timeoutMs = 25000 }) {
  const cfg = providerConfig();
  if (!cfg.key) throw new AIError('The recipe service is not set up yet (missing AI_API_KEY).', 503);

  let res;
  try {
    res = await fetch(cfg.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.key}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: { name: schemaName, strict: true, schema },
        },
        ...cfg.extra,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
    throw new AIError(timedOut ? 'The recipe service took too long. Please try again.' : 'Could not reach the recipe service.', 504);
  }

  if (!res.ok) {
    let detail = '';
    try {
      const body = await res.json();
      detail = body?.error?.message || JSON.stringify(body).slice(0, 300);
    } catch {}
    console.error(`AI error from ${cfg.name} (${cfg.model})`, res.status, detail);
    if (res.status === 429) throw new AIError('Too many requests right now. Please try again in a minute.', 429);
    if (res.status === 401 || res.status === 403) throw new AIError('The recipe service rejected the API key. Check AI_API_KEY in Vercel.', 502);
    if (res.status === 404) throw new AIError('The AI model was not found. Check AI_MODEL in Vercel.', 502);
    throw new AIError('The recipe service returned an error. Please try again.', 502);
  }

  const data = await res.json();
  const choice = data?.choices?.[0];
  if (choice?.message?.refusal) throw new AIError('The recipe service could not answer that request.', 422);
  return parseJSON(choice?.message?.content);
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

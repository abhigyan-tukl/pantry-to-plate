// Minimal OpenAI client: one structured-output call, no SDK needed.

export class AIError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

export function hasKey() {
  return Boolean(process.env.OPENAI_API_KEY);
}

export async function structuredCall({ system, user, schemaName, schema, temperature = 0.7, timeoutMs = 25000 }) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new AIError('The recipe service is not set up yet (missing OPENAI_API_KEY).', 503);

  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  let res;
  try {
    res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        temperature,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: { name: schemaName, strict: true, schema },
        },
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
      detail = body?.error?.message || '';
    } catch {}
    console.error('OpenAI error', res.status, detail);
    if (res.status === 429) throw new AIError('Too many requests right now. Please try again in a minute.', 429);
    throw new AIError('The recipe service returned an error. Please try again.', 502);
  }

  const data = await res.json();
  const choice = data?.choices?.[0];
  if (choice?.message?.refusal) throw new AIError('The recipe service could not answer that request.', 422);
  const content = choice?.message?.content;
  try {
    return JSON.parse(content);
  } catch {
    throw new AIError('The recipe service sent an unreadable answer. Please try again.', 502);
  }
}

import type { Env } from '../config/env';

/** Minimal provider contract: returns the raw JSON text produced by the model. */
export interface LlmProvider {
  readonly name: string;
  completeJson(system: string, user: string, signal: AbortSignal): Promise<string>;
}

type FetchFn = typeof fetch;

async function postJson(fetchFn: FetchFn, url: string, headers: Record<string, string>, body: unknown, signal: AbortSignal): Promise<unknown> {
  const res = await fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw new Error(`LLM provider returned HTTP ${res.status}`);
  return res.json();
}

function openAiContent(payload: unknown): string {
  const content = (payload as { choices?: { message?: { content?: unknown } }[] }).choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new Error('LLM response had no content');
  return content;
}

function chatBody(model: string, system: string, user: string) {
  return {
    model,
    temperature: 0,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  };
}

export function openAiProvider(apiKey: string, model: string, fetchFn: FetchFn = fetch): LlmProvider {
  return {
    name: 'openai',
    async completeJson(system, user, signal) {
      const payload = await postJson(fetchFn, 'https://api.openai.com/v1/chat/completions', { Authorization: `Bearer ${apiKey}` }, chatBody(model, system, user), signal);
      return openAiContent(payload);
    },
  };
}

export function azureOpenAiProvider(endpoint: string, apiKey: string, deployment: string, fetchFn: FetchFn = fetch): LlmProvider {
  const url = `${endpoint.replace(/\/$/, '')}/openai/deployments/${encodeURIComponent(deployment)}/chat/completions?api-version=2024-10-21`;
  return {
    name: 'azure-openai',
    async completeJson(system, user, signal) {
      const payload = await postJson(fetchFn, url, { 'api-key': apiKey }, chatBody(deployment, system, user), signal);
      return openAiContent(payload);
    },
  };
}

export function anthropicProvider(apiKey: string, model: string, fetchFn: FetchFn = fetch): LlmProvider {
  return {
    name: 'anthropic',
    async completeJson(system, user, signal) {
      const payload = await postJson(
        fetchFn,
        'https://api.anthropic.com/v1/messages',
        { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
        { model, max_tokens: 1500, temperature: 0, system: `${system}\nRespond with a single JSON object only.`, messages: [{ role: 'user', content: user }] },
        signal,
      );
      const block = (payload as { content?: { type?: string; text?: unknown }[] }).content?.find((c) => c.type === 'text');
      if (typeof block?.text !== 'string') throw new Error('LLM response had no text');
      return block.text;
    },
  };
}

/** Builds the provider from env. Returns null for "none" or incomplete configuration (fallback only). */
export function providerFromEnv(env: Pick<Env, 'LLM_PROVIDER' | 'LLM_API_KEY' | 'LLM_MODEL' | 'LLM_ENDPOINT'>): LlmProvider | null {
  if (env.LLM_PROVIDER === 'none' || !env.LLM_API_KEY || !env.LLM_MODEL) return null;
  if (env.LLM_PROVIDER === 'openai') return openAiProvider(env.LLM_API_KEY, env.LLM_MODEL);
  if (env.LLM_PROVIDER === 'anthropic') return anthropicProvider(env.LLM_API_KEY, env.LLM_MODEL);
  return env.LLM_ENDPOINT ? azureOpenAiProvider(env.LLM_ENDPOINT, env.LLM_API_KEY, env.LLM_MODEL) : null;
}

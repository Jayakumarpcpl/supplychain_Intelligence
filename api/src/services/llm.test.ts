import { describe, expect, it, vi } from 'vitest';
import { LlmService, createLlmService } from './llm';
import { parseSupplierMessageFallback, templateNarrative } from './llm-fallback';
import { extractNumbers, ungroundedNumbers } from './llm-numbers';
import { anthropicProvider, azureOpenAiProvider, openAiProvider, providerFromEnv, type LlmProvider } from './llm-providers';
import type { NarrativeInput } from './llm-schemas';
import { createLogger } from './logger';
import { loadEnv } from '../config/env';

const SUPPLIER_EMAIL = `Subject: Delivery delay notice - PO-1007

Dear Meridian Motors procurement team,
Due to a wafer shortage at our fab, shipment of ECU-100 Engine Control Units against PO-1007 will be delayed by 12 days.
New expected delivery date: 2027-01-03 (originally 2026-12-22).

Regards,
Voltix Electronics`;

const KNOWN = ['Voltix Electronics', 'Nordic Components', 'Sakura Micro'];
const silent = createLogger([], true);

const narrativeInput: NarrativeInput = {
  disruptionReference: 'DSR-2026-0001',
  supplierName: 'Voltix Electronics',
  materialCode: 'ECU-100',
  delayDays: 12,
  severity: 'CRITICAL',
  shortfallQty: 2000,
  recommendedOptionKey: 'B',
  options: [
    { key: 'A', title: 'Emergency purchase', estimatedCost: 12400, timeToRecoverDays: 3, coveredQty: 2000, feasible: true, recommended: false, advantages: ['Fast'], limitations: ['Premium price'] },
    { key: 'B', title: 'Warehouse transfer', estimatedCost: 2400, timeToRecoverDays: 2, coveredQty: 2000, feasible: true, recommended: true, advantages: ['Cheapest'], limitations: ['Uses Mumbai buffer'] },
  ],
};

function mockProvider(responses: Array<string | Error>): LlmProvider & { calls: number } {
  const provider = {
    name: 'mock',
    calls: 0,
    async completeJson() {
      const next = responses[Math.min(provider.calls, responses.length - 1)];
      provider.calls += 1;
      if (next instanceof Error) throw next;
      return next ?? '';
    },
  };
  return provider;
}

describe('parseSupplierMessageFallback', () => {
  it('extracts the seeded supplier delay email', () => {
    expect(parseSupplierMessageFallback(SUPPLIER_EMAIL, KNOWN)).toEqual({
      kind: 'SUPPLIER_DELAY',
      supplierName: 'Voltix Electronics',
      materialCode: 'ECU-100',
      poNumber: 'PO-1007',
      shipmentNo: null,
      delayDays: 12,
      newExpectedDate: '2027-01-03',
      reason: 'a wafer shortage at our fab',
    });
  });

  it('recognises carrier messages as transport delays', () => {
    const parsed = parseSupplierMessageFallback('Shipment SHP-2041 held at port due to congestion, revised ETA 4 days later: 2026-12-23.');
    expect(parsed.kind).toBe('TRANSPORT_DELAY');
    expect(parsed.shipmentNo).toBe('SHP-2041');
    expect(parsed.delayDays).toBe(4);
    expect(parsed.newExpectedDate).toBe('2026-12-23');
    expect(parsed.reason).toBe('congestion');
  });

  it('falls back to the sign-off line and returns nulls for missing fields', () => {
    const parsed = parseSupplierMessageFallback('Hello, nothing specific here.\nRegards,\nUnknown Corp');
    expect(parsed.supplierName).toBe('Unknown Corp');
    expect(parsed.materialCode).toBeNull();
    expect(parsed.delayDays).toBeNull();
    expect(parsed.newExpectedDate).toBeNull();
    expect(parsed.reason).toBe('Not stated in message');
  });
});

describe('number grounding', () => {
  it('extracts formatted numbers', () => {
    expect(extractNumbers('USD 2,400 in 2.5 days on 2026-12-21')).toEqual([2400, 2.5, 2026, 12, 21]);
  });

  it('detects numbers not present in the source', () => {
    expect(ungroundedNumbers('Cost 12,400 for 2000 units', narrativeInput)).toEqual([]);
    expect(ungroundedNumbers('Cost 99,999', narrativeInput)).toEqual([99999]);
  });
});

describe('templateNarrative', () => {
  it('only uses numbers from its input', () => {
    const narrative = templateNarrative(narrativeInput);
    expect(narrative.summary).toContain('Option B (Warehouse transfer)');
    expect(narrative.summary).toContain('No purchase order');
    expect(narrative.optionNotes.map((n) => n.key)).toEqual(['A', 'B']);
    expect(ungroundedNumbers(JSON.stringify(narrative), narrativeInput)).toEqual([]);
  });

  it('escalates when no option is recommended', () => {
    expect(templateNarrative({ ...narrativeInput, recommendedOptionKey: 'Z' }).summary).toContain('escalate');
  });
});

describe('LlmService', () => {
  it('uses the fallback when no provider is configured', async () => {
    const service = new LlmService(null, { logger: silent });
    const result = await service.parseSupplierMessage(SUPPLIER_EMAIL, KNOWN);
    expect(result.source).toBe('FALLBACK');
    expect(result.fallbackReason).toBe('No LLM provider configured');
    expect(result.data.delayDays).toBe(12);
    expect(service.providerName).toBe('none');
  });

  it('returns validated AI output', async () => {
    const aiJson = JSON.stringify({ kind: 'SUPPLIER_DELAY', supplierName: 'Voltix Electronics', materialCode: 'ECU-100', poNumber: 'PO-1007', shipmentNo: null, delayDays: 12, newExpectedDate: '2027-01-03', reason: 'Wafer shortage' });
    const result = await new LlmService(mockProvider([aiJson]), { logger: silent }).parseSupplierMessage(SUPPLIER_EMAIL);
    expect(result.source).toBe('AI');
    expect(result.data.reason).toBe('Wafer shortage');
  });

  it('retries once and then falls back on invalid output', async () => {
    const provider = mockProvider(['{"kind":"oops"}', 'not json']);
    const result = await new LlmService(provider, { logger: silent }).parseSupplierMessage(SUPPLIER_EMAIL, KNOWN);
    expect(provider.calls).toBe(2);
    expect(result.source).toBe('FALLBACK');
    expect(result.data.supplierName).toBe('Voltix Electronics');
  });

  it('falls back when the provider is down', async () => {
    const result = await new LlmService(mockProvider([new Error('ECONNREFUSED')]), { logger: silent }).parseSupplierMessage(SUPPLIER_EMAIL);
    expect(result.source).toBe('FALLBACK');
    expect(result.fallbackReason).toBe('ECONNREFUSED');
  });

  it('times out slow providers', async () => {
    const slow: LlmProvider = {
      name: 'slow',
      completeJson: (_s, _u, signal) =>
        new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))),
    };
    const result = await new LlmService(slow, { timeoutMs: 10, retries: 0, logger: silent }).parseSupplierMessage('x');
    expect(result.fallbackReason).toBe('LLM call timed out after 10ms');
  });

  it('accepts a grounded AI narrative', async () => {
    const narrative = { summary: 'Transfer 2,000 units for USD 2,400.', optionNotes: [{ key: 'B', advantages: ['Cheapest'], limitations: [], rationale: 'Lowest cost' }] };
    const result = await new LlmService(mockProvider([JSON.stringify(narrative)]), { logger: silent }).writeRecommendationNarrative(narrativeInput);
    expect(result.source).toBe('AI');
    expect(result.data.summary).toBe(narrative.summary);
  });

  it('rejects an AI narrative with invented numbers', async () => {
    const narrative = { summary: 'Saves USD 50,000.', optionNotes: [{ key: 'B', advantages: [], limitations: [], rationale: 'x' }] };
    const result = await new LlmService(mockProvider([JSON.stringify(narrative)]), { logger: silent }).writeRecommendationNarrative(narrativeInput);
    expect(result.source).toBe('FALLBACK');
    expect(result.fallbackReason).toBe('Narrative contained ungrounded numbers');
  });

  it('is created from env without a provider when LLM_PROVIDER=none', () => {
    expect(createLlmService(loadEnv({ LLM_PROVIDER: 'none' }), silent).providerName).toBe('none');
  });
});

describe('providers', () => {
  const okFetch = (body: unknown) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));
  const signal = new AbortController().signal;

  it('selects providers from env and requires key and model', () => {
    expect(providerFromEnv({ LLM_PROVIDER: 'none', LLM_API_KEY: 'k', LLM_MODEL: 'm', LLM_ENDPOINT: '' })).toBeNull();
    expect(providerFromEnv({ LLM_PROVIDER: 'openai', LLM_API_KEY: '', LLM_MODEL: 'm', LLM_ENDPOINT: '' })).toBeNull();
    expect(providerFromEnv({ LLM_PROVIDER: 'openai', LLM_API_KEY: 'k', LLM_MODEL: 'm', LLM_ENDPOINT: '' })?.name).toBe('openai');
    expect(providerFromEnv({ LLM_PROVIDER: 'anthropic', LLM_API_KEY: 'k', LLM_MODEL: 'm', LLM_ENDPOINT: '' })?.name).toBe('anthropic');
    expect(providerFromEnv({ LLM_PROVIDER: 'azure-openai', LLM_API_KEY: 'k', LLM_MODEL: 'm', LLM_ENDPOINT: '' })).toBeNull();
    expect(providerFromEnv({ LLM_PROVIDER: 'azure-openai', LLM_API_KEY: 'k', LLM_MODEL: 'm', LLM_ENDPOINT: 'https://x' })?.name).toBe('azure-openai');
  });

  it('calls OpenAI with JSON mode and returns the content', async () => {
    const fetchFn = okFetch({ choices: [{ message: { content: '{"a":1}' } }] });
    await expect(openAiProvider('key', 'gpt', fetchFn).completeJson('s', 'u', signal)).resolves.toBe('{"a":1}');
    const init = fetchFn.mock.calls[0]?.[1] as RequestInit;
    expect(JSON.parse(String(init.body)).response_format).toEqual({ type: 'json_object' });
  });

  it('calls Azure OpenAI deployments with the api-key header', async () => {
    const fetchFn = okFetch({ choices: [{ message: { content: '{}' } }] });
    await azureOpenAiProvider('https://res.openai.azure.com/', 'key', 'dep', fetchFn).completeJson('s', 'u', signal);
    expect(String(fetchFn.mock.calls[0]?.[0])).toContain('https://res.openai.azure.com/openai/deployments/dep/chat/completions');
    expect((fetchFn.mock.calls[0]?.[1] as RequestInit).headers).toMatchObject({ 'api-key': 'key' });
  });

  it('reads Anthropic text blocks and surfaces HTTP errors', async () => {
    await expect(anthropicProvider('k', 'm', okFetch({ content: [{ type: 'text', text: '{}' }] })).completeJson('s', 'u', signal)).resolves.toBe('{}');
    const failing = vi.fn().mockResolvedValue(new Response('', { status: 503 }));
    await expect(anthropicProvider('k', 'm', failing).completeJson('s', 'u', signal)).rejects.toThrow('HTTP 503');
    await expect(openAiProvider('k', 'm', okFetch({ choices: [] })).completeJson('s', 'u', signal)).rejects.toThrow('no content');
    await expect(anthropicProvider('k', 'm', okFetch({ content: [] })).completeJson('s', 'u', signal)).rejects.toThrow('no text');
  });
});

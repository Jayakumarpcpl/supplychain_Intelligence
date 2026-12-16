import type { ZodType } from 'zod';
import { env as defaultEnv, type Env } from '../config/env';
import { parseSupplierMessageFallback, templateNarrative } from './llm-fallback';
import { ungroundedNumbers } from './llm-numbers';
import { providerFromEnv, type LlmProvider } from './llm-providers';
import {
  narrativeInputSchema,
  narrativeSchema,
  parsedSupplierMessageSchema,
  type LlmResult,
  type Narrative,
  type NarrativeInput,
  type ParsedSupplierMessage,
} from './llm-schemas';
import { createLogger, type Logger } from './logger';

export interface LlmServiceOptions {
  timeoutMs?: number;
  retries?: number;
  logger?: Logger;
}

const PARSE_SYSTEM = `You extract supply chain disruption events from supplier or carrier messages.
Return JSON with keys: kind ("SUPPLIER_DELAY" or "TRANSPORT_DELAY"), supplierName, materialCode, poNumber, shipmentNo,
delayDays (integer), newExpectedDate (YYYY-MM-DD), reason. Use null for anything not stated. Never invent values.`;

const NARRATIVE_SYSTEM = `You write concise recommendation narratives for a procurement manager.
Use ONLY facts and numbers present in the provided JSON. Do not compute new numbers. Do not promise execution:
recommendations need human approval. Return JSON {"summary": string, "optionNotes": [{"key", "advantages": string[],
"limitations": string[], "rationale": string}]} with one note per option.`;

export class LlmService {
  private readonly timeoutMs: number;
  private readonly retries: number;
  private readonly logger: Logger;

  constructor(
    private readonly provider: LlmProvider | null,
    options: LlmServiceOptions = {},
  ) {
    this.timeoutMs = options.timeoutMs ?? 15000;
    this.retries = options.retries ?? 1;
    this.logger = options.logger ?? createLogger();
  }

  get providerName(): string {
    return this.provider?.name ?? 'none';
  }

  async parseSupplierMessage(text: string, knownSuppliers: string[] = []): Promise<LlmResult<ParsedSupplierMessage>> {
    const fallback = () => parseSupplierMessageFallback(text, knownSuppliers);
    const user = `Known suppliers: ${JSON.stringify(knownSuppliers)}\nMessage:\n"""${text}"""`;
    return this.withFallback(PARSE_SYSTEM, user, parsedSupplierMessageSchema, fallback);
  }

  async writeRecommendationNarrative(input: NarrativeInput): Promise<LlmResult<Narrative>> {
    const facts = narrativeInputSchema.parse(input);
    const result = await this.withFallback(NARRATIVE_SYSTEM, JSON.stringify(facts), narrativeSchema, () => templateNarrative(facts));
    if (result.source === 'FALLBACK') return result;
    const invented = ungroundedNumbers(JSON.stringify(result.data), facts);
    if (invented.length > 0) {
      this.logger.warn('LLM narrative contained numbers not in the input; using template', { invented });
      return { data: templateNarrative(facts), source: 'FALLBACK', fallbackReason: 'Narrative contained ungrounded numbers' };
    }
    return result;
  }

  private async withFallback<T>(system: string, user: string, schema: ZodType<T>, fallback: () => T): Promise<LlmResult<T>> {
    if (!this.provider) return { data: fallback(), source: 'FALLBACK', fallbackReason: 'No LLM provider configured' };
    let lastError = 'unknown error';
    for (let attempt = 0; attempt <= this.retries; attempt += 1) {
      try {
        const raw = await this.callWithTimeout(system, user);
        const parsed = schema.safeParse(JSON.parse(raw));
        if (parsed.success) return { data: parsed.data, source: 'AI' };
        lastError = 'LLM output failed schema validation';
      } catch (error) {
        lastError = error instanceof Error ? error.message : 'LLM call failed';
      }
      this.logger.warn('LLM attempt failed', { provider: this.provider.name, attempt: attempt + 1, reason: lastError });
    }
    return { data: fallback(), source: 'FALLBACK', fallbackReason: lastError };
  }

  private async callWithTimeout(system: string, user: string): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      return await (this.provider as LlmProvider).completeJson(system, user, controller.signal);
    } catch (error) {
      if (controller.signal.aborted) throw new Error(`LLM call timed out after ${this.timeoutMs}ms`, { cause: error });
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
}

export function createLlmService(env: Env = defaultEnv, logger?: Logger): LlmService {
  return new LlmService(providerFromEnv(env), {
    timeoutMs: env.LLM_TIMEOUT_MS,
    logger: logger ?? createLogger([env.LLM_API_KEY]),
  });
}

import type { Narrative, NarrativeInput, ParsedSupplierMessage } from './llm-schemas';

const MATERIAL_CODE = /\b(?!PO-|SHP-|CO-|PRD-)([A-Z]{2,5}-\d{2,5})\b/;
const PO_NUMBER = /\bPO-\d{3,6}\b/i;
const SHIPMENT_NO = /\bSHP-\d{3,6}\b/i;
const ISO_DATE = /\b(\d{4}-\d{2}-\d{2})\b/g;
const DELAY_PATTERNS = [
  /(\d{1,3})\s*[- ]?\s*(?:calendar\s+|working\s+)?days?\s+(?:delay|late|later)/i,
  /(?:delay(?:ed)?|postponed|pushed back|held)\D{0,40}?(?:by\s+)?(\d{1,3})\s*(?:calendar\s+|working\s+)?days?/i,
  /by\s+(\d{1,3})\s+days?/i,
];

function findSupplier(text: string, knownSuppliers: string[]): string | null {
  const lower = text.toLowerCase();
  const matches = knownSuppliers.filter((name) => lower.includes(name.toLowerCase()));
  if (matches.length > 0) return matches.sort((a, b) => b.length - a.length)[0] ?? null;
  const signOff = /(?:regards|sincerely|thanks),?\s*\n+\s*([^\n]+)/i.exec(text);
  return signOff?.[1]?.trim() || null;
}

function findDelayDays(text: string): number | null {
  for (const pattern of DELAY_PATTERNS) {
    const match = pattern.exec(text);
    const days = match?.[1] ? Number(match[1]) : NaN;
    if (Number.isInteger(days) && days > 0) return days;
  }
  return null;
}

/** Prefers a date introduced by "new", "revised", "ETA" or "expected"; otherwise the last date in the text. */
function findNewDate(text: string): string | null {
  const dates = [...text.matchAll(ISO_DATE)];
  const preferred = dates.find((m) => /(new|revised|eta|expected|now)\D{0,40}$/i.test(text.slice(0, m.index)));
  return (preferred ?? dates[dates.length - 1])?.[1] ?? null;
}

function findReason(text: string): string {
  const match = /(?:due to|because of|caused by)\s+([^.,;\n]+)/i.exec(text);
  return match?.[1]?.trim() ?? 'Not stated in message';
}

/** Deterministic regex parser used when no LLM is configured or the LLM fails. */
export function parseSupplierMessageFallback(text: string, knownSuppliers: string[] = []): ParsedSupplierMessage {
  const shipmentNo = SHIPMENT_NO.exec(text)?.[0]?.toUpperCase() ?? null;
  return {
    kind: shipmentNo ? 'TRANSPORT_DELAY' : 'SUPPLIER_DELAY',
    supplierName: findSupplier(text, knownSuppliers),
    materialCode: MATERIAL_CODE.exec(text)?.[1] ?? null,
    poNumber: PO_NUMBER.exec(text)?.[0]?.toUpperCase() ?? null,
    shipmentNo,
    delayDays: findDelayDays(text),
    newExpectedDate: findNewDate(text),
    reason: findReason(text),
  };
}

export const formatNumber = (n: number): string => n.toLocaleString('en-US', { maximumFractionDigits: 2 });

function optionSentence(o: NarrativeInput['options'][number]): string {
  const feasibility = o.feasible ? 'feasible' : 'not feasible in the required time';
  return `Option ${o.key} (${o.title}) covers ${formatNumber(o.coveredQty)} units at an estimated cost of USD ${formatNumber(o.estimatedCost)} within ${formatNumber(o.timeToRecoverDays)} days and is ${feasibility}.`;
}

/** Deterministic narrative built only from the structured input. */
export function templateNarrative(input: NarrativeInput): Narrative {
  const recommended = input.options.find((o) => o.key === input.recommendedOptionKey);
  const summary = [
    `${input.supplierName} reported a ${formatNumber(input.delayDays)}-day delay for ${input.materialCode} (${input.disruptionReference}).`,
    `The projected shortfall is ${formatNumber(input.shortfallQty)} units and the severity is ${input.severity}.`,
    recommended ? `Recommended: ${optionSentence(recommended)}` : 'No option fully covers the shortfall; escalate to the procurement manager.',
    'This is a recommendation only. No purchase order or external transaction is executed without approval.',
  ].join(' ');
  return {
    summary,
    optionNotes: input.options.map((o) => ({
      key: o.key,
      advantages: o.advantages,
      limitations: o.limitations,
      rationale: o.recommended
        ? `Recommended because it is the lowest-cost feasible option that covers the shortfall. ${optionSentence(o)}`
        : optionSentence(o),
    })),
  };
}

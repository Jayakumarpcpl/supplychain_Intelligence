import type { AgentDataMap, AgentName, AgentOutput, InvestigationStep, InvestigationView, RecordType, SupportingRecord } from './types';

/** Typed output of a completed step. Shapes follow each agent's zod output schema in the API. */
export function stepOutput<K extends AgentName>(view: InvestigationView | undefined, agentName: K): AgentOutput<AgentDataMap[K]> | null {
  const step = view?.steps.find((s) => s.agentName === agentName);
  return step?.status === 'COMPLETED' && step.output ? (step.output as AgentOutput<AgentDataMap[K]>) : null;
}

export function typedOutput<K extends AgentName>(step: InvestigationStep & { agentName: K }): AgentOutput<AgentDataMap[K]> | null {
  return step.output ? (step.output as AgentOutput<AgentDataMap[K]>) : null;
}

export interface InputEntry {
  label: string;
  value: string;
}

function describe(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (Array.isArray(value)) return `${value.length} item(s)`;
  if (typeof value === 'object') return `${Object.keys(value).length} field(s)`;
  return String(value);
}

/** Short "label: value" list of an agent's input. Long text (rawMessage) is returned separately. */
export function summarizeInput(input: Record<string, unknown> | null): { entries: InputEntry[]; rawMessage: string | null } {
  if (!input) return { entries: [], rawMessage: null };
  const rawMessage = typeof input.rawMessage === 'string' ? input.rawMessage : null;
  const entries = Object.entries(input)
    .filter(([key, value]) => key !== 'rawMessage' && !(typeof value === 'string' && /^c[a-z0-9]{20,}$/.test(value)))
    .filter(([key]) => !key.endsWith('Id') && !key.endsWith('Ids'))
    .map(([key, value]) => ({ label: key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase(), value: describe(value) }));
  return { entries, rawMessage };
}

/** Link to the page that shows a supporting record, or null when there is no page for it. */
export function recordLink(record: SupportingRecord): string | null {
  const q = encodeURIComponent(record.label);
  const links: Record<RecordType, string | null> = {
    Supplier: `/suppliers/${encodeURIComponent(record.id)}`,
    Material: `/inventory?q=${q}`,
    PurchaseOrder: `/purchase-orders?q=${q}`,
    Warehouse: `/inventory?q=${q}`,
    ProductionOrder: `/production?q=${q}`,
    CustomerOrder: `/production?q=${q}`,
    Facility: `/production?q=${q}`,
    Shipment: null,
  };
  return links[record.type];
}

export interface Option {
  value: string;
  label: string;
}

/**
 * Facility filter options. The API has no facility list endpoint, so facility ids are taken from the
 * inventory step output (warehouses[].facilityId) of the loaded investigations.
 */
export function facilityOptionsFromInvestigations(views: (InvestigationView | undefined)[]): Option[] {
  const map = new Map<string, string>();
  for (const view of views) {
    stepOutput(view, 'InventoryIntelligenceAgent')?.data.warehouses.forEach((w) => {
      if (w.facilityId && w.facilityCode) map.set(w.facilityId, w.facilityCode);
    });
  }
  return [...map.entries()].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
}

/** Distinct options from a list, sorted by label. */
export function uniqueOptions<T>(items: T[], pick: (item: T) => Option | null): Option[] {
  const map = new Map<string, string>();
  items.forEach((item) => {
    const option = pick(item);
    if (option) map.set(option.value, option.label);
  });
  return [...map.entries()].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
}

export function completedSteps(view: InvestigationView | undefined): number {
  return view?.steps.filter((s) => s.status === 'COMPLETED').length ?? 0;
}

/** Case-insensitive search over selected text fields. */
export function matchesQuery<T>(row: T, query: string, fields: (row: T) => (string | null | undefined)[]): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return fields(row).some((f) => f?.toLowerCase().includes(q));
}

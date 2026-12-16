import { addDays, round2, toIsoDate, type CalcResult } from './types';

export interface AlternativeInput {
  supplierId: string;
  supplierName: string;
  approvalStatus: 'APPROVED' | 'PENDING' | 'REJECTED';
  compatible: boolean;
  certification: string;
  unitPrice: number;
  leadTimeDays: number;
  availableQty: number;
}

export interface RankedAlternative extends AlternativeInput {
  eligible: boolean;
  ineligibleReason: string | null;
  feasible: boolean;
  feasibilityNotes: string[];
  arrivalDate: string;
  procurableQty: number;
  totalCost: number;
  rank: number | null;
}

function eligibility(alt: AlternativeInput): string | null {
  if (alt.approvalStatus !== 'APPROVED') return `Supplier approval status is ${alt.approvalStatus}`;
  if (!alt.compatible) return 'Material not certified as compatible';
  return null;
}

function assess(alt: AlternativeInput, today: Date, needByDate: Date, requiredQty: number): RankedAlternative {
  const arrival = addDays(today, alt.leadTimeDays);
  const notes: string[] = [];
  if (arrival > needByDate) notes.push(`Arrives ${toIsoDate(arrival)}, after need-by date ${toIsoDate(needByDate)}`);
  if (alt.availableQty < requiredQty) notes.push(`Only ${alt.availableQty} of ${requiredQty} units available`);
  const procurableQty = Math.min(alt.availableQty, requiredQty);
  const ineligibleReason = eligibility(alt);
  return {
    ...alt,
    eligible: ineligibleReason === null,
    ineligibleReason,
    feasible: ineligibleReason === null && notes.length === 0,
    feasibilityNotes: notes,
    arrivalDate: toIsoDate(arrival),
    procurableQty,
    totalCost: round2(procurableQty * alt.unitPrice),
    rank: null,
  };
}

/**
 * Excludes non-APPROVED or incompatible suppliers (kept in the list, flagged ineligible),
 * then ranks eligible ones: feasible first (arrival ≤ need-by and enough capacity), then lowest total cost,
 * then shortest lead time.
 */
export function rankAlternatives(
  alternatives: AlternativeInput[],
  needByDate: Date,
  requiredQty: number,
  today: Date,
): CalcResult<RankedAlternative[]> {
  const assessed = alternatives.map((a) => assess(a, today, needByDate, requiredQty));
  const eligible = assessed
    .filter((a) => a.eligible)
    .sort(
      (a, b) =>
        Number(b.feasible) - Number(a.feasible) || a.totalCost - b.totalCost || a.leadTimeDays - b.leadTimeDays,
    )
    .map((a, i) => ({ ...a, rank: i + 1 }));
  const ineligible = assessed.filter((a) => !a.eligible);
  return {
    value: [...eligible, ...ineligible],
    formula: 'eligible = APPROVED and compatible; rank by feasible, then totalCost = procurableQty × unitPrice, then leadTimeDays',
    inputs: { needByDate: toIsoDate(needByDate), requiredQty, today: toIsoDate(today) },
  };
}

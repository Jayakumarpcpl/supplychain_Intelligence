import { formatCurrency, formatNumber } from '../../lib/format';
import type { RecoveryOption } from '../../lib/types';
import { EstimateTag } from '../PageHeader';
import { StatusBadge } from '../ui/StatusBadge';

interface Props {
  option: RecoveryOption;
  selected: boolean;
  selectable: boolean;
  approved: boolean;
  onSelect: () => void;
}

export function OptionCard({ option: o, selected, selectable, approved, onSelect }: Props) {
  const border = approved ? 'border-emerald-500 ring-1 ring-emerald-500' : selected ? 'border-blue-600 ring-1 ring-blue-600' : o.recommended ? 'border-blue-300' : 'border-slate-200';
  return (
    <article className={`flex h-full flex-col rounded-lg border bg-white p-4 shadow-sm print:break-inside-avoid ${border} ${o.feasible ? '' : 'bg-slate-50'}`} aria-label={`Option ${o.key}`}>
      <header className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-slate-500">Option {o.key}</p>
          <h3 className="text-sm font-semibold text-slate-900">{o.title}</h3>
        </div>
        {selectable && o.feasible && (
          <input type="radio" name="recovery-option" checked={selected} onChange={onSelect} aria-label={`Select option ${o.key}`} className="mt-1 h-4 w-4 accent-blue-700" />
        )}
      </header>
      <div className="mt-2 flex flex-wrap gap-1">
        {o.recommended && <StatusBadge value="RECOMMENDED" label="AI-recommended" tone="blue" />}
        {approved && <StatusBadge value="APPROVED" />}
        {!o.feasible && <StatusBadge value="INFEASIBLE" label="Not feasible" tone="slate" />}
      </div>
      <p className="mt-2 text-xs text-slate-600">{o.description}</p>
      <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
        <div className="col-span-2">
          <dt className="text-xs text-slate-500">Estimated cost</dt>
          <dd className="flex items-center gap-2 font-semibold tabular-nums text-slate-900" title={o.costFormula}>
            {formatCurrency(o.estimatedCost)} <EstimateTag formula={o.costFormula} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Time to recover</dt>
          <dd className="font-medium tabular-nums">{formatNumber(o.timeToRecoverDays, 1)} days</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Coverage</dt>
          <dd className="font-medium tabular-nums">{formatNumber(o.coveredQty)} units</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-xs text-slate-500">Responsible department</dt>
          <dd className="font-medium">{o.responsibleDepartment}</dd>
        </div>
      </dl>
      <div className="mt-4 space-y-2 text-xs">
        <div>
          <p className="font-semibold text-emerald-800">Advantages</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-700">
            {o.advantages.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-semibold text-red-800">Limitations</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-700">
            {o.limitations.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className="mt-4 border-t border-slate-100 pt-2 text-xs italic text-slate-600">{o.rationale}</p>
      {o.proposedActions.length > 0 && (
        <div className="mt-2 text-xs">
          <p className="font-semibold text-slate-700">Proposed actions</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-slate-600">
            {o.proposedActions.map((a) => (
              <li key={a.id}>
                {a.title} <span className="text-slate-400">({a.ownerDepartment})</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </article>
  );
}

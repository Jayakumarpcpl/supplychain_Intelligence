import { inputClass } from '../PageHeader';
import { Button } from '../ui/Button';
import type { Option } from '../../lib/investigation';
import type { DisruptionFilters, Severity } from '../../lib/types';

const SEVERITIES: Severity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

/** Sets one filter; blank values are removed so the API never receives empty params. */
export function setFilter<K extends keyof DisruptionFilters>(filters: DisruptionFilters, key: K, value: string): DisruptionFilters {
  const next = { ...filters };
  if (value === '') delete next[key];
  else next[key] = value as DisruptionFilters[K];
  return next;
}

interface Props {
  value: DisruptionFilters;
  onChange: (filters: DisruptionFilters) => void;
  suppliers: Option[];
  materials: Option[];
  facilities: Option[];
}

function Select({ id, label, value, options, onChange, allLabel }: { id: string; label: string; value: string; options: Option[]; onChange: (v: string) => void; allLabel: string }) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-slate-600">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputClass} mt-1`}>
        <option value="">{allLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function DisruptionFiltersBar({ value, onChange, suppliers, materials, facilities }: Props) {
  const set = (key: keyof DisruptionFilters) => (v: string) => onChange(setFilter(value, key, v));
  return (
    <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-8" role="search" aria-label="Disruption filters">
      <Select id="f-supplier" label="Supplier" value={value.supplierId ?? ''} options={suppliers} onChange={set('supplierId')} allLabel="All suppliers" />
      <Select id="f-facility" label="Facility" value={value.facilityId ?? ''} options={facilities} onChange={set('facilityId')} allLabel="All facilities" />
      <Select id="f-material" label="Material" value={value.materialId ?? ''} options={materials} onChange={set('materialId')} allLabel="All materials" />
      <Select
        id="f-severity"
        label="Severity"
        value={value.severity ?? ''}
        options={SEVERITIES.map((s) => ({ value: s, label: s }))}
        onChange={set('severity')}
        allLabel="All severities"
      />
      <div>
        <label htmlFor="f-from" className="block text-xs font-medium text-slate-600">
          From
        </label>
        <input id="f-from" type="date" value={value.from ?? ''} onChange={(e) => set('from')(e.target.value)} className={`${inputClass} mt-1`} />
      </div>
      <div>
        <label htmlFor="f-to" className="block text-xs font-medium text-slate-600">
          To
        </label>
        <input id="f-to" type="date" value={value.to ?? ''} onChange={(e) => set('to')(e.target.value)} className={`${inputClass} mt-1`} />
      </div>
      <Select
        id="f-status"
        label="Status"
        value={value.status ?? ''}
        options={[
          { value: 'closed', label: 'Closed' },
          { value: 'all', label: 'All' },
        ]}
        onChange={set('status')}
        allLabel="Active"
      />
      <div className="flex items-end">
        <Button variant="secondary" className="w-full" onClick={() => onChange({})} disabled={Object.keys(value).length === 0}>
          Clear filters
        </Button>
      </div>
    </div>
  );
}

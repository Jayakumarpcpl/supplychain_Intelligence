import { useState } from 'react';
import { errorMessage } from '../../lib/api';
import { formatCurrency } from '../../lib/format';
import { useCloseDisruption } from '../../lib/queries';
import { EstimateTag, inputClass } from '../PageHeader';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';

/** Parses the actual cost field; returns null for blank, negative or non-numeric input. */
export function parseCost(value: string): number | null {
  if (value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

interface Props {
  disruptionId: string;
  reference: string;
  estimatedCost: number | null;
}

export function CloseDisruptionPanel({ disruptionId, reference, estimatedCost }: Props) {
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState('');
  const [cost, setCost] = useState('');
  const close = useCloseDisruption(disruptionId);
  const toast = useToast();
  const actualCost = parseCost(cost);
  const valid = outcome.trim().length >= 3 && actualCost !== null;

  const submit = () => {
    if (actualCost === null) return;
    close.mutate(
      { finalOutcome: outcome.trim(), actualCost },
      {
        onSuccess: () => {
          setOpen(false);
          toast.show({ title: `${reference} closed`, message: 'Final outcome and actual cost recorded.', tone: 'success', action: { label: 'View impact report', to: `/reports/${disruptionId}` } });
        },
      },
    );
  };

  return (
    <div className="space-y-2">
      <p className="text-sm text-slate-700">All recovery actions are complete. Record the final outcome and the actual cost to close the disruption.</p>
      <Button onClick={() => setOpen(true)}>Close disruption</Button>
      <ConfirmDialog
        open={open}
        title={`Close ${reference}`}
        confirmLabel="Close disruption"
        busy={close.isPending}
        confirmDisabled={!valid}
        error={close.isError ? errorMessage(close.error) : null}
        onConfirm={submit}
        onCancel={() => {
          close.reset();
          setOpen(false);
        }}
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="final-outcome" className="block text-sm font-medium text-slate-700">
              Final outcome
            </label>
            <textarea
              id="final-outcome"
              rows={3}
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 p-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>
          <div>
            <label htmlFor="actual-cost" className="block text-sm font-medium text-slate-700">
              Actual cost (USD)
            </label>
            <input id="actual-cost" type="number" min={0} step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} className={`${inputClass} mt-1`} />
            <p className="mt-1 flex items-center gap-2 text-xs text-slate-500">
              Estimated cost of the approved option: {formatCurrency(estimatedCost)} <EstimateTag />
            </p>
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
}

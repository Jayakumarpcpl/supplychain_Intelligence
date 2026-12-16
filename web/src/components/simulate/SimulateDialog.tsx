import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError, errorMessage } from '../../lib/api';
import { useSampleMessages, useSimulate } from '../../lib/queries';
import type { SimulateResponse } from '../../lib/types';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Skeleton } from '../ui/Skeleton';
import { useToast, type ToastInput } from '../ui/Toast';

export type SimulationKind = 'supplier' | 'transport';

const COPY: Record<SimulationKind, { title: string; button: string; help: string }> = {
  supplier: {
    title: 'Simulate supplier delay',
    button: 'Simulate supplier delay',
    help: 'Simulated inbound supplier email. The message is parsed, validated against master data and investigated by the agents.',
  },
  transport: {
    title: 'Simulate transport delay',
    button: 'Simulate transport delay',
    help: 'Simulated carrier status message for an in-transit shipment.',
  },
};

/** Toast content for a simulation result: headline plus supplier, material, POs and delay. */
export function simulationToast(res: SimulateResponse): ToastInput {
  const details = [
    `Supplier: ${res.supplierName}`,
    `Material: ${res.materialCode}`,
    `Affected POs: ${res.affectedPoNumbers.length > 0 ? res.affectedPoNumbers.join(', ') : 'none'}`,
    `Delay: ${res.delayDays} days (new date ${res.newExpectedDate})`,
  ];
  if (res.shipmentNo) details.splice(2, 0, `Shipment: ${res.shipmentNo}`);
  return {
    title: res.duplicate ? `Duplicate event: ${res.reference} already open` : res.message,
    message: `${res.reference} · ${res.label}${res.parserSource === 'FALLBACK' ? ' · parsed without AI (fallback)' : ''}`,
    details,
    tone: res.duplicate ? 'info' : 'warning',
    action: { label: 'Open investigation', to: `/disruptions/${res.disruptionId}/investigation` },
    durationMs: 15_000,
  };
}

interface DialogProps {
  kind: SimulationKind;
  open: boolean;
  onClose: () => void;
}

export function SimulateDialog({ kind, open, onClose }: DialogProps) {
  const samples = useSampleMessages(open);
  const simulate = useSimulate();
  const toast = useToast();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<string | null>(null);
  const sample = kind === 'supplier' ? samples.data?.supplierEmail : samples.data?.carrierMessage;
  const message = draft ?? sample ?? '';

  const close = () => {
    simulate.reset();
    setDraft(null);
    onClose();
  };

  const submit = () =>
    simulate.mutate(
      { kind, rawMessage: message },
      {
        onSuccess: (res) => {
          toast.show(simulationToast(res));
          close();
          navigate(`/disruptions/${res.disruptionId}/investigation`);
        },
      },
    );

  return (
    <Dialog
      open={open}
      onClose={simulate.isPending ? () => undefined : close}
      title={COPY[kind].title}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={simulate.isPending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={simulate.isPending || message.trim().length < 10}>
            {simulate.isPending ? 'Sending…' : 'Send simulated message'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-600">{COPY[kind].help}</p>
        <p className="text-xs font-medium text-amber-800">Simulated demo data. No real supplier or carrier is contacted.</p>
        {samples.isPending ? (
          <Skeleton className="h-48 w-full" />
        ) : (
          <div>
            <label htmlFor="sim-message" className="block text-sm font-medium text-slate-700">
              Message
            </label>
            <textarea
              id="sim-message"
              rows={10}
              value={message}
              onChange={(e) => setDraft(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 p-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
            {samples.isError && <p className="mt-1 text-xs text-red-700">Sample message unavailable: {errorMessage(samples.error)}</p>}
          </div>
        )}
        {simulate.isError && (
          <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
            <p className="font-medium">{simulate.error instanceof ApiError && simulate.error.status === 422 ? 'Message rejected: it does not match the master data' : 'Simulation failed'}</p>
            <p>{errorMessage(simulate.error)}</p>
          </div>
        )}
      </div>
    </Dialog>
  );
}

export function SimulateButton({ kind, variant = 'primary' }: { kind: SimulationKind; variant?: 'primary' | 'secondary' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        {COPY[kind].button}
      </Button>
      <SimulateDialog kind={kind} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

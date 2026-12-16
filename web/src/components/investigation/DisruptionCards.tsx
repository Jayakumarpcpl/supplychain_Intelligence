import type { ReactNode } from 'react';
import { formatDate, formatDateTime } from '../../lib/format';
import type { DisruptionDetail } from '../../lib/types';
import { Card } from '../ui/Card';
import { StatusBadge } from '../ui/StatusBadge';

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-slate-900">{children}</dd>
    </div>
  );
}

export function DisruptionSummaryCard({ disruption }: { disruption: DisruptionDetail }) {
  const event = disruption.events[0];
  return (
    <Card title="Disruption" subtitle={disruption.label}>
      <dl className="grid gap-4 sm:grid-cols-2">
        <Fact label="Supplier">{disruption.supplier?.name ?? '—'}</Fact>
        <Fact label="Material">
          {disruption.material.code} · {disruption.material.name}
        </Fact>
        <Fact label="Delay">{disruption.delayDays} days</Fact>
        <Fact label="Reason">{disruption.reason}</Fact>
        <Fact label="Original date">{formatDate(disruption.originalExpectedDate)}</Fact>
        <Fact label="New expected date">{formatDate(disruption.newExpectedDate)}</Fact>
        <Fact label="Affected POs">{disruption.affectedPurchaseOrders.map((a) => a.purchaseOrder.poNumber).join(', ') || '—'}</Fact>
        <Fact label="Detected">{formatDateTime(disruption.createdAt)}</Fact>
      </dl>
      {event && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-xs font-medium text-blue-700">
            Original message ({event.source === 'SIMULATED_CARRIER_FEED' ? 'simulated carrier feed' : 'simulated supplier email'})
          </summary>
          <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-2 font-mono text-xs text-slate-700">{event.rawMessage}</pre>
        </details>
      )}
    </Card>
  );
}

export function ShipmentCard({ disruption }: { disruption: DisruptionDetail }) {
  const s = disruption.shipment;
  if (!s) return null;
  return (
    <Card title={<span className="flex items-center gap-2">Shipment {s.shipmentNo} <StatusBadge value="TRANSPORT_DELAY" /></span>} subtitle="Transport disruption">
      <dl className="grid gap-4 sm:grid-cols-2">
        <Fact label="Carrier">{s.carrier}</Fact>
        <Fact label="Mode">{s.mode}</Fact>
        <Fact label="Origin">{s.origin}</Fact>
        <Fact label="Destination">
          {s.destinationWarehouse.code} · {s.destinationWarehouse.name}
        </Fact>
        <Fact label="Purchase order">{s.purchaseOrder.poNumber}</Fact>
        <Fact label="Status">
          <StatusBadge value={s.status} />
        </Fact>
        <Fact label="Planned arrival">{formatDate(s.plannedArrival)}</Fact>
        <Fact label="Revised arrival">{formatDate(s.revisedArrival ?? disruption.newExpectedDate)}</Fact>
      </dl>
    </Card>
  );
}

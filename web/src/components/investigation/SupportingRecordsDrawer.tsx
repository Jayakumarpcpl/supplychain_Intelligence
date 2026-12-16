import { Link } from 'react-router-dom';
import { recordLink } from '../../lib/investigation';
import type { RecordType, SupportingRecord } from '../../lib/types';
import { Drawer } from '../ui/Drawer';
import { EmptyState } from '../ui/EmptyState';

const TYPE_LABELS: Record<RecordType, string> = {
  Supplier: 'Suppliers',
  Material: 'Materials',
  PurchaseOrder: 'Purchase orders',
  Shipment: 'Shipments',
  Warehouse: 'Warehouses',
  ProductionOrder: 'Production orders',
  CustomerOrder: 'Customer orders',
  Facility: 'Facilities',
};

/** Groups records by type, keeping the first-seen order of types. */
export function groupRecords(records: SupportingRecord[]): [RecordType, SupportingRecord[]][] {
  const map = new Map<RecordType, SupportingRecord[]>();
  records.forEach((r) => map.set(r.type, [...(map.get(r.type) ?? []), r]));
  return [...map.entries()];
}

interface Props {
  open: boolean;
  title: string;
  records: SupportingRecord[];
  onClose: () => void;
}

export function SupportingRecordsDrawer({ open, title, records, onClose }: Props) {
  return (
    <Drawer open={open} onClose={onClose} title={title}>
      {records.length === 0 ? (
        <EmptyState title="No supporting records" />
      ) : (
        <div className="space-y-6">
          <p className="text-xs text-slate-500">Records the agent used for its findings (Simulated demo data).</p>
          {groupRecords(records).map(([type, list]) => (
            <section key={type}>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {TYPE_LABELS[type]} ({list.length})
              </h3>
              <ul className="mt-2 divide-y divide-slate-100 rounded-md border border-slate-200">
                {list.map((r) => {
                  const to = recordLink(r);
                  return (
                    <li key={`${r.type}-${r.id}`} className="px-4 py-2 text-sm">
                      {to ? (
                        <Link to={to} onClick={onClose} className="font-medium text-blue-700 hover:underline">
                          {r.label}
                        </Link>
                      ) : (
                        <span className="font-medium text-slate-800">{r.label}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Drawer>
  );
}

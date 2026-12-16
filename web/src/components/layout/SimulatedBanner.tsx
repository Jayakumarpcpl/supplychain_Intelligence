export const SIMULATED_LABEL = 'Simulated demo data';

/** Persistent banner: every record in this prototype is simulated. Also printed on reports. */
export function SimulatedBanner() {
  return (
    <div role="note" className="border-b border-amber-200 bg-amber-50 px-4 py-1 text-center text-xs font-medium text-amber-900">
      {SIMULATED_LABEL}: Meridian Motors is a fictional company. No real orders, suppliers or transactions are involved.
    </div>
  );
}

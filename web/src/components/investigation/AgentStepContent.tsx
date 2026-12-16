import { formatDuration, formatPercent } from '../../lib/format';
import { summarizeInput } from '../../lib/investigation';
import type { InvestigationStep, StepStatus } from '../../lib/types';
import { Button } from '../ui/Button';
import type { TimelineTone } from '../ui/Timeline';
import { StatusBadge } from '../ui/StatusBadge';
import { StepDetails } from './StepDetails';

export const AGENT_DESCRIPTIONS: Record<string, string> = {
  SupplierMonitoringAgent: 'Parses the inbound message and validates supplier, material and dates against master data.',
  PurchaseOrderAnalysisAgent: 'Finds the open purchase orders affected by the delay.',
  InventoryIntelligenceAgent: 'Calculates available stock, days of cover and shortfall per warehouse.',
  ProductionImpactAgent: 'Identifies production orders and customer commitments at risk.',
  AlternativeSupplierAgent: 'Compares approved alternative suppliers on compatibility, quantity, price and lead time.',
  RiskFinancialAgent: 'Scores severity and calculates the financial exposure (ACTUAL vs ESTIMATE).',
  ResponseCoordinationAgent: 'Builds recovery options A–E and recommends one. Never executes them.',
};

export function stepTone(status: StepStatus): TimelineTone {
  const tones: Record<StepStatus, TimelineTone> = { PENDING: 'pending', RUNNING: 'running', COMPLETED: 'success', FAILED: 'error', SKIPPED: 'warning' };
  return tones[status];
}

export function StepMeta({ step }: { step: InvestigationStep }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
      <StatusBadge value={step.status} />
      {step.durationMs !== null && <span title="Execution time">⏱ {formatDuration(step.durationMs)}</span>}
      {step.confidence !== null && <span title="Agent confidence">Confidence {formatPercent(step.confidence)}</span>}
      {step.attempt > 1 && <span>Attempt {step.attempt}</span>}
    </div>
  );
}

interface Props {
  step: InvestigationStep;
  expanded: boolean;
  onToggle: () => void;
  onShowRecords: () => void;
  planId: string | null;
}

/** Body of one agent node in the investigation timeline. */
export function AgentStepContent({ step, expanded, onToggle, onShowRecords, planId }: Props) {
  const output = step.output;
  const input = summarizeInput(step.input);
  const done = step.status === 'COMPLETED' && output;

  return (
    <div className={`rounded-lg border bg-white p-4 ${step.status === 'RUNNING' ? 'border-blue-300 shadow-sm' : 'border-slate-200'} ${step.status === 'PENDING' ? 'opacity-70' : ''}`}>
      <p className="text-xs text-slate-500">{AGENT_DESCRIPTIONS[step.agentName]}</p>
      {step.status === 'RUNNING' && <p className="mt-2 text-sm text-blue-800">Analysing…</p>}
      {step.status === 'PENDING' && <p className="mt-2 text-sm text-slate-500">Waiting for previous steps.</p>}
      {step.status === 'SKIPPED' && <p className="mt-2 text-sm text-amber-800">Skipped: a required earlier step did not complete.</p>}
      {step.error && (
        <p role="alert" className="mt-2 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-sm text-red-800">
          {step.error}
        </p>
      )}
      {done && (
        <>
          <p className="mt-2 text-sm font-medium text-slate-900">{output.summary}</p>
          {output.findings.length > 0 && (
            <ul className="mt-2 space-y-1">
              {output.findings.slice(0, expanded ? undefined : 3).map((f, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                  <StatusBadge value={f.severity} />
                  <span>{f.message}</span>
                </li>
              ))}
              {!expanded && output.findings.length > 3 && <li className="text-xs text-slate-500">+{output.findings.length - 3} more finding(s)</li>}
            </ul>
          )}
          {output.uncertaintyNotes.length > 0 && (
            <div className="mt-2 rounded-md bg-slate-50 px-2 py-1 text-xs text-slate-600">
              <span className="font-semibold">Uncertainty: </span>
              {output.uncertaintyNotes.join(' ')}
            </div>
          )}
        </>
      )}
      {(done || step.input) && (
        <div className="mt-4 flex flex-wrap gap-2 print:hidden">
          {done && (
            <Button variant="secondary" size="sm" onClick={onToggle} aria-expanded={expanded}>
              {expanded ? 'Hide details' : 'Show details'}
            </Button>
          )}
          {done && (
            <Button variant="secondary" size="sm" onClick={onShowRecords}>
              Supporting records ({output.supportingRecords.length})
            </Button>
          )}
        </div>
      )}
      {expanded && (
        <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
          {(input.entries.length > 0 || input.rawMessage) && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Input</h4>
              {input.rawMessage && <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-2 font-mono text-xs text-slate-700">{input.rawMessage}</pre>}
              {input.entries.length > 0 && (
                <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                  {input.entries.map((e) => (
                    <div key={e.label} className="flex gap-1">
                      <dt className="text-slate-500">{e.label}:</dt>
                      <dd className="font-medium text-slate-800">{e.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          )}
          <StepDetails step={step} planId={planId} />
        </div>
      )}
    </div>
  );
}

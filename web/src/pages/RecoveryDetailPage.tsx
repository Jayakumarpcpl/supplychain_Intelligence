import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/PageHeader';
import { QueryView } from '../components/QueryView';
import { ActionTracker } from '../components/recovery/ActionTracker';
import { ApprovalHistory } from '../components/recovery/ApprovalHistory';
import { CloseDisruptionPanel } from '../components/recovery/CloseDisruptionPanel';
import { DecisionPanel } from '../components/recovery/DecisionPanel';
import { OptionCard } from '../components/recovery/OptionCard';
import { buttonClasses } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { SkeletonRows } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { formatCurrency } from '../lib/format';
import { useRecoveryPlan } from '../lib/queries';
import type { OptionKey, RecoveryPlanDetail } from '../lib/types';

/** Default selection: the recommended option when it is feasible. */
export function defaultOptionKey(plan: RecoveryPlanDetail): OptionKey | null {
  const recommended = plan.options.find((o) => o.key === plan.recommendedOptionKey && o.feasible);
  return recommended?.key ?? null;
}

export function canCloseDisruption(plan: RecoveryPlanDetail): boolean {
  return plan.status === 'APPROVED' && plan.actions.length > 0 && plan.actions.every((a) => a.status === 'COMPLETED') && plan.disruption.status !== 'CLOSED';
}

export function optionsSubtitle(plan: RecoveryPlanDetail): string {
  if (plan.canDecide) return 'Select an option, then approve it. Infeasible options cannot be approved.';
  if (plan.status === 'PENDING_APPROVAL' || plan.status === 'MODIFICATION_REQUESTED') return 'Read-only: decisions are made by Procurement or an Administrator.';
  return `Decision recorded: ${plan.status === 'APPROVED' ? `option ${plan.approvedOptionKey ?? '—'} approved` : 'plan rejected'}.`;
}

function NarrativeSource({ source }: { source: RecoveryPlanDetail['narrativeSource'] }) {
  return source === 'AI' ? (
    <StatusBadge value="AI" label="Narrative: AI" title="Narrative written by the LLM; all numbers come from deterministic calculators." />
  ) : (
    <StatusBadge value="FALLBACK" label="Generated without AI (fallback)" title="Narrative produced by the deterministic template." />
  );
}

function PlanView({ plan }: { plan: RecoveryPlanDetail }) {
  const { can } = useAuth();
  const [picked, setPicked] = useState<OptionKey | null>(null);
  const selected = picked ?? defaultOptionKey(plan);
  const d = plan.disruption;
  const approvedOption = plan.options.find((o) => o.key === plan.approvedOptionKey) ?? null;

  return (
    <div className="space-y-6">
      {plan.isPartial && (
        <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">
          <strong>Partial report.</strong> Some investigation steps failed; options are based on the available data.
        </div>
      )}
      <Card title="Recommendation summary" subtitle={plan.label} actions={<NarrativeSource source={plan.narrativeSource} />}>
        <p className="text-sm text-slate-700">{plan.summary}</p>
        <p className="mt-2 rounded-md border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-medium text-blue-900">{plan.executionNotice}</p>
      </Card>

      <Card title="Recovery options" subtitle={optionsSubtitle(plan)}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
          {plan.options.map((o) => (
            <OptionCard
              key={o.id}
              option={o}
              selectable={plan.canDecide}
              selected={selected === o.key}
              approved={plan.approvedOptionKey === o.key}
              onSelect={() => setPicked(o.key)}
            />
          ))}
        </div>
        {plan.canDecide && (
          <div className="mt-6 border-t border-slate-100 pt-4 print:hidden">
            <DecisionPanel planId={plan.id} selectedKey={selected} executionNotice={plan.executionNotice} />
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card title="Action tracker" subtitle={approvedOption ? `Option ${approvedOption.key}: ${approvedOption.title}` : 'Created after approval'}>
          <ActionTracker actions={plan.actions} />
          {canCloseDisruption(plan) && (
            <div className="mt-4 border-t border-slate-100 pt-4">
              {can('disruptions:close') ? (
                <CloseDisruptionPanel disruptionId={d.id} reference={d.reference} estimatedCost={approvedOption?.estimatedCost ?? null} />
              ) : (
                <p className="text-sm text-slate-600">All actions are complete. Procurement will close the disruption.</p>
              )}
            </div>
          )}
          {d.status === 'CLOSED' && (
            <div className="mt-4 space-y-1 border-t border-slate-100 pt-4 text-sm">
              <p className="flex items-center gap-2 font-medium text-slate-900">
                Disruption closed <StatusBadge value="CLOSED" />
              </p>
              {d.finalOutcome && <p className="text-slate-700">{d.finalOutcome}</p>}
              <p className="text-slate-600">
                Actual cost {formatCurrency(d.actualCost)} <StatusBadge value="ACTUAL" /> vs estimate {formatCurrency(approvedOption?.estimatedCost)} <StatusBadge value="ESTIMATE" />
              </p>
            </div>
          )}
        </Card>
        <Card title="Approval history">
          <ApprovalHistory approvals={plan.approvals} />
        </Card>
      </div>
    </div>
  );
}

export function RecoveryDetailPage() {
  const { id = '' } = useParams();
  const query = useRecoveryPlan(id);
  const plan = query.data;
  return (
    <>
      <PageHeader
        title={plan ? `Recovery plan · ${plan.disruption.reference}` : 'Recovery plan'}
        description={plan ? `${plan.disruption.supplier?.name ?? '—'} · ${plan.disruption.material.code} · ${plan.disruption.delayDays}-day delay` : undefined}
        badges={
          plan && (
            <>
              <StatusBadge value={plan.disruption.type} />
              <StatusBadge value={plan.disruption.severity} />
              <StatusBadge value={plan.status} />
            </>
          )
        }
        actions={
          plan && (
            <>
              <Link to={`/disruptions/${plan.disruptionId}/investigation`} className={buttonClasses('secondary')}>
                Investigation
              </Link>
              <Link to={`/reports/${plan.disruptionId}`} className={buttonClasses('secondary')}>
                Impact report
              </Link>
            </>
          )
        }
      />
      <QueryView query={query} loading={<SkeletonRows rows={8} label="Loading recovery plan" />} errorTitle="Could not load the recovery plan">
        {(data) => <PlanView plan={data} />}
      </QueryView>
    </>
  );
}

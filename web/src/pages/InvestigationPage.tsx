import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { PageHeader } from '../components/PageHeader';
import { QueryView } from '../components/QueryView';
import { AgentStepContent, StepMeta, stepTone } from '../components/investigation/AgentStepContent';
import { DisruptionSummaryCard, ShipmentCard } from '../components/investigation/DisruptionCards';
import { SupportingRecordsDrawer } from '../components/investigation/SupportingRecordsDrawer';
import { Button, buttonClasses } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ErrorState } from '../components/ui/ErrorState';
import { ProgressBar } from '../components/ui/ProgressBar';
import { SkeletonRows } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Timeline } from '../components/ui/Timeline';
import { useToast } from '../components/ui/Toast';
import { useInvestigationStream, type StreamState } from '../hooks/useInvestigationStream';
import { errorMessage } from '../lib/api';
import { agentLabel } from '../lib/format';
import { completedSteps } from '../lib/investigation';
import { useDisruption, useInvestigation, useRerunInvestigation } from '../lib/queries';
import type { InvestigationStep, InvestigationView, RerunResponse } from '../lib/types';

const STREAM_LABELS: Record<StreamState, string> = { connecting: 'Connecting…', live: 'Live', closed: 'Up to date', error: 'Live updates unavailable (polling)' };

function StreamIndicator({ state, running }: { state: StreamState; running: boolean }) {
  const live = state === 'live' && running;
  return (
    <span className="inline-flex items-center gap-2 text-xs text-slate-600" aria-live="polite">
      <span className={`h-2 w-2 rounded-full ${live ? 'animate-pulse bg-emerald-500' : state === 'error' ? 'bg-amber-500' : 'bg-slate-400'}`} aria-hidden="true" />
      {live ? 'Live: agents running' : STREAM_LABELS[state]}
    </span>
  );
}

function StatusBanner({ view }: { view: InvestigationView }) {
  if (view.investigationStatus === 'PARTIAL') {
    return (
      <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">
        <strong>Partial report.</strong> One or more agent steps failed; the findings and recovery options below are based on the data that was available.
      </div>
    );
  }
  if (view.investigationStatus === 'FAILED') {
    return (
      <div role="alert" className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-900">
        <strong>Investigation failed.</strong> The message could not be validated or a required step failed. See the step errors below.
      </div>
    );
  }
  return null;
}

interface RerunResult extends RerunResponse {
  executionsBefore: number;
}

function RerunPanel({ view, onStarted }: { view: InvestigationView; onStarted: () => void }) {
  const rerun = useRerunInvestigation();
  const toast = useToast();
  const [result, setResult] = useState<RerunResult | null>(null);
  const running = view.isRunning || view.investigationStatus === 'RUNNING';

  const start = () =>
    rerun.mutate(view.disruptionId, {
      onSuccess: (res) => {
        setResult({ ...res, executionsBefore: view.executionCount });
        if (res.status === 'STARTED') onStarted();
        toast.show({ title: res.status === 'STARTED' ? 'Investigation re-run started' : 'Investigation already running', message: res.note, tone: 'info' });
      },
    });

  return (
    <div className="space-y-2">
      <Button variant="secondary" onClick={start} disabled={rerun.isPending || running} className="w-full">
        {rerun.isPending ? 'Starting…' : 'Re-run investigation'}
      </Button>
      {rerun.isError && <p className="text-xs text-red-700">{errorMessage(rerun.error)}</p>}
      {result && (
        <div className="rounded-md bg-slate-50 p-2 text-xs text-slate-700" role="status">
          <p className="font-medium">{result.status === 'STARTED' ? 'Re-run started' : 'Already running'}</p>
          {result.note && <p className="mt-1">{result.note}</p>}
          <p className="mt-1">
            Agent executions: {result.executionsBefore} before → {view.executionCount} now
            {view.executionCount === result.executionsBefore ? ' (unchanged: no duplicates)' : ''}
          </p>
        </div>
      )}
    </div>
  );
}

function AgentTimeline({ view, planId }: { view: InvestigationView; planId: string | null }) {
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [recordsFor, setRecordsFor] = useState<InvestigationStep | null>(null);
  const isExpanded = (s: InvestigationStep) => overrides[s.agentName] ?? false;
  const setAll = (value: boolean) => setOverrides(Object.fromEntries(view.steps.map((s) => [s.agentName, value])));

  return (
    <Card
      title="Agent investigation"
      subtitle="Each agent works on validated records; all numbers come from deterministic calculators."
      actions={
        <>
          <Button variant="ghost" size="sm" onClick={() => setAll(true)}>
            Expand all
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setAll(false)}>
            Collapse all
          </Button>
        </>
      }
    >
      <Timeline
        label="Agent steps"
        items={view.steps.map((s) => ({
          id: s.agentName,
          tone: stepTone(s.status),
          marker: s.status === 'PENDING' ? String(s.step) : undefined,
          title: (
            <span>
              <span className="mr-1 text-slate-400">{s.step}.</span>
              {agentLabel(s.agentName)}
            </span>
          ),
          meta: <StepMeta step={s} />,
          content: (
            <AgentStepContent
              step={s}
              planId={planId}
              expanded={isExpanded(s)}
              onToggle={() => setOverrides((o) => ({ ...o, [s.agentName]: !isExpanded(s) }))}
              onShowRecords={() => setRecordsFor(s)}
            />
          ),
        }))}
      />
      <SupportingRecordsDrawer
        open={recordsFor !== null}
        title={recordsFor ? `Supporting records: ${agentLabel(recordsFor.agentName)}` : ''}
        records={recordsFor?.output?.supportingRecords ?? []}
        onClose={() => setRecordsFor(null)}
      />
    </Card>
  );
}

export function InvestigationPage() {
  const { id = '' } = useParams();
  const { can } = useAuth();
  const [restartKey, setRestartKey] = useState(0);
  const investigation = useInvestigation(id);
  const disruption = useDisruption(id);
  const stream = useInvestigationStream(id, restartKey);
  const view = investigation.data;
  const running = Boolean(view && (view.isRunning || view.investigationStatus === 'RUNNING'));
  const planId = disruption.data?.recoveryPlan?.id ?? null;

  return (
    <>
      <PageHeader
        title={view ? `AI risk investigation · ${view.reference}` : 'AI risk investigation'}
        description="Seven specialised agents investigate the disruption in sequence. Recommendations only: nothing is executed without approval."
        badges={
          view && (
            <>
              <StatusBadge value={view.type} />
              {disruption.data && <StatusBadge value={disruption.data.severity} />}
              <StatusBadge value={view.investigationStatus} />
            </>
          )
        }
        actions={
          <>
            <Link to="/control-tower" className={buttonClasses('ghost')}>
              ← Control tower
            </Link>
            {planId && (
              <Link to={`/recovery/${planId}`} className={buttonClasses('primary')}>
                Open recovery plan
              </Link>
            )}
          </>
        }
      />
      <QueryView query={investigation} loading={<SkeletonRows rows={7} label="Loading investigation" />} errorTitle="Could not load the investigation">
        {(data) => (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-4">
              <StatusBanner view={data} />
              <AgentTimeline view={data} planId={planId} />
            </div>
            <aside className="order-first grid grid-cols-1 content-start items-start gap-4 md:grid-cols-2 xl:order-none xl:grid-cols-1">
              <Card title="Progress">
                <div className="space-y-2">
                  <ProgressBar value={completedSteps(data)} max={data.steps.length} label="Agent steps completed" />
                  <StreamIndicator state={stream} running={running} />
                  <p className="text-xs text-slate-500">Agent executions recorded: {data.executionCount}</p>
                  {can('investigation:run') && <RerunPanel view={data} onStarted={() => setRestartKey((k) => k + 1)} />}
                  {planId ? (
                    <Link to={`/recovery/${planId}`} className={`${buttonClasses('primary')} w-full`}>
                      Open recovery plan
                    </Link>
                  ) : (
                    <p className="text-xs text-slate-500">{running ? 'The recovery plan is created when the last agent finishes.' : 'No recovery plan for this disruption.'}</p>
                  )}
                </div>
              </Card>
              {disruption.isPending && <SkeletonRows rows={4} label="Loading disruption" />}
              {disruption.isError && <ErrorState error={disruption.error} onRetry={() => void disruption.refetch()} />}
              {disruption.data && (
                <>
                  <ShipmentCard disruption={disruption.data} />
                  <DisruptionSummaryCard disruption={disruption.data} />
                </>
              )}
            </aside>
          </div>
        )}
      </QueryView>
    </>
  );
}

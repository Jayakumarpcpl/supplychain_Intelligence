import { errorMessage } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useAdvanceAction } from '../../lib/queries';
import type { ActionStatus, RecoveryAction } from '../../lib/types';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { useToast } from '../ui/Toast';

const STEPS: ActionStatus[] = ['PENDING', 'IN_PROGRESS', 'COMPLETED'];
const STEP_LABELS: Record<ActionStatus, string> = { PENDING: 'Pending', IN_PROGRESS: 'In progress', COMPLETED: 'Completed' };

/** The only status an action may move to next (the API rejects skipping a step). */
export function nextActionStatus(status: ActionStatus): 'IN_PROGRESS' | 'COMPLETED' | null {
  return status === 'PENDING' ? 'IN_PROGRESS' : status === 'IN_PROGRESS' ? 'COMPLETED' : null;
}

export function StatusStepper({ status }: { status: ActionStatus }) {
  const current = STEPS.indexOf(status);
  return (
    <ol className="flex items-center gap-1" aria-label={`Status: ${STEP_LABELS[status]}`}>
      {STEPS.map((s, i) => (
        <li key={s} className="flex items-center gap-1" aria-current={i === current ? 'step' : undefined}>
          <span
            className={`rounded px-2 py-0.5 text-xs font-medium ${
              i < current ? 'bg-emerald-50 text-emerald-800' : i === current ? (s === 'COMPLETED' ? 'bg-emerald-600 text-white' : 'bg-blue-700 text-white') : 'bg-slate-100 text-slate-400'
            }`}
          >
            {STEP_LABELS[s]}
          </span>
          {i < STEPS.length - 1 && <span className="text-slate-300" aria-hidden="true">→</span>}
        </li>
      ))}
    </ol>
  );
}

export function ActionTracker({ actions }: { actions: (RecoveryAction & { canUpdate: boolean })[] }) {
  const advance = useAdvanceAction();
  const toast = useToast();
  if (actions.length === 0) return <EmptyState title="No recovery actions yet" message="Actions are created when a recovery option is approved." />;

  const move = (a: RecoveryAction, status: 'IN_PROGRESS' | 'COMPLETED') =>
    advance.mutate(
      { id: a.id, status },
      {
        onSuccess: () => toast.show({ title: `Action ${status === 'COMPLETED' ? 'completed' : 'started'}`, message: a.title, tone: 'success' }),
        onError: (err) => toast.show({ title: 'Could not update action', message: errorMessage(err), tone: 'error' }),
      },
    );

  return (
    <ul className="divide-y divide-slate-100">
      {actions.map((a) => {
        const next = nextActionStatus(a.status);
        return (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-900">
                <span className="mr-1 text-slate-400">{a.sequence}.</span>
                {a.title}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Owner: <span className="font-medium text-slate-700">{a.ownerDepartment}</span>
                {a.startedAt && ` · started ${formatDateTime(a.startedAt)}`}
                {a.completedAt && ` · completed ${formatDateTime(a.completedAt)}`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusStepper status={a.status} />
              {a.canUpdate && next && (
                <Button size="sm" variant={next === 'COMPLETED' ? 'primary' : 'secondary'} disabled={advance.isPending} onClick={() => move(a, next)}>
                  {next === 'IN_PROGRESS' ? 'Start' : 'Mark complete'}
                </Button>
              )}
              {!a.canUpdate && a.status !== 'COMPLETED' && <span className="text-xs text-slate-400">Read-only for your role</span>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

import { formatDateTime } from '../../lib/format';
import type { Approval, ApprovalDecision } from '../../lib/types';
import { EmptyState } from '../ui/EmptyState';
import { StatusBadge } from '../ui/StatusBadge';
import { Timeline, type TimelineTone } from '../ui/Timeline';

const TONES: Record<ApprovalDecision, TimelineTone> = { APPROVED: 'success', REJECTED: 'error', MODIFY: 'warning' };

export function ApprovalHistory({ approvals }: { approvals: Approval[] }) {
  if (approvals.length === 0) return <EmptyState title="No decisions yet" message="Approvals, rejections and modification requests are recorded here." />;
  return (
    <Timeline
      label="Approval history"
      items={approvals.map((a) => ({
        id: a.id,
        tone: TONES[a.decision],
        title: `${a.user.name} (${a.user.role})`,
        meta: (
          <>
            <StatusBadge value={a.decision} />
            {a.optionKey && <span className="text-xs text-slate-600">Option {a.optionKey}</span>}
            <span className="text-xs text-slate-500">{formatDateTime(a.createdAt)}</span>
          </>
        ),
        content: <p className="text-sm text-slate-700">“{a.comment}”</p>,
      }))}
    />
  );
}

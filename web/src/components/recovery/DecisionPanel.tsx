import { useState } from 'react';
import { errorMessage } from '../../lib/api';
import { useDecision } from '../../lib/queries';
import type { DecisionInput, OptionKey } from '../../lib/types';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';

export const MIN_COMMENT = 3;

const COPY: Record<DecisionInput, { title: string; confirm: string; toast: string }> = {
  APPROVE: { title: 'Approve recovery option', confirm: 'Approve', toast: 'Recovery option approved' },
  REJECT: { title: 'Reject recovery plan', confirm: 'Reject plan', toast: 'Recovery plan rejected' },
  MODIFY: { title: 'Request modification', confirm: 'Request modification', toast: 'Modification requested' },
};

export function isValidComment(comment: string): boolean {
  return comment.trim().length >= MIN_COMMENT;
}

interface Props {
  planId: string;
  selectedKey: OptionKey | null;
  executionNotice: string;
}

/** Approve / reject / request modification, each confirmed with a required comment. */
export function DecisionPanel({ planId, selectedKey, executionNotice }: Props) {
  const [decision, setDecision] = useState<DecisionInput | null>(null);
  const [comment, setComment] = useState('');
  const mutation = useDecision(planId);
  const toast = useToast();

  const close = () => {
    setDecision(null);
    setComment('');
    mutation.reset();
  };

  const confirm = () => {
    if (!decision) return;
    mutation.mutate(
      { decision, comment: comment.trim(), optionKey: decision === 'APPROVE' ? (selectedKey ?? undefined) : undefined },
      {
        onSuccess: () => {
          toast.show({ title: COPY[decision].toast, message: executionNotice, tone: 'success' });
          close();
        },
      },
    );
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button onClick={() => setDecision('APPROVE')} disabled={!selectedKey}>
        {selectedKey ? `Approve option ${selectedKey}` : 'Select an option to approve'}
      </Button>
      <Button variant="secondary" onClick={() => setDecision('MODIFY')}>
        Request modification
      </Button>
      <Button variant="danger" onClick={() => setDecision('REJECT')}>
        Reject
      </Button>
      <ConfirmDialog
        open={decision !== null}
        title={decision ? `${COPY[decision].title}${decision === 'APPROVE' && selectedKey ? ` ${selectedKey}` : ''}` : ''}
        notice={executionNotice}
        description={decision === 'APPROVE' ? 'Approval assigns the proposed actions to the owning departments.' : undefined}
        confirmLabel={decision ? COPY[decision].confirm : ''}
        tone={decision === 'REJECT' ? 'danger' : 'primary'}
        busy={mutation.isPending}
        confirmDisabled={!isValidComment(comment)}
        error={mutation.isError ? errorMessage(mutation.error) : null}
        onConfirm={confirm}
        onCancel={close}
      >
        <div>
          <label htmlFor="decision-comment" className="block text-sm font-medium text-slate-700">
            Comment (required)
          </label>
          <textarea
            id="decision-comment"
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 p-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
          />
          <p className="mt-1 text-xs text-slate-500">At least {MIN_COMMENT} characters. Recorded in the approval history and audit log.</p>
        </div>
      </ConfirmDialog>
    </div>
  );
}

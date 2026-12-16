import { useState } from 'react';
import { errorMessage } from '../../lib/api';
import { useResetDemo } from '../../lib/queries';
import { Button, type ButtonSize } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';

/** Resets the simulated demo data (ADMIN only; render only when the role has demo:reset). */
export function ResetDemoButton({ size = 'sm' }: { size?: ButtonSize }) {
  const [open, setOpen] = useState(false);
  const reset = useResetDemo();
  const toast = useToast();

  const confirm = () =>
    reset.mutate(undefined, {
      onSuccess: (res) => {
        setOpen(false);
        toast.show({ title: 'Demo reset', message: res.message, tone: 'success' });
      },
    });

  return (
    <>
      <Button variant="secondary" size={size} onClick={() => setOpen(true)}>
        Reset demo
      </Button>
      <ConfirmDialog
        open={open}
        title="Reset demo data?"
        description="All simulated disruptions, recovery plans, approvals and actions are replaced with the initial Simulated demo data. The audit log is preserved."
        confirmLabel="Reset demo"
        tone="danger"
        busy={reset.isPending}
        error={reset.isError ? errorMessage(reset.error) : null}
        onConfirm={confirm}
        onCancel={() => {
          reset.reset();
          setOpen(false);
        }}
      />
    </>
  );
}

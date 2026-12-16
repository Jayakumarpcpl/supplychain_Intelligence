import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';

const notice = 'No purchase order or external transaction will be executed automatically.';

function setup(props: Partial<Parameters<typeof ConfirmDialog>[0]> = {}) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(<ConfirmDialog open title="Approve option B" notice={notice} confirmLabel="Approve" onConfirm={onConfirm} onCancel={onCancel} {...props} />);
  return { onConfirm, onCancel };
}

describe('ConfirmDialog', () => {
  it('shows the title and execution notice in an accessible dialog', () => {
    setup();
    expect(screen.getByRole('dialog', { name: 'Approve option B' })).toBeInTheDocument();
    expect(screen.getByText(notice)).toBeInTheDocument();
  });

  it('calls onConfirm and onCancel', () => {
    const { onConfirm, onCancel } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('closes on Escape', () => {
    const { onCancel } = setup();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('disables confirm when invalid or busy, and shows errors', () => {
    setup({ confirmDisabled: true, error: 'Comment too short' });
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('Comment too short');
  });

  it('shows a busy state and ignores Escape while working', () => {
    const { onCancel } = setup({ busy: true });
    expect(screen.getByRole('button', { name: 'Working…' })).toBeDisabled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('renders nothing when closed', () => {
    setup({ open: false });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/api';
import { Button, buttonClasses } from './Button';
import { Card } from './Card';
import { Drawer } from './Drawer';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { KpiCard } from './KpiCard';
import { ProgressBar, progressPercent } from './ProgressBar';
import { Skeleton, SkeletonRows } from './Skeleton';
import { Tabs } from './Tabs';
import { Timeline } from './Timeline';
import { ToastProvider, useToast } from './Toast';

describe('Button / Card', () => {
  it('renders variants and defaults to type=button', () => {
    render(<Button variant="danger">Reject</Button>);
    expect(screen.getByRole('button', { name: 'Reject' })).toHaveAttribute('type', 'button');
    expect(buttonClasses('secondary', 'sm')).toContain('h-8');
  });

  it('renders a card with title, subtitle and actions', () => {
    render(
      <Card title="Disruptions" subtitle="Simulated demo data" actions={<button type="button">Act</button>}>
        body
      </Card>,
    );
    expect(screen.getByRole('heading', { name: 'Disruptions' })).toBeInTheDocument();
    expect(screen.getByText('Simulated demo data')).toBeInTheDocument();
    expect(screen.getByText('body')).toBeInTheDocument();
  });
});

describe('KpiCard', () => {
  it('shows label, value, hint and tag, and links when given a route', () => {
    render(
      <MemoryRouter>
        <KpiCard label="Financial exposure" value="$255,000" hint="Σ exposure" tag={<span>ESTIMATE</span>} to="/control-tower" />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link')).toHaveAttribute('href', '/control-tower');
    expect(screen.getByText('$255,000')).toBeInTheDocument();
    expect(screen.getByText('ESTIMATE')).toBeInTheDocument();
  });
});

describe('Tabs', () => {
  it('marks the active tab and reports changes', () => {
    const onChange = vi.fn();
    render(<Tabs tabs={[{ id: 'a', label: 'Active', count: 2 }, { id: 'b', label: 'Closed' }]} value="a" onChange={onChange} />);
    expect(screen.getByRole('tab', { name: /Active/ })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('tab', { name: 'Closed' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });
});

describe('Drawer', () => {
  it('renders when open and closes via button, backdrop and Escape', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Drawer open title="Supporting records" onClose={onClose}>
        content
      </Drawer>,
    );
    expect(screen.getByRole('dialog', { name: 'Supporting records' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
    rerender(
      <Drawer open={false} title="Supporting records" onClose={onClose}>
        content
      </Drawer>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Timeline', () => {
  it('renders one item per entry with its tone', () => {
    render(
      <Timeline
        label="Agent steps"
        items={[
          { id: '1', title: 'Supplier Monitoring Agent', tone: 'success', content: 'done' },
          { id: '2', title: 'Purchase Order Analysis Agent', tone: 'running' },
          { id: '3', title: 'Inventory Intelligence Agent', tone: 'pending', marker: '3' },
        ]}
      />,
    );
    const items = screen.getAllByRole('listitem');
    expect(items.map((i) => i.getAttribute('data-tone'))).toEqual(['success', 'running', 'pending']);
    expect(screen.getByText('done')).toBeInTheDocument();
  });
});

describe('EmptyState / ErrorState / Skeleton', () => {
  it('renders the empty state with action', () => {
    render(<EmptyState title="No disruptions" message="All clear" action={<button type="button">Simulate</button>} />);
    expect(screen.getByText('No disruptions')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Simulate' })).toBeInTheDocument();
  });

  it('renders the API error message and retries', () => {
    const onRetry = vi.fn();
    render(<ErrorState error={new ApiError('Your role (EXECUTIVE) is not allowed', 403)} onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Your role (EXECUTIVE) is not allowed');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('renders skeleton placeholders with an accessible label', () => {
    render(
      <>
        <Skeleton />
        <SkeletonRows rows={3} label="Loading suppliers" />
      </>,
    );
    expect(screen.getByRole('status', { name: 'Loading suppliers' })).toBeInTheDocument();
  });
});

describe('ProgressBar', () => {
  it('clamps the percentage', () => {
    expect(progressPercent(2, 4)).toBe(50);
    expect(progressPercent(5, 4)).toBe(100);
    expect(progressPercent(1, 0)).toBe(0);
  });

  it('exposes progress values', () => {
    render(<ProgressBar value={3} max={4} label="Actions" />);
    expect(screen.getByRole('progressbar', { name: 'Actions' })).toHaveAttribute('aria-valuenow', '3');
    expect(screen.getByText('3/4')).toBeInTheDocument();
  });
});

function ToastTrigger() {
  const toast = useToast();
  return (
    <button type="button" onClick={() => toast.show({ title: 'Critical supplier delivery delay detected.', details: ['Supplier: Voltix'], action: { label: 'Open investigation', to: '/x' } })}>
      Show
    </button>
  );
}

describe('Toast', () => {
  it('shows and dismisses a toast with details and a link', () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <ToastTrigger />
        </ToastProvider>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    expect(screen.getByText('Critical supplier delivery delay detected.')).toBeInTheDocument();
    expect(screen.getByText('Supplier: Voltix')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open investigation/ })).toHaveAttribute('href', '/x');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByText('Critical supplier delivery delay detected.')).toBeNull();
  });

  it('throws outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<ToastTrigger />)).toThrow('useToast must be used inside ToastProvider');
  });
});

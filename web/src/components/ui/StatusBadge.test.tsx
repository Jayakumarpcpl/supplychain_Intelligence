import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { badgeLabel, badgeTone, StatusBadge } from './StatusBadge';

describe('badgeTone / badgeLabel', () => {
  it('uses one consistent colour per severity and status', () => {
    expect(badgeTone('CRITICAL')).toBe('red');
    expect(badgeTone('FAILED')).toBe('red');
    expect(badgeTone('HIGH')).toBe('orange');
    expect(badgeTone('MEDIUM')).toBe('amber');
    expect(badgeTone('ESTIMATE')).toBe('amber');
    expect(badgeTone('RUNNING')).toBe('blue');
    expect(badgeTone('COMPLETED')).toBe('green');
    expect(badgeTone('LOW')).toBe('slate');
    expect(badgeTone('ANYTHING_ELSE')).toBe('slate');
  });

  it('labels disruption types and enums for people', () => {
    expect(badgeLabel('SUPPLIER_DELAY')).toBe('Supplier');
    expect(badgeLabel('TRANSPORT_DELAY')).toBe('Transport');
    expect(badgeLabel('ESTIMATE')).toBe('ESTIMATE');
    expect(badgeLabel('PENDING_APPROVAL')).toBe('Pending approval');
  });
});

describe('StatusBadge', () => {
  it('renders the label, tone and tooltip', () => {
    render(<StatusBadge value="ESTIMATE" title="ESTIMATE: qty × rate" />);
    const badge = screen.getByText('ESTIMATE');
    expect(badge).toHaveAttribute('data-tone', 'amber');
    expect(badge).toHaveAttribute('title', 'ESTIMATE: qty × rate');
  });

  it('accepts an explicit label and tone', () => {
    render(<StatusBadge value="X" label="AI-recommended" tone="blue" />);
    expect(screen.getByText('AI-recommended')).toHaveAttribute('data-tone', 'blue');
  });
});

import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { jsonResponse, mockFetch, renderWithProviders } from '../../test/utils';
import type { SimulateResponse } from '../../lib/types';
import { SimulateButton, simulationToast } from './SimulateDialog';

const result: SimulateResponse = {
  simulated: true,
  label: 'Simulated demo data',
  message: 'Critical supplier delivery delay detected.',
  disruptionId: 'd9',
  reference: 'DSR-2026-0009',
  duplicate: false,
  kind: 'SUPPLIER_DELAY',
  supplierName: 'Voltix Electronics',
  materialCode: 'ECU-100',
  delayDays: 12,
  newExpectedDate: '2027-01-03',
  shipmentNo: null,
  affectedPoNumbers: ['PO-1007'],
  parserSource: 'FALLBACK',
};

const samples = { label: 'Simulated demo data', supplierEmail: 'Subject: Delivery delay notice - PO-1007', carrierMessage: 'Shipment SHP-2041 delayed' };

describe('simulationToast', () => {
  it('lists supplier, material, affected POs and delay with a link to the investigation', () => {
    const toast = simulationToast(result);
    expect(toast.title).toBe('Critical supplier delivery delay detected.');
    expect(toast.details).toEqual(['Supplier: Voltix Electronics', 'Material: ECU-100', 'Affected POs: PO-1007', 'Delay: 12 days (new date 2027-01-03)']);
    expect(toast.action).toEqual({ label: 'Open investigation', to: '/disruptions/d9/investigation' });
  });

  it('describes duplicates and shipments', () => {
    const toast = simulationToast({ ...result, duplicate: true, shipmentNo: 'SHP-2041', affectedPoNumbers: [] });
    expect(toast.title).toBe('Duplicate event: DSR-2026-0009 already open');
    expect(toast.details).toContain('Shipment: SHP-2041');
    expect(toast.details).toContain('Affected POs: none');
  });
});

describe('SimulateDialog', () => {
  it('prefills the sample message, posts it and navigates to the investigation', async () => {
    const fetchMock = mockFetch({ '/api/simulate/sample-messages': samples, 'POST /api/simulate/supplier-update': () => jsonResponse(result, 201) });
    renderWithProviders(<SimulateButton kind="supplier" />);
    fireEvent.click(screen.getByRole('button', { name: 'Simulate supplier delay' }));
    expect(await screen.findByDisplayValue('Subject: Delivery delay notice - PO-1007')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Send simulated message' }));
    expect(await screen.findByText('Navigated away')).toBeInTheDocument();
    expect(screen.getByText('Critical supplier delivery delay detected.')).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(([u]) => String(u) === '/api/simulate/supplier-update');
    expect(post?.[1]?.body).toBe(JSON.stringify({ rawMessage: samples.supplierEmail }));
  });

  it('shows the validation error when the message is rejected (422)', async () => {
    mockFetch({
      '/api/simulate/sample-messages': samples,
      'POST /api/simulate/shipment-update': () => jsonResponse({ error: 'Unknown shipment "SHP-9999". It does not exist in the system.' }, 422),
    });
    renderWithProviders(<SimulateButton kind="transport" />);
    fireEvent.click(screen.getByRole('button', { name: 'Simulate transport delay' }));
    const box = await screen.findByLabelText('Message');
    fireEvent.change(box, { target: { value: 'Shipment SHP-9999 delayed 3 days' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send simulated message' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Message rejected');
    expect(alert).toHaveTextContent('Unknown shipment "SHP-9999"');
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument());
  });
});

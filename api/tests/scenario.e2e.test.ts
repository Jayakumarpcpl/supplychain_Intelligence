import { beforeAll, describe, expect, it } from 'vitest';
import { SAMPLE_CARRIER_MESSAGE, SAMPLE_SUPPLIER_EMAIL } from '../src/domain/sample-messages';
import { LlmService } from '../src/services/llm';
import { createApp } from '../src/app';
import { auth, db, fallbackLlm, request, resetDb, silentLogger, testApp, type DemoRole } from './helpers';

const app = testApp();

type Step = { agentName: string; status: string; output: { data: Record<string, unknown> } };
type Warehouse = { code: string; availableQty: number; daysOfCover: number | null };
type Alternative = { supplierName: string; eligible: boolean; rank: number | null };

describe('end-to-end supplier delay scenario (Simulated demo data)', () => {
  let disruptionId = '';
  let planId = '';
  let procurementToken = '';

  beforeAll(async () => {
    await resetDb();
    const login = await request(app).post('/api/auth/login').send({ email: 'procurement@meridian.demo', password: 'Demo@1234' });
    procurementToken = login.body.token;
  });

  const asProcurement = () => ({ Authorization: `Bearer ${procurementToken}` });

  it('simulates the supplier email and runs the orchestration', async () => {
    const res = await request(app).post('/api/simulate/supplier-update').set(asProcurement()).send({ rawMessage: SAMPLE_SUPPLIER_EMAIL, wait: true });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ simulated: true, label: 'Simulated demo data', message: 'Critical supplier delivery delay detected.', supplierName: 'Voltix Electronics', materialCode: 'ECU-100', delayDays: 12, affectedPoNumbers: ['PO-1007'], duplicate: false, parserSource: 'FALLBACK' });
    disruptionId = res.body.disruptionId;
  });

  it('exposes the investigation with the expected deterministic numbers', async () => {
    const res = await request(app).get(`/api/disruptions/${disruptionId}/investigation`).set(asProcurement());
    expect(res.status).toBe(200);
    expect(res.body.investigationStatus).toBe('COMPLETED');
    const steps: Step[] = res.body.steps;
    expect(steps.map((s) => s.status)).toEqual(Array(7).fill('COMPLETED'));
    const byAgent = Object.fromEntries(steps.map((s) => [s.agentName, s.output.data]));
    const pos = byAgent.PurchaseOrderAnalysisAgent?.affectedPurchaseOrders as { poNumber: string }[];
    expect(pos.map((p) => p.poNumber)).toEqual(['PO-1007']);
    const wh = Object.fromEntries((byAgent.InventoryIntelligenceAgent?.warehouses as Warehouse[]).map((w) => [w.code, w]));
    expect(wh['WH-PUNE']).toMatchObject({ availableQty: 1600, daysOfCover: 5.33 });
    expect(wh['WH-CHENNAI']).toMatchObject({ availableQty: 600, daysOfCover: 4 });
    const alternatives = byAgent.AlternativeSupplierAgent?.alternatives as Alternative[];
    expect(alternatives.find((a) => a.supplierName === 'QuickChip Trading')).toMatchObject({ eligible: false, rank: null });
    const lines = byAgent.RiskFinancialAgent?.costLines as { key: string; formula: string; basis: string }[];
    expect(lines.find((l) => l.key === 'additionalProcurementCost')).toMatchObject({ basis: 'ESTIMATE', formula: 'qty × (altUnitPrice − originalUnitPrice) + qty × freightPerUnit' });
  });

  it('treats a duplicate trigger idempotently', async () => {
    const res = await request(app).post('/api/simulate/supplier-update').set(asProcurement()).send({ rawMessage: SAMPLE_SUPPLIER_EMAIL, wait: true });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ duplicate: true, disruptionId });
    expect(await db.disruption.count()).toBe(1);
    expect(await db.agentExecution.count()).toBe(7);
  });

  it('shows the disruption on the dashboard, control tower and read-only lists', async () => {
    const summary = await request(app).get('/api/dashboard/summary').set(await auth('executive'));
    expect(summary.body.kpis).toMatchObject({ activeDisruptions: 1, criticalRisks: 1, pendingApprovals: 1, affectedProductionOrders: 2, activeSuppliers: 8, totalPurchaseOrders: 20 });
    expect(summary.body.kpis.estimatedFinancialExposure).toMatchObject({ value: 1816950, basis: 'ESTIMATE' });

    const list = await request(app).get('/api/disruptions?severity=CRITICAL').set(asProcurement());
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0]).toMatchObject({ affectedPurchaseOrders: ['PO-1007'], warehouseAvailability: { shortfallQty: 2000 }, productionImpact: { customerOrdersAtRisk: 1 } });
    expect((await request(app).get('/api/disruptions?severity=LOW').set(asProcurement())).body.items).toHaveLength(0);
    expect((await request(app).get('/api/disruptions?bogus=1').set(asProcurement())).status).toBe(400);

    const pos = await request(app).get('/api/purchase-orders').set(asProcurement());
    expect(pos.body.items.find((p: { poNumber: string }) => p.poNumber === 'PO-1007').delay).toMatchObject({ delayDays: 12, newExpectedDate: '2027-01-03' });
    const production = await request(app).get('/api/production-orders').set(asProcurement());
    expect(production.body.items.find((p: { orderNo: string }) => p.orderNo === 'PRD-2001').riskStatus).toBe('AT_RISK');
    const inventory = await request(app).get('/api/inventory?materialCode=ECU-100').set(asProcurement());
    expect(inventory.body.items).toHaveLength(3);
    expect((await request(app).get('/api/suppliers').set(asProcurement())).body.items).toHaveLength(10);
    expect((await request(app).get('/api/settings/assumptions').set(asProcurement())).body.label).toContain('SAMPLE ASSUMPTIONS');
  });

  it('streams a completed investigation as snapshot + done over SSE', async () => {
    const res = await request(app).get(`/api/disruptions/${disruptionId}/investigation/stream`).set(asProcurement());
    expect(res.headers['content-type']).toContain('text/event-stream');
    expect(res.text).toContain('event: snapshot');
    expect(res.text).toContain('event: done');
  });

  it('re-runs the investigation without duplicating executions', async () => {
    const res = await request(app).post(`/api/disruptions/${disruptionId}/investigation/rerun`).set(asProcurement());
    expect(res.status).toBe(202);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await db.agentExecution.count({ where: { disruptionId } })).toBe(7);
    expect((await request(app).post(`/api/disruptions/${disruptionId}/investigation/rerun`).set(await auth('executive'))).status).toBe(403);
  });

  it('blocks the approval decision for INVENTORY (403) and validates input (400)', async () => {
    planId = (await db.recoveryPlan.findUniqueOrThrow({ where: { disruptionId } })).id;
    const plans = await request(app).get('/api/recovery-plans').set(await auth('executive'));
    expect(plans.body.items[0]).toMatchObject({ id: planId, status: 'PENDING_APPROVAL', recommendedOptionKey: 'B', recommendedOption: { estimatedCost: 2400 } });
    const readOnly = await request(app).get(`/api/recovery-plans/${planId}`).set(await auth('executive'));
    expect(readOnly.body.canDecide).toBe(false);
    expect(readOnly.body.executionNotice).toBe('No purchase order or external transaction will be executed automatically.');
    expect(readOnly.body.options.find((o: { key: string }) => o.key === 'B').advantages.length).toBeGreaterThan(0);
    expect((await request(app).get(`/api/recovery-plans/${planId}`).set(asProcurement())).body.canDecide).toBe(true);
    const forbidden = await request(app).post(`/api/recovery-plans/${planId}/decision`).set(await auth('inventory')).send({ decision: 'APPROVE', optionKey: 'B', comment: 'ok go' });
    expect(forbidden.status).toBe(403);
    const invalid = await request(app).post(`/api/recovery-plans/${planId}/decision`).set(asProcurement()).send({ decision: 'APPROVE', optionKey: 'B' });
    expect(invalid.status).toBe(400);
    const missingOption = await request(app).post(`/api/recovery-plans/${planId}/decision`).set(asProcurement()).send({ decision: 'APPROVE', comment: 'approve' });
    expect(missingOption.status).toBe(400);
  });

  it('approves option B: creates actions and notifications, never a purchase order', async () => {
    const res = await request(app).post(`/api/recovery-plans/${planId}/decision`).set(asProcurement()).send({ decision: 'APPROVE', optionKey: 'B', comment: 'Transfer from Mumbai is cheapest and fast enough.' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('APPROVED');
    const actions = await db.recoveryAction.findMany({ where: { planId }, orderBy: { sequence: 'asc' } });
    expect(actions.map((a) => [a.title, a.ownerDepartment])).toEqual([
      ['Transfer 2,000 units of ECU-100 from WH-MUMBAI to WH-PUNE', 'INVENTORY'],
      ['Confirm production schedule at WH-PUNE with transferred stock', 'PRODUCTION'],
      ['Confirm revised delivery date for PO-1007 with Voltix Electronics', 'PROCUREMENT'],
      ['Update exposure forecast for DSR-2026-0001', 'FINANCE'],
    ]);
    expect(await db.notification.count()).toBe(4);
    expect(await db.auditLog.count({ where: { action: 'RECOVERY_PLAN_APPROVED' } })).toBe(1);
    expect(await db.auditLog.count({ where: { action: 'SIMULATED_CONNECTOR_MESSAGE' } })).toBe(1);
    expect(await db.purchaseOrder.count()).toBe(20);
    expect((await db.disruption.findUniqueOrThrow({ where: { id: disruptionId } })).status).toBe('IN_RECOVERY');
    const again = await request(app).post(`/api/recovery-plans/${planId}/decision`).set(asProcurement()).send({ decision: 'REJECT', comment: 'too late' });
    expect(again.status).toBe(409);
  });

  it('lets owners progress their actions and enforces ownership and order', async () => {
    const actions = await db.recoveryAction.findMany({ where: { planId }, orderBy: { sequence: 'asc' } });
    const transfer = actions[0]?.id ?? '';
    expect((await request(app).patch(`/api/recovery-actions/${transfer}`).set(await auth('finance')).send({ status: 'IN_PROGRESS' })).status).toBe(403);
    expect((await request(app).patch(`/api/recovery-actions/${transfer}`).set(await auth('inventory')).send({ status: 'COMPLETED' })).status).toBe(400);
    expect((await request(app).post(`/api/disruptions/${disruptionId}/close`).set(asProcurement()).send({ finalOutcome: 'Done', actualCost: 2300 })).status).toBe(409);

    const owners: DemoRole[] = ['inventory', 'production', 'procurement', 'finance'];
    for (const [i, action] of actions.entries()) {
      const headers = await auth(owners[i] as DemoRole);
      expect((await request(app).patch(`/api/recovery-actions/${action.id}`).set(headers).send({ status: 'IN_PROGRESS' })).status).toBe(200);
      expect((await request(app).patch(`/api/recovery-actions/${action.id}`).set(headers).send({ status: 'COMPLETED' })).status).toBe(200);
    }
    expect(await db.auditLog.count({ where: { action: 'RECOVERY_ACTION_UPDATED' } })).toBe(8);
    const procurementNotes = await request(app).get('/api/notifications').set(asProcurement());
    expect(procurementNotes.body.items.some((n: { title: string }) => n.title.startsWith('All recovery actions complete'))).toBe(true);
  });

  it('handles notifications for the department users', async () => {
    const headers = await auth('inventory');
    const list = await request(app).get('/api/notifications').set(headers);
    expect(list.body.unreadCount).toBe(1);
    const read = await request(app).post(`/api/notifications/${list.body.items[0].id}/read`).set(headers);
    expect(read.body.readAt).not.toBeNull();
    expect((await request(app).post('/api/notifications/read-all').set(asProcurement())).status).toBe(200);
  });

  it('closes the disruption and reports actual vs estimated cost', async () => {
    const close = await request(app).post(`/api/disruptions/${disruptionId}/close`).set(asProcurement()).send({ finalOutcome: 'Stock transferred; Pune lines kept running.', actualCost: 2300 });
    expect(close.status).toBe(200);
    expect(close.body.status).toBe('CLOSED');
    const report = await request(app).get(`/api/reports/impact/${disruptionId}`).set(await auth('executive'));
    expect(report.status).toBe(200);
    expect(report.body.costComparison).toEqual({ estimatedCost: 2400, estimatedBasis: 'ESTIMATE', actualCost: 2300, actualBasis: 'ACTUAL' });
    expect(report.body.approvals).toHaveLength(1);
    expect(report.body.recoveryStatus).toEqual({ total: 4, completed: 4 });
    expect(await db.purchaseOrder.count()).toBe(20);
    const audit = await request(app).get('/api/audit-logs?action=DISRUPTION_CLOSED').set(await auth('admin'));
    expect(audit.body.items).toHaveLength(1);
  });

  it('returns 404 for unknown records', async () => {
    expect((await request(app).get('/api/disruptions/nope').set(asProcurement())).status).toBe(404);
    expect((await request(app).get('/api/recovery-plans/nope').set(asProcurement())).status).toBe(404);
    expect((await request(app).get('/api/suppliers/nope').set(asProcurement())).status).toBe(404);
  });
});

describe('failure and alternative scenarios', () => {
  beforeAll(resetDb);

  it('rejects unknown suppliers with 422 and audits it', async () => {
    const res = await request(app).post('/api/simulate/supplier-update').set(await auth('procurement')).send({ rawMessage: 'Acme Widgets: ECU-100 delayed by 5 days.' });
    expect(res.status).toBe(422);
    expect(await db.auditLog.count({ where: { action: 'SIMULATED_EVENT_REJECTED' } })).toBe(1);
    expect(await db.disruption.count()).toBe(0);
  });

  it('forbids simulation for EXECUTIVE', async () => {
    expect((await request(app).post('/api/simulate/supplier-update').set(await auth('executive')).send({ rawMessage: SAMPLE_SUPPLIER_EMAIL })).status).toBe(403);
  });

  it('falls back to deterministic parsing and narrative when the LLM is down', async () => {
    const down = new LlmService({ name: 'down', completeJson: async () => { throw new Error('ECONNREFUSED'); } }, { logger: silentLogger, retries: 0 });
    const llmDownApp = createApp({ db, llm: down, logger: silentLogger, loginRateLimit: 1000 });
    const res = await request(llmDownApp).post('/api/simulate/supplier-update').set(await auth('admin')).send({ rawMessage: SAMPLE_SUPPLIER_EMAIL, wait: true });
    expect(res.status).toBe(201);
    expect(res.body.parserSource).toBe('FALLBACK');
    const plan = await db.recoveryPlan.findUniqueOrThrow({ where: { disruptionId: res.body.disruptionId } });
    expect(plan.narrativeSource).toBe('FALLBACK');
  });

  it('runs the transport delay through the shipment endpoint', async () => {
    const res = await request(app).post('/api/simulate/shipment-update').set(await auth('procurement')).send({ rawMessage: SAMPLE_CARRIER_MESSAGE, wait: true });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ kind: 'TRANSPORT_DELAY', shipmentNo: 'SHP-2041', affectedPoNumbers: ['PO-1011'] });
    const detail = await request(app).get(`/api/disruptions/${res.body.disruptionId}`).set(await auth('procurement'));
    expect(detail.body.shipment.shipmentNo).toBe('SHP-2041');
    expect(await db.purchaseOrder.count()).toBe(20);
  });

  it('supports request-modification then reject on a plan, and closes stale SSE streams', async () => {
    const disruption = await db.disruption.findFirstOrThrow({ where: { type: 'TRANSPORT_DELAY' }, include: { recoveryPlan: true } });
    const planId = disruption.recoveryPlan?.id ?? '';
    const headers = await auth('procurement');
    const modify = await request(app).post(`/api/recovery-plans/${planId}/decision`).set(headers).send({ decision: 'MODIFY', comment: 'Check carrier capacity first' });
    expect(modify.body.status).toBe('MODIFICATION_REQUESTED');
    expect(await db.notification.count({ where: { title: { startsWith: 'Modification requested' } } })).toBeGreaterThan(0);
    const reject = await request(app).post(`/api/recovery-plans/${planId}/decision`).set(headers).send({ decision: 'REJECT', comment: 'Carrier confirmed the new ETA' });
    expect(reject.body.status).toBe('REJECTED');
    expect((await db.disruption.findUniqueOrThrow({ where: { id: disruption.id } })).status).toBe('REJECTED');
    expect(await db.approval.count({ where: { planId } })).toBe(2);
    expect(await db.recoveryAction.count({ where: { planId } })).toBe(0);

    await db.disruption.update({ where: { id: disruption.id }, data: { investigationStatus: 'RUNNING' } });
    const stream = await request(app).get(`/api/disruptions/${disruption.id}/investigation/stream`).set(headers);
    expect(stream.text).toContain('event: done');
  });

  it('accepts only one of two concurrent decisions on the same plan', async () => {
    const plan = await db.recoveryPlan.findFirstOrThrow({ where: { status: 'PENDING_APPROVAL' } });
    const headers = await auth('procurement');
    const decide = (decision: 'APPROVE' | 'REJECT') =>
      request(app).post(`/api/recovery-plans/${plan.id}/decision`).set(headers).send({ decision, optionKey: 'B', comment: 'concurrent decision' });
    const statuses = (await Promise.all([decide('APPROVE'), decide('REJECT')])).map((r) => r.status).sort();
    expect(statuses).toEqual([200, 409]);
    expect(await db.approval.count({ where: { planId: plan.id } })).toBe(1);
  });

  it('resets the demo to a clean state (ADMIN only) and keeps the audit history', async () => {
    expect((await request(app).post('/api/simulate/reset').set(await auth('inventory'))).status).toBe(403);
    expect((await request(app).post('/api/simulate/reset').set(await auth('procurement'))).status).toBe(403);
    const auditBefore = await db.auditLog.count();
    const res = await request(app).post('/api/simulate/reset').set(await auth('admin'));
    expect(res.status).toBe(200);
    expect(await db.disruption.count()).toBe(0);
    expect(await db.auditLog.count()).toBe(auditBefore + 1);
    expect(await db.auditLog.count({ where: { action: 'DEMO_RESET' } })).toBe(1);
    const samples = await request(app).get('/api/simulate/sample-messages').set(await auth('procurement'));
    expect(samples.body.supplierEmail).toContain('PO-1007');
  });

  it('refuses the demo reset when demo mode is off', async () => {
    const prodLike = createApp({ db, llm: fallbackLlm, logger: silentLogger, demoMode: false });
    const res = await request(prodLike).post('/api/simulate/reset').set(await auth('admin'));
    expect(res.status).toBe(403);
    expect(res.body.error).toContain('DEMO_MODE');
  });
});

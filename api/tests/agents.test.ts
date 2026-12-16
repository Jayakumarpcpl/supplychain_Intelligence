import { beforeAll, describe, expect, it } from 'vitest';
import { supplierMonitoringAgent } from '../src/agents/supplier-monitoring.agent';
import { purchaseOrderAnalysisAgent } from '../src/agents/purchase-order-analysis.agent';
import { inventoryIntelligenceAgent, planTransfers } from '../src/agents/inventory-intelligence.agent';
import { productionImpactAgent } from '../src/agents/production-impact.agent';
import { alternativeSupplierAgent } from '../src/agents/alternative-supplier.agent';
import { riskFinancialAgent } from '../src/agents/risk-financial.agent';
import { pickRecommended, responseCoordinationAgent } from '../src/agents/response-coordination.agent';
import { SAMPLE_CARRIER_MESSAGE, SAMPLE_SUPPLIER_EMAIL } from '../src/domain/sample-messages';
import type { AgentContext } from '../src/agents/types';
import { agentContext, db, resetDb } from './helpers';

let ctx: AgentContext;
const ids = { voltix: '', nordic: '', ecu: '', po1007: '', pune: '', chennai: '' };

beforeAll(async () => {
  await resetDb();
  ctx = await agentContext();
  ids.voltix = (await db.supplier.findUniqueOrThrow({ where: { code: 'SUP-001' } })).id;
  ids.nordic = (await db.supplier.findUniqueOrThrow({ where: { code: 'SUP-002' } })).id;
  ids.ecu = (await db.material.findUniqueOrThrow({ where: { code: 'ECU-100' } })).id;
  ids.po1007 = (await db.purchaseOrder.findUniqueOrThrow({ where: { poNumber: 'PO-1007' } })).id;
  ids.pune = (await db.productionFacility.findUniqueOrThrow({ where: { code: 'PLANT-PUNE' } })).id;
  ids.chennai = (await db.productionFacility.findUniqueOrThrow({ where: { code: 'PLANT-CHENNAI' } })).id;
});

describe('SupplierMonitoringAgent', () => {
  it('parses and validates the supplier email with the fallback parser', async () => {
    const out = await supplierMonitoringAgent.run({ rawMessage: SAMPLE_SUPPLIER_EMAIL, source: 'SIMULATED_SUPPLIER_EMAIL' }, ctx);
    expect(out.data).toMatchObject({ kind: 'SUPPLIER_DELAY', supplierName: 'Voltix Electronics', materialCode: 'ECU-100', poNumber: 'PO-1007', delayDays: 12, newExpectedDate: '2027-01-03', originalExpectedDate: '2026-12-22', parserSource: 'FALLBACK' });
    expect(out.uncertaintyNotes[0]).toContain('fallback');
  });

  it('validates a carrier message against the shipment record', async () => {
    const out = await supplierMonitoringAgent.run({ rawMessage: SAMPLE_CARRIER_MESSAGE, source: 'SIMULATED_CARRIER_FEED' }, ctx);
    expect(out.data).toMatchObject({ kind: 'TRANSPORT_DELAY', shipmentNo: 'SHP-2041', poNumber: 'PO-1011', supplierName: 'Sakura Micro', destinationWarehouseCode: 'WH-CHENNAI', delayDays: 4, newExpectedDate: '2026-12-23' });
  });

  it('derives the new date from the PO when only the delay is stated', async () => {
    const out = await supplierMonitoringAgent.run({ rawMessage: 'Voltix Electronics: ECU-100 deliveries are delayed by 5 days.', source: 'SIMULATED_SUPPLIER_EMAIL' }, ctx);
    expect(out.data.newExpectedDate).toBe('2026-12-27');
  });

  it('rejects unknown suppliers, materials, shipments and messages without a delay', async () => {
    const run = (rawMessage: string) => supplierMonitoringAgent.run({ rawMessage, source: 'SIMULATED_SUPPLIER_EMAIL' }, ctx);
    await expect(run('Acme Widgets: ECU-100 delayed by 5 days.')).rejects.toThrow('Unknown supplier');
    await expect(run('Voltix Electronics: XYZ-999 delayed by 5 days.')).rejects.toThrow('Unknown material');
    await expect(run('Voltix Electronics: GLS-700 delayed by 5 days.')).rejects.toThrow('not a registered source');
    await expect(run('Shipment SHP-9999 held at port, delayed by 3 days.')).rejects.toThrow('Unknown shipment');
    await expect(run('Voltix Electronics: ECU-100 update, all fine.')).rejects.toThrow('does not state a delay');
  });
});

describe('PurchaseOrderAnalysisAgent', () => {
  it('finds only the open Voltix ECU-100 order (PO-1007)', async () => {
    const out = await purchaseOrderAnalysisAgent.run({ kind: 'SUPPLIER_DELAY', supplierId: ids.voltix, materialId: ids.ecu, poNumber: 'PO-1007', delayDays: 12, newExpectedDate: '2027-01-03' }, ctx);
    expect(out.data.affectedPurchaseOrders.map((p) => p.poNumber)).toEqual(['PO-1007']);
    expect(out.data.totalDelayedQty).toBe(5000);
    expect(out.data.delayedOrderValue).toBe(210000);
    expect(out.data.originalUnitPrice).toBe(42);
  });

  it('reports low confidence when nothing is affected', async () => {
    const out = await purchaseOrderAnalysisAgent.run({ kind: 'SUPPLIER_DELAY', supplierId: ids.nordic, materialId: ids.ecu, poNumber: null, delayDays: 3, newExpectedDate: '2027-01-03' }, ctx);
    expect(out.data.affectedPurchaseOrders).toHaveLength(0);
    expect(out.confidence).toBe(0.6);
  });
});

describe('InventoryIntelligenceAgent', () => {
  it('computes the Pune/Chennai/Mumbai positions from the seed', async () => {
    const out = await inventoryIntelligenceAgent.run({ materialId: ids.ecu, exposureDays: 12, newExpectedDate: '2027-01-03', affectedPurchaseOrderIds: [ids.po1007], priorityWarehouseCode: null }, ctx);
    const wh = Object.fromEntries(out.data.warehouses.map((w) => [w.code, w]));
    expect(wh['WH-PUNE']).toMatchObject({ availableQty: 1600, daysOfCover: 5.33, stockoutDate: '2026-12-21', shortfallQty: 2000, coverageGapDays: 6.67, belowDelay: true });
    expect(wh['WH-CHENNAI']).toMatchObject({ availableQty: 600, daysOfCover: 4, incomingOnTimeQty: 1200, shortfallQty: 0, coverageGapDays: 0 });
    expect(wh['WH-MUMBAI']).toMatchObject({ availableQty: 3500, daysOfCover: null, surplusQty: 3500 });
    expect(out.data.totalShortfallQty).toBe(2000);
    expect(out.data.needByDate).toBe('2026-12-21');
    expect(out.data.transferCandidates).toEqual([{ fromWarehouseCode: 'WH-MUMBAI', toWarehouseCode: 'WH-PUNE', qty: 2000 }]);
  });

  it('allocates transfers to the priority warehouse first and caps at the surplus', () => {
    const base = { warehouseId: 'w', name: 'n', facilityId: null, facilityCode: null, currentQty: 0, reservedQty: 0, availableQty: 0, avgDailyConsumption: 1, daysOfCover: 1, incomingOnTimeQty: 0, requiredQty: 0, coverageGapDays: 0, belowDelay: false };
    const transfers = planTransfers(
      [
        { ...base, code: 'A', stockoutDate: '2026-12-17', shortfallQty: 300, surplusQty: 0 },
        { ...base, code: 'B', stockoutDate: '2026-12-20', shortfallQty: 300, surplusQty: 0 },
        { ...base, code: 'S', stockoutDate: null, shortfallQty: 0, surplusQty: 400 },
      ],
      'B',
    );
    expect(transfers).toEqual([
      { fromWarehouseCode: 'S', toWarehouseCode: 'B', qty: 300 },
      { fromWarehouseCode: 'S', toWarehouseCode: 'A', qty: 100 },
    ]);
  });
});

describe('ProductionImpactAgent', () => {
  it('flags Pune orders and the HIGH priority customer commitment', async () => {
    const out = await productionImpactAgent.run(
      { materialId: ids.ecu, facilityGaps: [{ facilityId: ids.pune, facilityCode: 'PLANT-PUNE', coverageGapDays: 6.67, shortfallQty: 2000 }, { facilityId: ids.chennai, facilityCode: 'PLANT-CHENNAI', coverageGapDays: 0, shortfallQty: 0 }] },
      ctx,
    );
    expect(out.data.productionOrders.filter((p) => p.impacted).map((p) => p.orderNo)).toEqual(['PRD-2001', 'PRD-2002']);
    expect(out.data.customerOrdersAtRisk.map((c) => c.orderNo)).toEqual(['CO-5001']);
    expect(out.data.totalValueAtRisk).toBe(1250000);
    expect(out.data.highPriorityAtRisk).toBe(true);
    expect(out.data.lineDaysLost).toBe(6.67);
  });
});

describe('AlternativeSupplierAgent', () => {
  it('recommends Nordic, ranks Sakura second and never recommends QuickChip', async () => {
    const out = await alternativeSupplierAgent.run({ materialId: ids.ecu, originalSupplierId: ids.voltix, requiredQty: 2000, needByDate: '2026-12-21' }, ctx);
    const byName = Object.fromEntries(out.data.alternatives.map((a) => [a.supplierName, a]));
    expect(out.data.recommendedSupplierId).toBe(ids.nordic);
    expect(byName['Nordic Components']).toMatchObject({ rank: 1, feasible: true, unitPrice: 47, leadTimeDays: 3 });
    expect(byName['Sakura Micro']).toMatchObject({ rank: 2, feasible: false });
    expect(byName['QuickChip Trading']).toMatchObject({ eligible: false, rank: null, ineligibleReason: 'Supplier approval status is PENDING' });
    expect(out.data.alternatives.some((a) => a.supplierName === 'Voltix Electronics')).toBe(false);
  });

  it('recommends nobody when there is no remaining shortfall', async () => {
    const out = await alternativeSupplierAgent.run({ materialId: ids.ecu, originalSupplierId: ids.voltix, requiredQty: 0, needByDate: '2026-12-21' }, ctx);
    expect(out.data.recommendedSupplierId).toBeNull();
    expect(out.summary).toContain('No alternative supplier needed');
  });
});

describe('RiskFinancialAgent', () => {
  const input = {
    delayedOrderValue: 210000,
    delayedOrderValueFormula: 'f',
    originalUnitPrice: 42,
    shortfallQty: 2000,
    maxCoverageGapDays: 6.67,
    lineDaysLost: 6.67,
    customerValueAtRisk: 1250000,
    customerExposureFormula: 'f',
    highPriorityAtRisk: true,
    bestAlternative: { supplierName: 'Nordic Components', unitPrice: 47, procurableQty: 2000 },
  };

  it('labels every cost line ACTUAL or ESTIMATE with its formula', async () => {
    const out = await riskFinancialAgent.run(input, ctx);
    const lines = Object.fromEntries(out.data.costLines.map((l) => [l.key, l]));
    expect(out.data.severity).toBe('CRITICAL');
    expect(lines.additionalProcurementCost).toMatchObject({ value: 12400, basis: 'ESTIMATE', formula: 'qty × (altUnitPrice − originalUnitPrice) + qty × freightPerUnit' });
    expect(lines.expeditedShippingCost).toMatchObject({ value: 5600, basis: 'ESTIMATE' });
    expect(lines.downtimeExposure).toMatchObject({ value: 566950, basis: 'ESTIMATE' });
    expect(lines.customerExposure).toMatchObject({ value: 1250000, basis: 'ACTUAL' });
    expect(lines.delayedOrderValue).toMatchObject({ value: 210000, basis: 'ACTUAL' });
  });

  it('degrades gracefully when upstream data is missing', async () => {
    const out = await riskFinancialAgent.run({ ...input, lineDaysLost: null, customerValueAtRisk: null, bestAlternative: null }, ctx);
    expect(out.confidence).toBe(0.6);
    expect(out.uncertaintyNotes.join(' ')).toContain('partial report');
  });
});

describe('ResponseCoordinationAgent', () => {
  const input = {
    kind: 'SUPPLIER_DELAY' as const,
    disruptionReference: 'DSR-2026-0001',
    supplierName: 'Voltix Electronics',
    materialCode: 'ECU-100',
    delayDays: 12,
    severity: 'CRITICAL',
    poNumber: 'PO-1007',
    shipmentNo: null,
    shipmentQty: 0,
    shortfallQty: 2000,
    shortfallWarehouseCodes: ['WH-PUNE'],
    needByDate: '2026-12-21',
    originalUnitPrice: 42,
    transferCandidates: [{ fromWarehouseCode: 'WH-MUMBAI', toWarehouseCode: 'WH-PUNE', qty: 2000 }],
    bestAlternative: { supplierName: 'Nordic Components', unitPrice: 47, leadTimeDays: 3, procurableQty: 2000, feasible: true },
    rescheduleCandidate: { orderNo: 'PRD-2002', facilityCode: 'PLANT-PUNE', productionLine: 'Line 2', requiredQty: 2000 },
    lineDaysLost: 6.67,
  };

  it('builds options A-D with calculator costs and recommends the transfer', async () => {
    const out = await responseCoordinationAgent.run(input, ctx);
    const costs = Object.fromEntries(out.data.options.map((o) => [o.key, o.estimatedCost]));
    expect(costs).toEqual({ A: 12400, B: 2400, C: 5600, D: 566950 });
    expect(out.data.recommendedOptionKey).toBe('B');
    expect(out.data.narrativeSource).toBe('FALLBACK');
    expect(out.data.options.find((o) => o.key === 'B')?.proposedActions[0]).toEqual({ title: 'Transfer 2,000 units of ECU-100 from WH-MUMBAI to WH-PUNE', ownerDepartment: 'INVENTORY' });
    expect(out.data.options.find((o) => o.key === 'A')?.proposedActions[0]?.title).toContain('Place emergency order with Nordic Components');
    expect(out.data.options.find((o) => o.key === 'D')?.proposedActions[0]?.title).toBe('Reschedule PRD-2002 on Line 2 at PLANT-PUNE');
  });

  it('adds option E and drops A for a transport delay covered by transfer', async () => {
    const out = await responseCoordinationAgent.run({ ...input, kind: 'TRANSPORT_DELAY', shipmentNo: 'SHP-2041', shipmentQty: 1200, shortfallQty: 450, transferCandidates: [{ fromWarehouseCode: 'WH-MUMBAI', toWarehouseCode: 'WH-CHENNAI', qty: 450 }] }, ctx);
    expect(out.data.options.map((o) => o.key)).toEqual(['B', 'C', 'D', 'E']);
    expect(out.data.options.find((o) => o.key === 'E')?.estimatedCost).toBe(3360);
  });

  it('picks the cheapest covering option and falls back sensibly', () => {
    const o = (key: 'A' | 'B', cost: number, feasible: boolean, coveredQty: number) => ({ key, estimatedCost: cost, feasible, coveredQty, timeToRecoverDays: 1 }) as never;
    expect(pickRecommended([o('A', 10, true, 100), o('B', 5, true, 50)], 100)).toBe('A');
    expect(pickRecommended([o('A', 10, false, 100), o('B', 5, true, 50)], 100)).toBe('B');
    expect(pickRecommended([o('A', 10, false, 0), o('B', 5, false, 0)], 100)).toBe('B');
  });
});

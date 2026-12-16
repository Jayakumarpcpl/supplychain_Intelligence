import { Router } from 'express';
import { requirePermission, asyncHandler } from '../middleware/auth';
import { parseInput } from '../middleware/validate';
import { notFound } from '../domain/errors';
import { dashboardSummary, listInventory, listProductionOrders, listPurchaseOrders, SIMULATED_LABEL } from '../services/read-models';
import { toIsoDate } from '../domain/calculators';
import type { RouteDeps } from './deps';
import { emptyQuery, idParams, inventoryQuery } from './schemas';

/** Read-only views: dashboard, suppliers, purchase orders, inventory, production orders, settings. */
export function readRouter({ db }: RouteDeps): Router {
  const r = Router();

  r.get('/dashboard/summary', requirePermission(db, 'dashboard:view'), asyncHandler(async (req, res) => {
    parseInput(emptyQuery, req.query);
    res.json(await dashboardSummary(db));
  }));

  r.get('/suppliers', requirePermission(db, 'suppliers:view'), asyncHandler(async (req, res) => {
    parseInput(emptyQuery, req.query);
    const suppliers = await db.supplier.findMany({
      orderBy: { code: 'asc' },
      include: { _count: { select: { materials: true, disruptions: true } }, purchaseOrders: { select: { status: true } } },
    });
    res.json({
      label: SIMULATED_LABEL,
      items: suppliers.map(({ _count, purchaseOrders, ...s }) => ({
        ...s,
        materialsCount: _count.materials,
        disruptionsCount: _count.disruptions,
        openPurchaseOrders: purchaseOrders.filter((p) => p.status !== 'RECEIVED').length,
      })),
    });
  }));

  r.get('/suppliers/:id', requirePermission(db, 'suppliers:view'), asyncHandler(async (req, res) => {
    const { id } = parseInput(idParams, req.params);
    const supplier = await db.supplier.findUnique({
      where: { id },
      include: {
        materials: { include: { material: true } },
        purchaseOrders: { include: { items: { include: { material: true } } }, orderBy: { expectedDate: 'asc' } },
        disruptions: { orderBy: { createdAt: 'desc' }, select: { id: true, reference: true, severity: true, status: true, delayDays: true, createdAt: true } },
      },
    });
    if (!supplier) throw notFound('Supplier');
    res.json({ label: SIMULATED_LABEL, ...supplier });
  }));

  r.get('/purchase-orders', requirePermission(db, 'purchaseOrders:view'), asyncHandler(async (req, res) => {
    parseInput(emptyQuery, req.query);
    res.json({ label: SIMULATED_LABEL, items: await listPurchaseOrders(db) });
  }));

  r.get('/inventory', requirePermission(db, 'inventory:view'), asyncHandler(async (req, res) => {
    res.json({ label: SIMULATED_LABEL, items: await listInventory(db, parseInput(inventoryQuery, req.query)) });
  }));

  r.get('/production-orders', requirePermission(db, 'production:view'), asyncHandler(async (req, res) => {
    parseInput(emptyQuery, req.query);
    res.json({ label: SIMULATED_LABEL, items: await listProductionOrders(db) });
  }));

  r.get('/settings/assumptions', requirePermission(db, 'reports:view'), asyncHandler(async (req, res) => {
    parseInput(emptyQuery, req.query);
    const org = await db.organisation.findFirst({ include: { settings: { orderBy: { key: 'asc' } } } });
    if (!org) throw notFound('Organisation');
    res.json({
      label: 'SAMPLE ASSUMPTIONS (Simulated demo data)',
      organisation: org.name,
      simulationDate: toIsoDate(org.simulationDate),
      settings: org.settings.map((s) => ({ key: s.key, label: s.label, value: s.value, unit: s.unit, isSampleAssumption: s.isSampleAssumption })),
    });
  }));

  return r;
}

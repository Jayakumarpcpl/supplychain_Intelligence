import { Router } from 'express';
import { asyncHandler, requirePermission } from '../middleware/auth';
import { parseInput } from '../middleware/validate';
import { notFound } from '../domain/errors';
import { advanceRecoveryAction, canUpdateAction, decideRecoveryPlan } from '../services/recovery';
import { SIMULATED_LABEL } from '../services/read-models';
import { hasPermission } from '../config/permissions';
import { currentUser, type RouteDeps } from './deps';
import { actionUpdateBody, decisionBody, emptyQuery, idParams } from './schemas';

const splitLines = (text: string) => text.split('\n').filter(Boolean);

export function recoveryRouter({ db }: RouteDeps): Router {
  const r = Router();

  r.get('/recovery-plans', requirePermission(db, 'recovery:view'), asyncHandler(async (req, res) => {
    parseInput(emptyQuery, req.query);
    const plans = await db.recoveryPlan.findMany({
      orderBy: { createdAt: 'desc' },
      include: { disruption: { include: { supplier: true, material: true } }, options: { where: { recommended: true } }, actions: { select: { status: true } } },
    });
    res.json({
      label: SIMULATED_LABEL,
      items: plans.map((p) => ({
        id: p.id,
        status: p.status,
        recommendedOptionKey: p.recommendedOptionKey,
        approvedOptionKey: p.approvedOptionKey,
        narrativeSource: p.narrativeSource,
        isPartial: p.isPartial,
        createdAt: p.createdAt,
        recommendedOption: p.options[0] ? { title: p.options[0].title, estimatedCost: p.options[0].estimatedCost } : null,
        disruption: { id: p.disruption.id, reference: p.disruption.reference, severity: p.disruption.severity, status: p.disruption.status, supplierName: p.disruption.supplier?.name ?? null, materialCode: p.disruption.material.code },
        actionsCompleted: p.actions.filter((a) => a.status === 'COMPLETED').length,
        actionsTotal: p.actions.length,
      })),
    });
  }));

  r.get('/recovery-plans/:id', requirePermission(db, 'recovery:view'), asyncHandler(async (req, res) => {
    const { id } = parseInput(idParams, req.params);
    const user = currentUser(req);
    const plan = await db.recoveryPlan.findUnique({
      where: { id },
      include: {
        disruption: { include: { supplier: true, material: true, shipment: true } },
        options: { orderBy: { key: 'asc' }, include: { proposedActions: { orderBy: { sequence: 'asc' } } } },
        approvals: { orderBy: { createdAt: 'asc' }, include: { user: { select: { name: true, role: true, email: true } } } },
        actions: { orderBy: { sequence: 'asc' } },
      },
    });
    if (!plan) throw notFound('Recovery plan');
    res.json({
      label: SIMULATED_LABEL,
      ...plan,
      options: plan.options.map((o) => ({ ...o, advantages: splitLines(o.advantages), limitations: splitLines(o.limitations) })),
      actions: plan.actions.map((a) => ({ ...a, canUpdate: a.status !== 'COMPLETED' && canUpdateAction(user, a.ownerDepartment) })),
      canDecide: hasPermission(user.role, 'approvals:decide') && ['PENDING_APPROVAL', 'MODIFICATION_REQUESTED'].includes(plan.status),
      executionNotice: 'No purchase order or external transaction will be executed automatically.',
    });
  }));

  r.post('/recovery-plans/:id/decision', requirePermission(db, 'approvals:decide'), asyncHandler(async (req, res) => {
    const { id } = parseInput(idParams, req.params);
    const body = parseInput(decisionBody, req.body);
    res.json(await decideRecoveryPlan(db, id, currentUser(req), body, req.ip));
  }));

  r.patch('/recovery-actions/:id', requirePermission(db, 'actions:update'), asyncHandler(async (req, res) => {
    const { id } = parseInput(idParams, req.params);
    const { status } = parseInput(actionUpdateBody, req.body);
    res.json(await advanceRecoveryAction(db, id, currentUser(req), status, req.ip));
  }));

  return r;
}

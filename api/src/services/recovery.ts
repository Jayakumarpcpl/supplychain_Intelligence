import type { ActionStatus, Department } from '@prisma/client';
import { departmentForRole } from '../config/permissions';
import type { Db } from '../db/client';
import { badRequest, conflict, forbidden, notFound } from '../domain/errors';
import type { AuthUser } from '../types/auth';
import { writeAudit } from './audit';
import { sendViaSimulatedConnector } from './connectors';
import { notifyDepartments } from './notifications';

export type DecisionInput = { decision: 'APPROVE' | 'REJECT' | 'MODIFY'; optionKey?: string; comment: string };

const DECISION_MAP = { APPROVE: 'APPROVED', REJECT: 'REJECTED', MODIFY: 'MODIFY' } as const;
const PLAN_STATUS = { APPROVE: 'APPROVED', REJECT: 'REJECTED', MODIFY: 'MODIFICATION_REQUESTED' } as const;
const DECIDABLE = ['PENDING_APPROVAL', 'MODIFICATION_REQUESTED'];

/**
 * Records a procurement decision. APPROVE turns the option's proposed actions into RecoveryActions and
 * notifies the owning departments. It never creates a purchase order or any external transaction.
 */
export async function decideRecoveryPlan(db: Db, planId: string, user: AuthUser, input: DecisionInput, ip?: string) {
  const plan = await db.recoveryPlan.findUnique({ where: { id: planId }, include: { options: { include: { proposedActions: true } }, disruption: true } });
  if (!plan) throw notFound('Recovery plan');
  if (!DECIDABLE.includes(plan.status)) throw conflict(`Plan is already ${plan.status}`);
  const option = input.optionKey ? plan.options.find((o) => o.key === input.optionKey) : undefined;
  if (input.decision === 'APPROVE' && !option) throw badRequest('optionKey must be one of the plan options when approving');
  if (input.decision === 'APPROVE' && option && !option.feasible) throw badRequest(`Option ${option.key} is not feasible and cannot be approved`);

  const link = `/recovery/${plan.id}`;
  await db.$transaction(async (tx) => {
    // Conditional status change: a concurrent decision on the same plan matches 0 rows and is rejected.
    const claimed = await tx.recoveryPlan.updateMany({
      where: { id: planId, status: { in: ['PENDING_APPROVAL', 'MODIFICATION_REQUESTED'] } },
      data: { status: PLAN_STATUS[input.decision], approvedOptionKey: input.decision === 'APPROVE' ? (option?.key ?? null) : null },
    });
    if (claimed.count === 0) throw conflict('Plan was already decided by another request');
    await tx.approval.create({ data: { planId, userId: user.id, decision: DECISION_MAP[input.decision], optionKey: option?.key ?? null, comment: input.comment } });
    if (input.decision === 'APPROVE' && option) {
      const actions = [...option.proposedActions].sort((a, b) => a.sequence - b.sequence);
      await tx.recoveryAction.createMany({ data: actions.map((a) => ({ planId, sequence: a.sequence, title: a.title, ownerDepartment: a.ownerDepartment })) });
      await tx.disruption.update({ where: { id: plan.disruptionId }, data: { status: 'IN_RECOVERY' } });
      await notifyDepartments(tx, actions.map((a) => a.ownerDepartment), {
        title: `Recovery actions assigned (${plan.disruption.reference})`,
        message: `Option ${option.key} "${option.title}" was approved by ${user.name}. Your department has recovery actions.`,
        link,
      });
    } else if (input.decision === 'REJECT') {
      await tx.disruption.update({ where: { id: plan.disruptionId }, data: { status: 'REJECTED' } });
    } else {
      await notifyDepartments(tx, ['PROCUREMENT'], { title: `Modification requested (${plan.disruption.reference})`, message: input.comment, link });
    }
    await writeAudit(tx, {
      action: `RECOVERY_PLAN_${PLAN_STATUS[input.decision]}`,
      entityType: 'RecoveryPlan',
      entityId: planId,
      userId: user.id,
      details: { decision: input.decision, optionKey: option?.key ?? null, comment: input.comment, purchaseOrderCreated: false },
      ipAddress: ip ?? null,
    });
  });
  if (input.decision === 'APPROVE' && option) {
    await sendViaSimulatedConnector(
      db,
      { channel: 'ERP_TASK', to: 'ERP task queue', subject: `Approved recovery option ${option.key} for ${plan.disruption.reference}`, body: option.description },
      { userId: user.id, entityType: 'RecoveryPlan', entityId: planId },
    );
  }
  return db.recoveryPlan.findUniqueOrThrow({ where: { id: planId }, include: { actions: { orderBy: { sequence: 'asc' } }, approvals: true } });
}

const NEXT_STATUS: Record<ActionStatus, ActionStatus | null> = { PENDING: 'IN_PROGRESS', IN_PROGRESS: 'COMPLETED', COMPLETED: null };

export function canUpdateAction(user: AuthUser, owner: Department): boolean {
  return user.role === 'ADMIN' || departmentForRole(user.role) === owner;
}

/** Moves an action one step forward (PENDING -> IN_PROGRESS -> COMPLETED). Only the owning department or ADMIN. */
export async function advanceRecoveryAction(db: Db, actionId: string, user: AuthUser, status: ActionStatus, ip?: string) {
  const action = await db.recoveryAction.findUnique({ where: { id: actionId }, include: { plan: { include: { disruption: true } } } });
  if (!action) throw notFound('Recovery action');
  if (!canUpdateAction(user, action.ownerDepartment)) {
    await writeAudit(db, { action: 'PERMISSION_DENIED', entityType: 'RecoveryAction', entityId: actionId, userId: user.id, details: { owner: action.ownerDepartment, role: user.role }, ipAddress: ip ?? null });
    throw forbidden(`Only ${action.ownerDepartment} (or ADMIN) can update this action`);
  }
  if (NEXT_STATUS[action.status] !== status) throw badRequest(`Cannot move action from ${action.status} to ${status}`);
  const moved = await db.recoveryAction.updateMany({
    where: { id: actionId, status: action.status },
    data: { status, startedAt: status === 'IN_PROGRESS' ? new Date() : undefined, completedAt: status === 'COMPLETED' ? new Date() : undefined },
  });
  if (moved.count === 0) throw conflict('Action was updated by another request');
  const updated = await db.recoveryAction.findUniqueOrThrow({ where: { id: actionId } });
  await writeAudit(db, { action: 'RECOVERY_ACTION_UPDATED', entityType: 'RecoveryAction', entityId: actionId, userId: user.id, details: { from: action.status, to: status, title: action.title }, ipAddress: ip ?? null });
  const remaining = await db.recoveryAction.count({ where: { planId: action.planId, status: { not: 'COMPLETED' } } });
  if (remaining === 0) {
    await notifyDepartments(db, ['PROCUREMENT'], {
      title: `All recovery actions complete (${action.plan.disruption.reference})`,
      message: 'The disruption can now be closed with the final outcome.',
      link: `/recovery/${action.planId}`,
    });
  }
  return updated;
}

/** Closes a disruption once every recovery action is complete, recording actual vs estimated cost. */
export async function closeDisruption(db: Db, disruptionId: string, user: AuthUser, input: { finalOutcome: string; actualCost: number }, ip?: string) {
  const disruption = await db.disruption.findUnique({ where: { id: disruptionId }, include: { recoveryPlan: { include: { actions: true, options: true } } } });
  if (!disruption) throw notFound('Disruption');
  if (disruption.status === 'CLOSED') throw conflict('Disruption is already closed');
  const plan = disruption.recoveryPlan;
  if (!plan || plan.status !== 'APPROVED') throw conflict('The recovery plan must be approved before closing');
  if (plan.actions.some((a) => a.status !== 'COMPLETED')) throw conflict('All recovery actions must be completed before closing');
  const estimated = plan.options.find((o) => o.key === plan.approvedOptionKey)?.estimatedCost ?? null;
  const closedNow = await db.disruption.updateMany({
    where: { id: disruptionId, status: { not: 'CLOSED' } },
    data: { status: 'CLOSED', closedAt: new Date(), finalOutcome: input.finalOutcome, actualCost: input.actualCost },
  });
  if (closedNow.count === 0) throw conflict('Disruption is already closed');
  const closed = await db.disruption.findUniqueOrThrow({ where: { id: disruptionId } });
  await writeAudit(db, {
    action: 'DISRUPTION_CLOSED',
    entityType: 'Disruption',
    entityId: disruptionId,
    userId: user.id,
    details: { finalOutcome: input.finalOutcome, actualCost: input.actualCost, estimatedCost: estimated },
    ipAddress: ip ?? null,
  });
  await notifyDepartments(db, ['FINANCE'], { title: `Disruption closed (${disruption.reference})`, message: `Actual cost ${input.actualCost} vs estimate ${estimated ?? 'n/a'}.`, link: `/reports/${disruptionId}` });
  return closed;
}

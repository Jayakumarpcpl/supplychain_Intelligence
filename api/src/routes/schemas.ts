import { z } from 'zod';

export const idParams = z.object({ id: z.string().min(1).max(64) });
export const disruptionIdParams = z.object({ disruptionId: z.string().min(1).max(64) });

export const simulateMessageBody = z.object({
  rawMessage: z.string().trim().min(10).max(5000),
  /** Await the full investigation before responding (used by tests and scripts). */
  wait: z.boolean().optional(),
});

export const decisionBody = z.object({
  decision: z.enum(['APPROVE', 'REJECT', 'MODIFY']),
  optionKey: z.enum(['A', 'B', 'C', 'D', 'E']).optional(),
  comment: z.string().trim().min(3).max(1000),
});

export const actionUpdateBody = z.object({ status: z.enum(['IN_PROGRESS', 'COMPLETED']) });

export const closeDisruptionBody = z.object({
  finalOutcome: z.string().trim().min(3).max(2000),
  actualCost: z.number().min(0).max(1e10),
});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const disruptionQuery = z.object({
  supplierId: z.string().max(64).optional(),
  materialId: z.string().max(64).optional(),
  facilityId: z.string().max(64).optional(),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  status: z.enum(['active', 'closed', 'all']).optional(),
}).strict();

export const inventoryQuery = z.object({
  materialCode: z.string().max(32).optional(),
  warehouseCode: z.string().max(32).optional(),
}).strict();

export const auditQuery = z.object({
  action: z.string().max(64).optional(),
  entityType: z.string().max(64).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
}).strict();

export const emptyQuery = z.object({}).strict();

import type { Prisma } from '@prisma/client';
import type { Db } from '../db/client';

export interface AuditEntry {
  action: string;
  entityType: string;
  entityId?: string | null;
  userId?: string | null;
  details?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}

type AuditWriter = Pick<Db, 'auditLog'>;

const SECRET_KEYS = /password|token|secret|apikey|api_key|authorization/i;

/** Removes secret-looking keys from audit details so they are never persisted. */
export function redactDetails(value: Prisma.InputJsonValue): Prisma.InputJsonValue {
  if (Array.isArray(value)) return value.map((v) => redactDetails(v as Prisma.InputJsonValue));
  if (value && typeof value === 'object') {
    const out: Record<string, Prisma.InputJsonValue> = {};
    for (const [key, v] of Object.entries(value)) {
      if (v === undefined || v === null) continue;
      out[key] = SECRET_KEYS.test(key) ? '[REDACTED]' : redactDetails(v as Prisma.InputJsonValue);
    }
    return out;
  }
  return value;
}

export async function writeAudit(db: AuditWriter, entry: AuditEntry): Promise<void> {
  await db.auditLog.create({
    data: {
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      userId: entry.userId ?? null,
      details: entry.details === undefined ? undefined : redactDetails(entry.details),
      ipAddress: entry.ipAddress ?? null,
    },
  });
}

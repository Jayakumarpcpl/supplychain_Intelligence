import type { Db } from '../db/client';
import { writeAudit } from './audit';

export const SIMULATED_CONNECTOR_NAME = 'Simulated ERP/Email connector';

export interface OutboundMessage {
  channel: 'EMAIL' | 'ERP_TASK';
  to: string;
  subject: string;
  body: string;
}

/**
 * Simulated ERP/Email connector. Nothing is sent to any external system: it only records
 * in the audit log what WOULD have been sent, and says so explicitly.
 */
export async function sendViaSimulatedConnector(
  db: Pick<Db, 'auditLog'>,
  message: OutboundMessage,
  context: { userId: string | null; entityType: string; entityId: string },
): Promise<{ delivered: false; simulated: true; connector: string }> {
  await writeAudit(db, {
    action: 'SIMULATED_CONNECTOR_MESSAGE',
    entityType: context.entityType,
    entityId: context.entityId,
    userId: context.userId,
    details: { connector: SIMULATED_CONNECTOR_NAME, delivered: false, note: 'Not sent: simulated connector (logged only)', ...message },
  });
  return { delivered: false, simulated: true, connector: SIMULATED_CONNECTOR_NAME };
}

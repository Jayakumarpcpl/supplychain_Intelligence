import { Router } from 'express';
import { asyncHandler, requirePermission } from '../middleware/auth';
import { parseInput } from '../middleware/validate';
import { conflict, HttpError } from '../domain/errors';
import { seedDatabase } from '../db/seed-data';
import { SAMPLE_CARRIER_MESSAGE, SAMPLE_SUPPLIER_EMAIL } from '../domain/sample-messages';
import { writeAudit } from '../services/audit';
import { intakeMessage, type IntakeSource } from '../services/intake';
import { SIMULATED_LABEL } from '../services/read-models';
import { currentUser, type RouteDeps } from './deps';
import { startInvestigation } from './disruptions';
import { emptyQuery, simulateMessageBody } from './schemas';

/** Simulated connectors: inbound supplier emails / carrier feeds and the demo reset. */
export function simulateRouter(deps: RouteDeps): Router {
  const { db, orchestrator } = deps;
  const r = Router();

  r.get('/sample-messages', requirePermission(db, 'disruptions:simulate'), (_req, res) => {
    res.json({ label: SIMULATED_LABEL, supplierEmail: SAMPLE_SUPPLIER_EMAIL, carrierMessage: SAMPLE_CARRIER_MESSAGE });
  });

  const simulate = (source: IntakeSource, headline: string) =>
    asyncHandler(async (req, res) => {
      const { rawMessage, wait } = parseInput(simulateMessageBody, req.body);
      const user = currentUser(req);
      let intake;
      try {
        intake = await intakeMessage(deps, { rawMessage, source, user });
      } catch (error) {
        if (error instanceof HttpError) {
          await writeAudit(db, { action: 'SIMULATED_EVENT_REJECTED', entityType: 'DisruptionEvent', userId: user.id, details: { source, reason: error.message }, ipAddress: req.ip });
        }
        throw error;
      }
      await writeAudit(db, {
        action: intake.duplicate ? 'SIMULATED_EVENT_DUPLICATE' : 'SIMULATED_EVENT_RECEIVED',
        entityType: 'Disruption',
        entityId: intake.disruptionId,
        userId: user.id,
        details: { source, reference: intake.reference, parserSource: intake.parserSource },
        ipAddress: req.ip,
      });
      if (!intake.duplicate) {
        const run = startInvestigation(deps, intake.disruptionId, user);
        if (wait) await run;
      }
      res.status(intake.duplicate ? 200 : 201).json({ simulated: true, label: SIMULATED_LABEL, message: headline, ...intake });
    });

  r.post('/supplier-update', requirePermission(db, 'disruptions:simulate'), simulate('SIMULATED_SUPPLIER_EMAIL', 'Critical supplier delivery delay detected.'));
  r.post('/shipment-update', requirePermission(db, 'disruptions:simulate'), simulate('SIMULATED_CARRIER_FEED', 'Shipment delay detected in transit.'));

  r.post('/reset', requirePermission(db, 'demo:reset'), asyncHandler(async (req, res) => {
    parseInput(emptyQuery, req.query);
    if (!deps.demoMode) throw new HttpError(403, 'Demo reset is disabled (set DEMO_MODE=true to enable)');
    const user = currentUser(req);
    const running = await db.disruption.findMany({ where: { investigationStatus: 'RUNNING' }, select: { id: true } });
    if (running.some((d) => orchestrator.isRunning(d.id))) throw conflict('An investigation is running; try the reset again in a few seconds');
    const summary = await seedDatabase(db, { preserveAuditLog: true });
    const actor = await db.user.findUnique({ where: { email: user.email } });
    await writeAudit(db, { action: 'DEMO_RESET', entityType: 'Organisation', userId: actor?.id ?? null, details: { ...summary }, ipAddress: req.ip });
    res.json({ simulated: true, label: SIMULATED_LABEL, message: 'Demo data reset to the initial simulated state.', summary });
  }));

  return r;
}

import { Router, type Response } from 'express';
import { asyncHandler, requirePermission } from '../middleware/auth';
import { parseInput } from '../middleware/validate';
import { notFound } from '../domain/errors';
import { writeAudit } from '../services/audit';
import { closeDisruption } from '../services/recovery';
import { disruptionDetail, investigationView, listDisruptions, SIMULATED_LABEL } from '../services/read-models';
import type { InvestigationEvent } from '../orchestrator/events';
import { currentUser, type RouteDeps } from './deps';
import { closeDisruptionBody, disruptionQuery, emptyQuery, idParams } from './schemas';

const date = (iso?: string, endOfDay = false) => (iso ? new Date(`${iso}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`) : undefined);

function sse(res: Response, event: string, data: unknown): void {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/** Starts an investigation in the background; failures are logged, never thrown to the client. */
export function startInvestigation(deps: RouteDeps, disruptionId: string, user: ReturnType<typeof currentUser>): Promise<unknown> {
  return deps.orchestrator.runInvestigation(disruptionId, user).catch((error: unknown) => {
    deps.logger.error('Investigation failed', { disruptionId, reason: error instanceof Error ? error.message : 'unknown' });
  });
}

export function disruptionsRouter(deps: RouteDeps): Router {
  const { db, orchestrator } = deps;
  const r = Router();

  r.get('/', requirePermission(db, 'disruptions:view'), asyncHandler(async (req, res) => {
    const q = parseInput(disruptionQuery, req.query);
    const items = await listDisruptions(db, { ...q, from: date(q.from), to: date(q.to, true) });
    res.json({ label: SIMULATED_LABEL, items });
  }));

  r.get('/:id', requirePermission(db, 'disruptions:view'), asyncHandler(async (req, res) => {
    const { id } = parseInput(idParams, req.params);
    res.json(await disruptionDetail(db, id));
  }));

  r.get('/:id/investigation', requirePermission(db, 'disruptions:view'), asyncHandler(async (req, res) => {
    const { id } = parseInput(idParams, req.params);
    res.json(await investigationView(db, id, orchestrator.isRunning(id)));
  }));

  r.get('/:id/investigation/stream', requirePermission(db, 'disruptions:view'), asyncHandler(async (req, res) => {
    const { id } = parseInput(idParams, req.params);
    parseInput(emptyQuery, req.query);
    const snapshot = await investigationView(db, id, orchestrator.isRunning(id));
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    sse(res, 'snapshot', snapshot);
    if (!snapshot.isRunning && snapshot.investigationStatus !== 'RUNNING') {
      sse(res, 'done', { type: 'done', disruptionId: id, investigationStatus: snapshot.investigationStatus });
      res.end();
      return;
    }
    const heartbeat = setInterval(() => res.write(': keep-alive\n\n'), 15000);
    const unsubscribe = orchestrator.events.subscribe(id, (event: InvestigationEvent) => {
      sse(res, event.type, event);
      if (event.type === 'done') cleanup();
    });
    function cleanup() {
      clearInterval(heartbeat);
      unsubscribe();
      res.end();
    }
    req.on('close', cleanup);
  }));

  r.post('/:id/investigation/rerun', requirePermission(db, 'investigation:run'), asyncHandler(async (req, res) => {
    const { id } = parseInput(idParams, req.params);
    parseInput(emptyQuery, req.query);
    const user = currentUser(req);
    if (!(await db.disruption.findUnique({ where: { id } }))) throw notFound('Disruption');
    if (orchestrator.isRunning(id)) {
      res.status(202).json({ status: 'ALREADY_RUNNING', disruptionId: id });
      return;
    }
    await writeAudit(db, { action: 'INVESTIGATION_RERUN', entityType: 'Disruption', entityId: id, userId: user.id, ipAddress: req.ip });
    void startInvestigation(deps, id, user);
    res.status(202).json({ status: 'STARTED', disruptionId: id, note: 'Completed agent steps are reused (idempotent); no executions are duplicated.' });
  }));

  r.post('/:id/close', requirePermission(db, 'disruptions:close'), asyncHandler(async (req, res) => {
    const { id } = parseInput(idParams, req.params);
    const body = parseInput(closeDisruptionBody, req.body);
    res.json(await closeDisruption(db, id, currentUser(req), body, req.ip));
  }));

  return r;
}

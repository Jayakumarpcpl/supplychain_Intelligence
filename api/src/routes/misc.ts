import { Router } from 'express';
import { asyncHandler, requirePermission } from '../middleware/auth';
import { parseInput } from '../middleware/validate';
import { notFound } from '../domain/errors';
import { writeAudit } from '../services/audit';
import { impactReport } from '../services/read-models';
import { currentUser, type RouteDeps } from './deps';
import { auditQuery, disruptionIdParams, emptyQuery, idParams } from './schemas';

/** Reports, audit log and the current user's notifications. */
export function miscRouter({ db }: RouteDeps): Router {
  const r = Router();

  r.get('/reports/impact/:disruptionId', requirePermission(db, 'reports:view'), asyncHandler(async (req, res) => {
    const { disruptionId } = parseInput(disruptionIdParams, req.params);
    res.json(await impactReport(db, disruptionId));
  }));

  r.get('/audit-logs', requirePermission(db, 'audit:view'), asyncHandler(async (req, res) => {
    const q = parseInput(auditQuery, req.query);
    const items = await db.auditLog.findMany({
      where: { action: q.action, entityType: q.entityType },
      orderBy: { createdAt: 'desc' },
      take: q.limit,
      include: { user: { select: { email: true, name: true, role: true } } },
    });
    res.json({ items });
  }));

  r.get('/notifications', requirePermission(db, 'notifications:view'), asyncHandler(async (req, res) => {
    parseInput(emptyQuery, req.query);
    const user = currentUser(req);
    const [items, unreadCount] = await Promise.all([
      db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 50 }),
      db.notification.count({ where: { userId: user.id, readAt: null } }),
    ]);
    res.json({ items, unreadCount });
  }));

  r.post('/notifications/read-all', requirePermission(db, 'notifications:view'), asyncHandler(async (req, res) => {
    parseInput(emptyQuery, req.query);
    const user = currentUser(req);
    const result = await db.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
    await writeAudit(db, { action: 'NOTIFICATIONS_READ', entityType: 'Notification', userId: user.id, details: { count: result.count }, ipAddress: req.ip });
    res.json({ updated: result.count });
  }));

  r.post('/notifications/:id/read', requirePermission(db, 'notifications:view'), asyncHandler(async (req, res) => {
    const { id } = parseInput(idParams, req.params);
    const user = currentUser(req);
    const notification = await db.notification.findFirst({ where: { id, userId: user.id } });
    if (!notification) throw notFound('Notification');
    const updated = await db.notification.update({ where: { id }, data: { readAt: notification.readAt ?? new Date() } });
    await writeAudit(db, { action: 'NOTIFICATION_READ', entityType: 'Notification', entityId: id, userId: user.id, ipAddress: req.ip });
    res.json(updated);
  }));

  return r;
}

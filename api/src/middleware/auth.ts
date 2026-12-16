import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Role } from '@prisma/client';
import type { Db } from '../db/client';
import { PERMISSIONS, type Permission } from '../config/permissions';
import { HttpError } from '../domain/errors';
import { toAuthUser, verifyToken } from '../services/auth';
import { writeAudit } from '../services/audit';

type AsyncHandler = (req: Request, res: Response, next: NextFunction) => Promise<void>;

/** Forwards rejected promises from async handlers to the Express error handler. */
export const asyncHandler =
  (fn: AsyncHandler): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

function bearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  return header?.startsWith('Bearer ') ? header.slice(7) : null;
}

/** Verifies the JWT and resolves the user by email, so tokens survive a demo reset. */
export function authenticate(db: Db): RequestHandler {
  return asyncHandler(async (req, _res, next) => {
    const token = bearerToken(req);
    if (!token) throw new HttpError(401, 'Authentication required');
    let email: string;
    try {
      email = verifyToken(token).email;
    } catch {
      throw new HttpError(401, 'Invalid or expired token');
    }
    const user = await db.user.findUnique({ where: { email } });
    if (!user) throw new HttpError(401, 'Invalid or expired token');
    req.user = toAuthUser(user);
    next();
  });
}

function roleGuard(db: Db, allowed: readonly Role[], details: Record<string, string | readonly string[]>): RequestHandler {
  return asyncHandler(async (req, _res, next) => {
    const user = req.user;
    if (!user) throw new HttpError(401, 'Authentication required');
    if (allowed.includes(user.role)) return next();
    await writeAudit(db, {
      action: 'PERMISSION_DENIED',
      entityType: 'Route',
      entityId: `${req.method} ${req.baseUrl}${req.path}`,
      userId: user.id,
      details: { ...details, role: user.role },
      ipAddress: req.ip,
    });
    throw new HttpError(403, `Your role (${user.role}) is not allowed to perform this action`);
  });
}

/** Checks a permission from config/permissions.ts and audits denials. */
export function requirePermission(db: Db, permission: Permission): RequestHandler {
  return roleGuard(db, PERMISSIONS[permission], { permission });
}

/** Role-based guard for routes that do not map to a single permission; audits denials. */
export function requireRole(db: Db, ...roles: Role[]): RequestHandler {
  return roleGuard(db, roles, { requiredRoles: roles });
}

import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import type { Db } from '../db/client';
import { permissionsForRole } from '../config/permissions';
import { asyncHandler, authenticate } from '../middleware/auth';
import { parseInput } from '../middleware/validate';
import { login, signToken } from '../services/auth';
import { writeAudit } from '../services/audit';

export const loginSchema = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(1).max(200),
});

export function authRouter(db: Db, options: { loginRateLimit: number }): Router {
  const router = Router();
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: options.loginRateLimit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many login attempts, try again later' },
  });

  router.post(
    '/login',
    limiter,
    asyncHandler(async (req, res) => {
      const { email, password } = parseInput(loginSchema, req.body);
      try {
        const user = await login(db, email, password);
        await writeAudit(db, { action: 'LOGIN', entityType: 'User', entityId: user.id, userId: user.id, ipAddress: req.ip });
        res.json({ token: signToken(user), user, permissions: permissionsForRole(user.role) });
      } catch (error) {
        await writeAudit(db, { action: 'LOGIN_FAILED', entityType: 'User', details: { email }, ipAddress: req.ip });
        throw error;
      }
    }),
  );

  router.get(
    '/me',
    authenticate(db),
    asyncHandler(async (req, res) => {
      const user = req.user;
      if (!user) throw new Error('authenticate did not set user');
      res.json({ user, permissions: permissionsForRole(user.role) });
    }),
  );

  return router;
}

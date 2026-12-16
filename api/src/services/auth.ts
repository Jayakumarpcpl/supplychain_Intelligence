import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import type { Role } from '@prisma/client';
import { env } from '../config/env';
import type { Db } from '../db/client';
import type { AuthUser } from '../types/auth';
import { HttpError } from '../domain/errors';

const TOKEN_TTL = '8h';

const tokenPayloadSchema = z.object({
  sub: z.string(),
  email: z.string().email(),
  role: z.string(),
});

export function signToken(user: AuthUser, secret: string = env.JWT_SECRET): string {
  return jwt.sign({ email: user.email, role: user.role }, secret, { subject: user.id, expiresIn: TOKEN_TTL });
}

export function verifyToken(token: string, secret: string = env.JWT_SECRET): z.infer<typeof tokenPayloadSchema> {
  const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
  return tokenPayloadSchema.parse(decoded);
}

export function toAuthUser(user: { id: string; email: string; name: string; role: Role }): AuthUser {
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}

/** Returns the authenticated user or throws 401 without revealing which part was wrong. */
export async function login(db: Pick<Db, 'user'>, email: string, password: string): Promise<AuthUser> {
  const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
  const valid = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!user || !valid) throw new HttpError(401, 'Invalid email or password');
  return toAuthUser(user);
}

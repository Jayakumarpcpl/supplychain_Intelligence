import type { ZodType, z } from 'zod';
import { HttpError } from '../domain/errors';

/** Parses the request part with a Zod schema; invalid input becomes a 400 with field issues. */
export function parseInput<S extends ZodType>(schema: S, value: unknown): z.infer<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issues = result.error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message }));
    throw new HttpError(400, 'Invalid request', issues);
  }
  return result.data;
}

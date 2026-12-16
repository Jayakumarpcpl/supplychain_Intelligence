import type { ErrorRequestHandler } from 'express';
import { HttpError } from '../domain/errors';

/** Converts errors to JSON. Unexpected errors are logged by message only (no request bodies or secrets). */
export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  void _next;
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message, details: error.details });
    return;
  }
  if (error instanceof SyntaxError && 'body' in error) {
    res.status(400).json({ error: 'Malformed JSON body' });
    return;
  }
  console.error('Unhandled error:', error instanceof Error ? error.message : 'unknown');
  res.status(500).json({ error: 'Internal server error' });
};

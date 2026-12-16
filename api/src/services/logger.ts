export interface Logger {
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
}

const SECRET_PATTERNS: RegExp[] = [
  /sk-[A-Za-z0-9_-]{8,}/g,
  /Bearer\s+[A-Za-z0-9._-]+/gi,
  /(api[_-]?key|password|secret|token)(["'\s:=]+)[^\s"',}]+/gi,
];

/** Masks API keys, bearer tokens and secret assignments, plus any explicitly known secret values. */
export function redactSecrets(text: string, knownSecrets: string[] = []): string {
  let out = text;
  for (const secret of knownSecrets.filter((s) => s.length >= 4)) out = out.split(secret).join('[REDACTED]');
  out = out.replace(SECRET_PATTERNS[0] as RegExp, '[REDACTED]');
  out = out.replace(SECRET_PATTERNS[1] as RegExp, 'Bearer [REDACTED]');
  out = out.replace(SECRET_PATTERNS[2] as RegExp, '$1$2[REDACTED]');
  return out;
}

export function createLogger(knownSecrets: string[] = [], silent = false): Logger {
  const write = (level: 'info' | 'warn' | 'error', message: string, meta?: Record<string, unknown>) => {
    if (silent) return;
    const line = redactSecrets(meta ? `${message} ${JSON.stringify(meta)}` : message, knownSecrets);
    console[level](`[${level}] ${line}`);
  };
  return {
    info: (m, meta) => write('info', m, meta),
    warn: (m, meta) => write('warn', m, meta),
    error: (m, meta) => write('error', m, meta),
  };
}

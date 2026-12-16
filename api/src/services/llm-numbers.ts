const NUMBER_PATTERN = /\d[\d,]*(?:\.\d+)?/g;

/** Extracts every number written in a text ("2,400" -> 2400, "2026-12-21" -> 2026, 12, 21). */
export function extractNumbers(text: string): number[] {
  return (text.match(NUMBER_PATTERN) ?? [])
    .map((raw) => Number(raw.replace(/,/g, '')))
    .filter((n) => Number.isFinite(n));
}

function collect(value: unknown, out: Set<number>): void {
  if (typeof value === 'number' && Number.isFinite(value)) {
    out.add(value);
    out.add(Math.round(value));
    out.add(Math.round(value * 100) / 100);
    out.add(Math.round(value * 10) / 10);
  } else if (typeof value === 'string') {
    extractNumbers(value).forEach((n) => out.add(n));
  } else if (Array.isArray(value)) {
    value.forEach((v) => collect(v, out));
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach((v) => collect(v, out));
  }
}

export function allowedNumbers(source: unknown): Set<number> {
  const out = new Set<number>();
  collect(source, out);
  return out;
}

/** Returns the numbers in `text` that do not appear in `source` (empty = narrative is grounded). */
export function ungroundedNumbers(text: string, source: unknown): number[] {
  const allowed = allowedNumbers(source);
  return extractNumbers(text).filter((n) => !allowed.has(n));
}

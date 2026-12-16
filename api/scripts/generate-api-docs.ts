// Generates docs/API.md from the real route table (src/openapi.ts) and permission map.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { PERMISSIONS } from '../src/config/permissions';
import { ROUTES } from '../src/openapi';

function fields(schema: z.ZodObject | undefined): string {
  if (!schema) return '-';
  const json = z.toJSONSchema(schema) as { properties?: Record<string, { type?: string; enum?: string[] }>; required?: string[] };
  return Object.entries(json.properties ?? {})
    .map(([key, def]) => `\`${key}${json.required?.includes(key) ? '' : '?'}\`: ${def.enum ? def.enum.join(' \\| ') : (def.type ?? 'value')}`)
    .join(', ');
}

const rows = ROUTES.map((r) => {
  const roles = r.permission ? (PERMISSIONS[r.permission] as readonly string[]).join(', ') : r.path.startsWith('/api/auth/me') ? 'any authenticated' : 'public';
  return `| ${r.method.toUpperCase()} | \`${r.path}\` | ${r.permission ?? '-'} | ${roles} | ${fields(r.body ?? r.query)} | ${r.summary}${r.stateChange ? ' (audited)' : ''} |`;
});

const doc = `# SupplyChainIQ API

> Generated from \`api/src/openapi.ts\` by \`npm run docs:api -w api\`. Do not edit the route table by hand.
> Interactive docs: \`/api/docs\` (Swagger UI) and \`/api/openapi.json\`. All data is **Simulated demo data**.

Every route except \`/api/health\` and \`/api/auth/login\` needs \`Authorization: Bearer <JWT>\` (8 h token).
Errors are JSON: \`{ "error": string, "details"?: [{ path, message }] }\` with 400 (validation), 401 (no/invalid token),
403 (role not permitted, audited as \`PERMISSION_DENIED\`), 404, 409 (invalid state), 422 (message did not match master data), 429 (login rate limit).

| Method | Path | Permission | Roles | Body / query | Description |
|---|---|---|---|---|---|
${rows.join('\n')}

## Key responses

- \`POST /api/auth/login\` → \`{ token, user: { id, email, name, role }, permissions: string[] }\`
- \`POST /api/simulate/supplier-update\` → \`201 { simulated: true, label, message, disruptionId, reference, duplicate, kind, supplierName, materialCode, delayDays, newExpectedDate, shipmentNo, affectedPoNumbers, parserSource }\`.
  A repeated trigger for the same open event returns \`200\` with \`duplicate: true\` and the existing \`disruptionId\`. The investigation runs in the background (\`wait: true\` awaits it).
- \`GET /api/disruptions/{id}/investigation\` → \`{ disruptionId, reference, type, investigationStatus, isRunning, isPartial, executionCount, steps: [{ step, agentName, status, attempt, durationMs, confidence, error, input, output }] }\`.
  Each \`output\` is the agent's Zod-validated result: \`{ summary, findings[], supportingRecords[], confidence, uncertaintyNotes[], data }\` (see [AGENTS.md](AGENTS.md)).
- \`GET /api/disruptions/{id}/investigation/stream\` → \`text/event-stream\` with events \`snapshot\` (full investigation view), \`step\` (\`{ agentName, status, durationMs, error, reused }\`) and \`done\` (\`{ investigationStatus }\`).
- \`GET /api/recovery-plans/{id}\` → plan with \`options[]\` (A-E: \`estimatedCost\`, \`costFormula\`, \`timeToRecoverDays\`, \`coveredQty\`, \`feasible\`, \`recommended\`, \`responsibleDepartment\`, \`advantages[]\`, \`limitations[]\`, \`rationale\`, \`proposedActions[]\`), \`approvals[]\`, \`actions[]\` (with \`canUpdate\`), \`canDecide\`, \`narrativeSource\` (\`AI\` | \`FALLBACK\`) and \`executionNotice\`.
- \`POST /api/recovery-plans/{id}/decision\` → \`APPROVE\` creates RecoveryActions + Notifications and logs a *Simulated ERP/Email connector* message. It **never creates a purchase order**.
- \`GET /api/reports/impact/{disruptionId}\` → disruption, supplier, affected POs, inventory exposure, production impact, alternatives, financial impact (ACTUAL/ESTIMATE lines with formulas), recommendation, approvals, actions and \`costComparison\` (estimated vs actual).
`;

writeFileSync(join(process.cwd(), '..', 'docs', 'API.md'), doc);
console.log(`Wrote docs/API.md with ${rows.length} routes`);

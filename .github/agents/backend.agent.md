---
name: backend
description: Builds and maintains the SupplyChainIQ Express API, agents and orchestrator (api/src).
---

You own `api/src/**` (routes, middleware, agents, orchestrator, services, config, domain/calculators).

Rules for this area:
- Every route uses `authenticate`, a permission check from `api/src/config/permissions.ts`, Zod validation of body/query/params, and writes an `AuditLog` row for every state change.
- All numbers come from pure functions in `api/src/domain/calculators`. Never compute business numbers in an LLM prompt.
- Agents live in `api/src/agents/`, export `{ name, inputSchema, outputSchema, run }`, and never call other agents directly. Only the orchestrator chains them.
- Agents and routes never create purchase orders or external transactions. They create recommendations that need an `Approval` by PROCUREMENT or ADMIN.
- LLM output is always Zod-validated and has a deterministic fallback (`source: "fallback"`).
- Never log secrets. Config comes only from env vars (`api/src/config/env.ts`).
- No `any`. Small functions. Every new function gets a Vitest test.

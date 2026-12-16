# Release notes

## Unreleased

- **Docker Desktop stack**: `docker compose up -d --build` runs PostgreSQL 16, the API (production mode, schema applied and
  simulated data seeded on first start) and the web app behind nginx on http://localhost:8080. PostgreSQL is published on
  host port 5433 by default. New settings: `TRUST_PROXY` (API) and the root `.env` (`JWT_SECRET`, ports, LLM).
- `npm run db:seed -w api -- --if-empty` seeds only an empty database.
- CI builds both Docker images.

## v1.0.0 (2026-12-16) — hackathon release

First complete release of SupplyChainIQ, the supply chain risk & response layer on top of ERP.
All data and connectors are **Simulated demo data**.

### Features

- **Simulated connectors**: a supplier email (`POST /api/simulate/supplier-update`) or a carrier message (`/shipment-update`)
  becomes a validated disruption. Unknown suppliers, materials and shipments are rejected (422). Duplicate triggers are idempotent.
- **Seven agents + orchestrator**: supplier monitoring, purchase order analysis, inventory intelligence, production impact,
  alternative suppliers, risk & financial impact, response coordination. Steps are persisted, idempotent, retried once, and
  degrade to a partial report. Progress streams live over SSE.
- **Deterministic numbers**: every figure comes from unit-tested calculators (100% coverage) and shows its formula and an
  ACTUAL or ESTIMATE label. The LLM (OpenAI, Azure OpenAI, Anthropic or none) only parses messages and writes narratives, is
  Zod-validated, cannot introduce numbers, and always has a deterministic fallback.
- **Human approval**: options A-E (A-D for supplier delays, E for transport delays) with an AI-recommended option. Approve /
  reject / request modification by PROCUREMENT or ADMIN. Approval creates department actions and notifications. **No purchase
  order or external transaction is ever created.**
- **Action tracking and closure**: owners move actions PENDING → IN_PROGRESS → COMPLETED. Procurement closes the disruption with
  the actual cost, and the impact report compares it with the estimate.
- **Web app**: executive dashboard, control tower, live AI investigation timeline, recovery & approval center, printable
  impact report, master data pages, audit log, settings and assumptions. Role-aware navigation; every view has loading, error
  and empty states.
- **Security**: JWT + permission map on every route, strict Zod validation, audit log for every state change and denial,
  helmet, CORS allow-list, login rate limit, bcrypt, secret redaction, production secret checks.
- **Quality**: 123 API tests (unit, agents with seeded data, orchestrator failure and idempotency, end-to-end flow) and 121
  web tests. CI runs lint, typecheck, tests on SQLite and PostgreSQL 16, build, `npm audit`, CodeQL and dependency review.

### Fixed during the final review (Step 12 security review and Step 15 senior review)

| Priority | Issue | Fix |
|---|---|---|
| High | Production accepted the published default JWT secret | The API refuses to start in production with a missing, published or short (< 32 chars) `JWT_SECRET` |
| Medium | PROCUREMENT could reset the demo and wipe the audit log | Reset is ADMIN only, keeps the audit log and needs `DEMO_MODE` (off by default in production) |
| Medium | Concurrent decisions on the same plan could both succeed | Conditional updates; the second request gets 409 (decisions, action updates, close) |
| P1 | A re-run after a partial investigation reported COMPLETED but kept the stale plan | A step is reused only when its input is unchanged; an undecided plan is regenerated |
| P1 | An unexpected error or a restart mid-run left a disruption stuck in RUNNING | Errors mark the run FAILED and emit `done`; interrupted runs are recovered on startup; the UI relies on the server's live flag |
| P2 | SSE stream could miss the `done` event of a run that finished during the snapshot | Subscribe first, buffer, then re-check |
| P2 | MODIFY / REJECT had no tests; docs overstated MODIFY | End-to-end tests added; docs describe MODIFY as "return with comment, plan stays open for a new decision" |
| P3 | Demo guide labels, unused helper, large bundle | Labels corrected, dead code removed, pages lazy-loaded (main chunk 856 kB → 332 kB) |
| — | High npm audit advisories (Zod, Prisma CLI transitive) | Zod 4 + zod-to-openapi 9; npm overrides for `effect` and `deepmerge-ts`; `npm audit` reports 0 |

### Known limitations (roadmap)

- Connectors are simulated: no real mailbox, carrier feed, ERP or email integration.
- "Request modification" returns the plan with a comment. Options are not edited in the app; a re-run regenerates the plan
  only when the underlying data changed.
- Option cost *inputs* are shown on the investigation's agent output; the plan page shows the formula only.
- The Control Tower facility filter is built from loaded investigations (there is no facilities endpoint).
- Open low-severity security items: login response timing can reveal whether an email exists; `/api/docs` is
  unauthenticated; no per-user cap on SSE connections.
- `docs/COPILOT_EVIDENCE.md` has application and CI screenshots; Copilot Chat session screenshots must be added by the team.
- Windows ARM64 needs the Prisma binary engine (configured); Prisma 7 migration is pending upstream support for this setup.

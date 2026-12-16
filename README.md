# SupplyChainIQ

**Enterprise supply chain risk & response platform** (hackathon prototype). SupplyChainIQ is an intelligence layer on top
of ERP, not an ERP replacement: when a supplier or carrier reports a delay, a chain of seven specialised agents investigates
the impact on purchase orders, inventory, production and customers, quantifies the cost, compares recovery options and
hands a recommendation to a procurement manager for approval. Nothing is executed without that approval, and no purchase
order is ever created automatically.

> All data and connectors are **Simulated demo data** (fictional company "Meridian Motors"). See [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md).

## The problem

A single late component (here: the ECU-100 engine control unit) can stop production lines within days. Planners must
work out, under time pressure, which orders are affected, how long stock lasts per site, which customers are at risk,
which approved suppliers can help and what each option costs. SupplyChainIQ does this in seconds with transparent,
deterministic numbers (every figure shows its formula and is labelled ACTUAL or ESTIMATE) and uses an LLM only to read
free-text messages and to explain the recommendation.

## Stack

React + TypeScript + Vite + Tailwind + Recharts (`web/`) · Node + Express + TypeScript (`api/`) · Prisma (SQLite for the
prototype, PostgreSQL-ready schema tested in CI) · Zod · Vitest · JWT.

## Setup (5 commands)

Requires Node.js 22+ and npm 10+.

```bash
git clone <your-fork-url> supplychainiq && cd supplychainiq
npm install
cp api/.env.example api/.env && cp web/.env.example web/.env     # PowerShell: Copy-Item api/.env.example api/.env; Copy-Item web/.env.example web/.env
npm run db:migrate && npm run db:seed                             # creates api/prisma/dev.db with the simulated dataset
npm run dev                                                       # API on http://localhost:4000, web on http://localhost:5173
```

Optional PostgreSQL: `docker compose up -d`, change `provider` in `api/prisma/schema.prisma` to `postgresql` (or use
`npm run db:postgres-schema -w api`) and set `DATABASE_URL` as shown in `api/.env.example`.

LLM (optional): set `LLM_PROVIDER` (`openai` | `azure-openai` | `anthropic`), `LLM_API_KEY`, `LLM_MODEL` (and
`LLM_ENDPOINT` for Azure) in `api/.env`. With `LLM_PROVIDER=none` (default) everything works with deterministic fallbacks
and the UI shows "Generated without AI (fallback)".

> Windows on ARM64: Prisma ships x64 engines only, so the schema uses `engineType = "binary"` (runs under x64 emulation).

## Demo logins

Password for all users: `Demo@1234`

| Role | Email | Can |
|---|---|---|
| ADMIN | admin@meridian.demo | everything, incl. audit log and demo reset |
| PROCUREMENT | procurement@meridian.demo | simulate events, approve/reject plans, close disruptions |
| INVENTORY | inventory@meridian.demo | view, progress inventory actions |
| PRODUCTION | production@meridian.demo | view, progress production actions |
| FINANCE | finance@meridian.demo | view, progress finance actions |
| EXECUTIVE | executive@meridian.demo | read-only dashboards and reports |

The 5-minute demo script is in [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md).

## Tests and quality

```bash
npm test             # API (Vitest + supertest, SQLite test DB) and web tests
npm run lint
npm run typecheck
npm run build
npm run scenario     # prints all 7 agent results for the seeded supplier delay (add "-- transport" for SHP-2041)
```

CI (`.github/workflows/ci.yml`) runs lint, typecheck, tests, build and `npm audit --audit-level=high`, re-runs the API
tests against a PostgreSQL 16 service container, and runs CodeQL and dependency review.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): system, agent flow, ER diagram, security/RBAC model
- [docs/API.md](docs/API.md): every route with method, path, role and request (generated from code); live docs at `/api/docs`
- [docs/AGENTS.md](docs/AGENTS.md): each agent's responsibility, data, schema, boundaries, deterministic vs LLM
- [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md): presentation narrative and click-by-click script
- [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md): simulated data, sample cost assumptions, mocked vs real
- [docs/COPILOT_ALIGNMENT.md](docs/COPILOT_ALIGNMENT.md): how GitHub Copilot was used
- [docs/RELEASE_NOTES.md](docs/RELEASE_NOTES.md): v1.0.0 release notes, review fixes and known limitations
- [docs/COPILOT_EVIDENCE.md](docs/COPILOT_EVIDENCE.md): screenshot checklist for the hackathon evidence (to be filled in)

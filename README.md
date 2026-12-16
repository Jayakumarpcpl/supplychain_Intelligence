# SupplyChainIQ

[![CI](https://github.com/Jayakumarpcpl/supplychain_Intelligence/actions/workflows/ci.yml/badge.svg)](https://github.com/Jayakumarpcpl/supplychain_Intelligence/actions/workflows/ci.yml)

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

## Run with Docker Desktop (PostgreSQL + API + web)

The quickest way to run the full stack. Requires Docker Desktop (Linux containers; x64 and ARM64 both work).

```bash
git clone https://github.com/Jayakumarpcpl/supplychain_Intelligence.git && cd supplychain_Intelligence
cp .env.example .env            # PowerShell: Copy-Item .env.example .env
# set JWT_SECRET in .env (>= 32 random chars):  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
docker compose up -d --build
```

Open **http://localhost:8080** (Swagger: http://localhost:8080/api/docs).

| Container | Image | What it does | Host port |
|---|---|---|---|
| `db` | `postgres:16` | PostgreSQL database (volume `pgdata`, survives restarts) | `5433` (`POSTGRES_PORT`) |
| `api` | `api/Dockerfile` (Node 22) | Applies the schema to PostgreSQL (`prisma db push`), seeds the simulated data **only if the database is empty**, starts the API with `NODE_ENV=production` and `DEMO_MODE=true` | internal only |
| `web` | `web/Dockerfile` (nginx) | Serves the built React app and proxies `/api` (incl. the live SSE stream) to the API | `8080` (`WEB_PORT`) |

Useful commands: `docker compose ps`, `docker compose logs -f api`, `docker compose down` (keeps data),
`docker compose down -v` (also deletes the database volume). Reset the demo data from the UI as ADMIN (**Reset demo**).
Database only, for local development against PostgreSQL: `docker compose up -d db` (then use
`postgresql://supplychainiq:supplychainiq@localhost:5433/supplychainiq`).

## Local development setup (5 commands)

Requires Node.js 22+ and npm 10+. Uses SQLite (`api/prisma/dev.db`), no Docker needed.

```bash
git clone https://github.com/Jayakumarpcpl/supplychain_Intelligence.git && cd supplychain_Intelligence
npm install
cp api/.env.example api/.env && cp web/.env.example web/.env     # PowerShell: Copy-Item api/.env.example api/.env; Copy-Item web/.env.example web/.env
npm run db:migrate && npm run db:seed                             # creates api/prisma/dev.db with the simulated dataset
npm run dev                                                       # API on http://localhost:4000, web on http://localhost:5173
```

The schema is PostgreSQL-ready: `npm run db:postgres-schema -w api` writes a PostgreSQL copy of the schema (used by the
Docker image and CI).

LLM (optional): set `LLM_PROVIDER` (`openai` | `azure-openai` | `anthropic`), `LLM_API_KEY`, `LLM_MODEL` (and
`LLM_ENDPOINT` for Azure) in `api/.env` (local) or in the root `.env` (Docker). With `LLM_PROVIDER=none` (default)
everything works with deterministic fallbacks and the UI shows "Generated without AI (fallback)".

> Windows on ARM64: Prisma ships x64 Windows engines only, so the schema uses `engineType = "binary"` (runs under x64
> emulation locally; the Docker image uses native Linux ARM64/x64 engines).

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
- [docs/COPILOT_EVIDENCE.md](docs/COPILOT_EVIDENCE.md): application screenshots, verification results, CI run and Copilot session checklist

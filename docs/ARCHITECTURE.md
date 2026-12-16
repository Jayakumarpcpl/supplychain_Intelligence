# SupplyChainIQ architecture

SupplyChainIQ is an **intelligence layer on top of ERP**: it reads supply chain records, investigates disruptions with a
chain of specialised agents and produces recommendations. It never writes purchase orders or external transactions;
execution needs a human approval. All data and connectors in this prototype are **Simulated demo data**.

## System architecture

```mermaid
flowchart LR
  subgraph Browser
    WEB["React web app (web/)<br/>Vite, Tailwind, Recharts, React Query"]
  end
  subgraph API["Node + Express API (api/)"]
    MW["helmet, CORS, rate limit<br/>authenticate (JWT) + requirePermission<br/>Zod validation"]
    ROUTES["REST routes + SSE stream<br/>OpenAPI /api/docs"]
    INTAKE["Intake service<br/>(simulated connectors)"]
    ORCH["Orchestrator<br/>fixed agent graph, idempotent steps"]
    AGENTS["7 agents<br/>(read-only DataReader)"]
    CALC["Deterministic calculators<br/>domain/calculators"]
    LLM["LLM service<br/>openai | azure-openai | anthropic | none<br/>+ deterministic fallbacks"]
    REC["Recovery service<br/>approvals, actions, notifications"]
    CONN["Simulated ERP/Email connector<br/>(logs only, sends nothing)"]
    AUDIT["Audit log writer"]
  end
  DB[("Prisma<br/>SQLite (local dev)<br/>PostgreSQL 16 (Docker, CI)")]
  EXT["LLM provider (optional)"]

  WEB -- "JWT, JSON, SSE" --> MW --> ROUTES
  ROUTES --> INTAKE --> AGENTS
  ROUTES --> ORCH --> AGENTS --> CALC
  AGENTS --> LLM -. "parse email / write narrative" .-> EXT
  ROUTES --> REC --> CONN
  REC --> AUDIT
  ROUTES --> AUDIT
  AGENTS -- "read" --> DB
  ORCH -- "AgentExecution, results" --> DB
  REC --> DB
  AUDIT --> DB
```

Key rules enforced in code:

| Rule | Where |
|---|---|
| Every number comes from pure functions, never from an LLM | `api/src/domain/calculators/*` (100% test coverage) |
| LLM only parses messages and writes narratives; output is Zod-validated with a template fallback; narrative numbers must be a subset of the input numbers | `api/src/services/llm.ts`, `llm-numbers.ts`, `llm-fallback.ts` |
| Agents get a read-only data reader, never the Prisma client | `api/src/agents/data-reader.ts`, `AgentContext` in `agents/types.ts` |
| Agents never call each other; only the orchestrator chains them | `api/src/orchestrator/orchestrator.ts` |
| No purchase order is ever created by agents or approvals | `api/src/services/recovery.ts`, asserted in `api/tests/scenario.e2e.test.ts` |
| Every route: authenticate + permission + Zod; state changes are audited | `api/src/app.ts`, `routes/*.ts`, `services/audit.ts` |

## Deployment (Docker Desktop)

```mermaid
flowchart LR
  USER["Browser"] -- "http://localhost:8080" --> WEBC
  subgraph Compose["docker compose (project supplychainiq)"]
    WEBC["web<br/>nginx: React build + /api proxy<br/>(SSE unbuffered)"] -- "http://api:4000" --> APIC
    APIC["api<br/>Node 22, NODE_ENV=production<br/>prisma db push + seed if empty"] -- "postgresql://db:5432" --> DBC
    DBC[("db<br/>postgres:16<br/>volume pgdata")]
  end
  DEV["local tools"] -. "localhost:5433" .-> DBC
```

`docker-compose.yml` builds `api/Dockerfile` and `web/Dockerfile` from the repository root. The API container generates
the PostgreSQL copy of the Prisma schema at build time, applies it on start (`npm run start:docker`) and seeds the
simulated data only when the database is empty, so demo progress survives restarts. Only the web container is published
(port 8080); nginx forwards client IPs (`TRUST_PROXY=uniquelocal`) so the login rate limit and audit log see real addresses.
Secrets come from the root `.env` (`JWT_SECRET` is required; the API refuses to start in production without a strong one).

## Multi-agent flow

```mermaid
flowchart TD
  MSG["Simulated supplier email / carrier message"] --> A1
  A1["1. SupplierMonitoringAgent<br/>parse (LLM or regex) + validate supplier, material, shipment"] -->|"Disruption + DisruptionEvent (intake service)"| A2
  A2["2. PurchaseOrderAnalysisAgent<br/>affected open POs, delayed value"] --> A3
  A3["3. InventoryIntelligenceAgent<br/>available stock, days of cover, stockout, shortfall, transfers"] --> A4 & A5
  A4["4. ProductionImpactAgent<br/>production orders, customer orders at risk, line-days"] --> A6
  A5["5. AlternativeSupplierAgent<br/>rankAlternatives (unapproved = ineligible)"] --> A6
  A6["6. RiskFinancialAgent<br/>severity + ACTUAL / ESTIMATE cost lines"] --> A7
  A7["7. ResponseCoordinationAgent<br/>options A-E from calculators, LLM narrative"] --> PLAN
  PLAN["RecoveryPlan PENDING_APPROVAL"] --> APPROVAL{"Procurement decision"}
  APPROVAL -->|APPROVE| ACTIONS["RecoveryActions + Notifications<br/>(no PO created)"]
  APPROVAL -->|REJECT| HIST["Approval history"]
  APPROVAL -->|MODIFY| REWORK["Plan returned with comment<br/>(stays open for a new decision)"]
  ACTIONS --> CLOSE["Close disruption: actual vs estimated cost"]
```

Orchestrator behaviour (`api/src/orchestrator`):

- **Idempotency**: each step has `idempotencyKey = disruptionId:agentName:version` (unique). A COMPLETED step is reused on
  re-run when its input is unchanged; if upstream results changed (e.g. a previously failed step now succeeds) it re-runs on the
  same row, and an undecided plan is regenerated. Decided plans are never changed. Duplicate simulation triggers return the existing disruption.
- **Failure handling**: one retry per step, then `FAILED`. Steps whose required inputs are missing are `SKIPPED`; optional
  inputs (production impact, alternatives) degrade the report to `PARTIAL` instead of failing it.
- **Crash safety**: an unexpected error marks the run FAILED and emits `done`; on startup, runs interrupted by a restart are marked FAILED so they can be re-run.
- **Live progress**: `InvestigationEvents` emits `step`/`done` events, streamed by `GET /api/disruptions/:id/investigation/stream` (SSE).
- **Persistence**: `AgentExecution` (+ `AgentFinding`) per step, then `AffectedPurchaseOrder`, `AlternativeSupplierRecommendation`,
  `RiskAssessment` and a `RecoveryPlan` with `RecoveryOption` + `ProposedAction` rows.

## Data model (Prisma)

```mermaid
erDiagram
  Organisation ||--o{ OrganisationSetting : "sample assumptions"
  Organisation ||--o{ User : has
  Supplier ||--o{ SupplierMaterial : offers
  Material ||--o{ SupplierMaterial : "sourced via"
  Supplier ||--o{ PurchaseOrder : receives
  PurchaseOrder ||--o{ PurchaseOrderItem : contains
  Material ||--o{ PurchaseOrderItem : ordered
  PurchaseOrder ||--o{ Shipment : "shipped as"
  Warehouse ||--o{ Shipment : destination
  Warehouse ||--o{ Inventory : stores
  Material ||--o{ Inventory : stocked
  ProductionFacility ||--o{ Warehouse : "served by"
  ProductionFacility ||--o{ ProductionOrder : runs
  ProductionOrder ||--o{ ProductionMaterialRequirement : needs
  Material ||--o{ ProductionMaterialRequirement : "required in"
  ProductionOrder ||--o{ CustomerOrder : fulfils
  Supplier ||--o{ Disruption : "reported by"
  Material ||--o{ Disruption : affects
  Shipment ||--o{ Disruption : "transport delay"
  Disruption ||--o{ DisruptionEvent : "raw message"
  Disruption ||--o{ AffectedPurchaseOrder : impacts
  PurchaseOrder ||--o{ AffectedPurchaseOrder : "affected"
  Disruption ||--o{ AgentExecution : investigated
  AgentExecution ||--o{ AgentFinding : produces
  Disruption ||--o| RiskAssessment : assessed
  Disruption ||--o{ AlternativeSupplierRecommendation : alternatives
  Disruption ||--o| RecoveryPlan : "plan"
  RecoveryPlan ||--o{ RecoveryOption : "options A-E"
  RecoveryOption ||--o{ ProposedAction : proposes
  RecoveryPlan ||--o{ Approval : decided
  RecoveryPlan ||--o{ RecoveryAction : executes
  User ||--o{ Approval : decides
  User ||--o{ Notification : receives
  User ||--o{ AuditLog : performs
```

The schema is normalised (relations, unique constraints, indexes, `createdAt`/`updatedAt`). JSON columns are used only for
agent input/output logs, the parsed event log and audit details. The prototype runs on SQLite; CI generates a copy with
`provider = "postgresql"` (`npm run db:postgres-schema -w api`) and runs the full API test suite against PostgreSQL 16.

## Security and RBAC model

```mermaid
flowchart LR
  REQ["Request"] --> H["helmet + CORS allow-list<br/>JSON body limit 100kb"]
  H --> L{"/api/auth/login?"}
  L -- yes --> RL["rate limit (LOGIN_RATE_LIMIT / 15 min)<br/>Zod body, bcrypt compare"] --> JWT["JWT HS256, 8 h"]
  L -- no --> AUTH["authenticate: verify JWT, load user"]
  AUTH --> PERM["requirePermission(permission)<br/>config/permissions.ts"]
  PERM -- denied --> D403["403 + audit PERMISSION_DENIED"]
  PERM -- allowed --> ZOD["Zod: params, query (strict), body"]
  ZOD --> HANDLER["handler"] --> AUD["audit log for state changes"]
```

| Permission | Roles |
|---|---|
| dashboard, suppliers, purchase orders, inventory, production, disruptions, recovery, reports, notifications: view | all roles |
| `disruptions:simulate`, `investigation:run`, `disruptions:close` | ADMIN, PROCUREMENT |
| `demo:reset` (only when `DEMO_MODE` is on; default off in production; keeps the audit log) | ADMIN |
| `approvals:decide` | ADMIN, PROCUREMENT |
| `actions:update` | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE (and only for actions owned by the user's department, unless ADMIN) |
| `audit:view` | ADMIN |

Secrets come only from environment variables (`api/src/config/env.ts`); in production the API refuses to start with a missing, published or short (< 32 chars) `JWT_SECRET`. Approval decisions, action updates and closing use conditional updates, so concurrent requests cannot double-decide. Logs pass through `redactSecrets`, audit details
through `redactDetails`; passwords are bcrypt hashes. The web app holds no keys; its only setting is `VITE_API_URL`.

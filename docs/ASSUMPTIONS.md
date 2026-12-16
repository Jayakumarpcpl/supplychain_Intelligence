# Assumptions, simulated data and what is mocked

**Everything in this prototype runs on Simulated demo data.** Meridian Motors, its suppliers, customers, orders and prices
are fictional and created by `api/src/db/seed-data.ts`. No real company data is used.

## Simulated data

| Area | Simulated records |
|---|---|
| Organisation | Meridian Motors (automobile manufacturer), simulation date **2026-12-16** used as "today" so numbers are reproducible |
| Users | 6 demo users, one per role, password `Demo@1234` (bcrypt hashed) |
| Suppliers | 10, including Voltix Electronics (original ECU-100 supplier, USD 42), Nordic Components (APPROVED, USD 47, 3 days, 4,000 units), Sakura Micro (APPROVED, USD 44, 9 days, 6,000 units), QuickChip Trading (PENDING, USD 39, 2 days — shown but never eligible) |
| Materials | 15, including ECU-100 Engine Control Unit |
| Purchase orders | 20, including PO-1007 (Voltix, 5,000 ECU-100, expected 2026-12-22, OPEN) and PO-1011 (Sakura, 1,200 ECU-100 to WH-CHENNAI, expected 2026-12-19) |
| Warehouses | WH-PUNE 2,400 / 800 reserved (300/day), WH-CHENNAI 3,100 / 2,500 reserved (150/day), WH-MUMBAI 4,000 / 500 reserved (no consumption, surplus) |
| Production | 2 facilities, 10 production orders (PRD-2001..2004 use ECU-100), 8 customer orders (CO-5001 HIGH, USD 1,250,000, commitment 2026-12-24) |
| Shipments | 6, including SHP-2041 (sea freight, PO-1011, to WH-CHENNAI, planned 2026-12-19) |
| Inbound messages | Sample supplier email and carrier message in `api/src/domain/sample-messages.ts` |

## SAMPLE ASSUMPTIONS (organisation settings)

Stored in `OrganisationSetting` rows with `isSampleAssumption = true` and shown in the UI. Cost lines that use them are labelled **ESTIMATE**.

| Setting | Value |
|---|---|
| Standard freight | USD 1.20 / unit |
| Expedited freight | USD 4.00 / unit |
| Production downtime cost | USD 85,000 / production-line-day |
| Inter-warehouse transfer lead time | 2 days |
| Partial delivery lead time (original supplier) | 5 days |
| Air freight / re-route lead time | 2 days |

## Modelling simplifications

- Supplier delays: stock must last for the reported delay (`coverageGapDays = max(0, delayDays − daysOfCover)`), where cover
  includes on-time incoming supply. Transport delays: stock at the destination must last until the revised arrival date.
- `lineDaysLost` = sum of coverage gap days per facility (one line-equivalent idle per uncovered day).
- A customer order is at risk when its production order due date plus the facility gap is after the commitment date.
- Severity rule is documented in `api/src/domain/calculators/severity.ts`.

## What is mocked vs real

| Component | Status |
|---|---|
| Supplier email inbox, carrier feed | **Simulated connector**: messages are pasted/sent via `POST /api/simulate/*` |
| ERP / email outbound | **Simulated ERP/Email connector**: approvals log what *would* be sent (`SIMULATED_CONNECTOR_MESSAGE` audit entry). Nothing is sent, and no purchase order is created anywhere |
| LLM | Real provider calls (OpenAI, Azure OpenAI, Anthropic) when configured; with `LLM_PROVIDER=none` or on any failure the deterministic regex parser and template narrative are used and labelled "Fallback" |
| Calculations, agents, orchestrator, RBAC, audit log, approvals, notifications | Real, implemented and tested |
| Database | Real: SQLite for local development; PostgreSQL 16 in the Docker Desktop stack (`docker compose up`) and in CI |

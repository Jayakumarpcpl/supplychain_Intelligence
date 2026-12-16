# Copilot evidence

Screenshots and run results for the hackathon. All application screenshots were captured from the **Docker Desktop
stack** (`docker compose up -d --build`, PostgreSQL 16 + API + nginx web on http://localhost:8080) with
`LLM_PROVIDER=none`, so every narrative shows the deterministic fallback. All data is **Simulated demo data**.

## Application walkthrough (supplier delay scenario)

| # | Step | Screenshot |
|---|---|---|
| 1 | Login with one-click demo accounts per role | ![Login](evidence/01-login.png) |
| 2 | Control tower → **Simulate supplier delay** with the sample Voltix email (PO-1007, ECU-100, 12 days) | ![Simulate supplier email](evidence/02-simulate-supplier-email.png) |
| 3 | AI risk investigation streaming live over SSE, with the toast *"Critical supplier delivery delay detected."* | ![Investigation live](evidence/03-investigation-live.png) |
| 4 | All 7 agents completed (full page) | ![Investigation complete](evidence/04-investigation-complete.png) |
| 5 | Inventory Intelligence Agent: Pune 1,600 available / 5.33 days, Chennai 600 / 4 days, Mumbai surplus 3,500 | ![Inventory](evidence/05-inventory-days-of-cover.png) |
| 6 | Alternative suppliers: Nordic rank 1, Sakura too slow, QuickChip ineligible (PENDING) | ![Alternatives](evidence/06-alternative-suppliers.png) |
| 7 | Financial impact, each line tagged ACTUAL or ESTIMATE with its formula | ![Financial impact](evidence/07-financial-impact-actual-estimate.png) |
| 8 | Recovery options A-D, Option B AI-recommended, narrative badge "Generated without AI (fallback)" | ![Recovery options](evidence/08-recovery-options.png) |
| 9 | Approval dialog: *"No purchase order or external transaction will be executed automatically."* | ![Approval dialog](evidence/09-approval-no-po-notice.png) |
| 10 | Action tracker with owner departments and approval history | ![Action tracker](evidence/10-action-tracker.png) |
| 11 | Business impact report after closure: estimated vs actual cost | ![Impact report](evidence/11-impact-report.png) |
| 12 | Notifications bell (all recovery actions complete) | ![Notifications](evidence/12-notifications.png) |
| 13 | Executive dashboard: KPIs, ESTIMATE exposure, charts | ![Dashboard](evidence/13-executive-dashboard.png) |
| 14 | OpenAPI / Swagger docs generated from the Zod schemas | ![Swagger](evidence/14-swagger-api-docs.png) |
| 15 | Audit log (ADMIN): logins, simulation, approval, action updates, simulated connector, closure | ![Audit log](evidence/15-audit-log.png) |

## Automated verification

| Check | Result |
|---|---|
| API tests (`npm test -w api`, Vitest + supertest, SQLite) | 124 passed |
| API tests against PostgreSQL 16 (CI `test-postgres` job, also run locally in a `node:22` container) | 119 passed at v1.0.0; runs on every push |
| Web tests (`npm test -w web`) | 121 passed |
| Calculator coverage | 100% statements / branches / functions / lines |
| `npm audit --audit-level=high` | 0 vulnerabilities |
| Docker stack end-to-end through nginx (login → simulate → SSE → approve) | Investigation completed in ~4 s; 20 purchase orders before and after (none created) |
| GitHub Actions CI | Green: all jobs passed ([run #1](https://github.com/Jayakumarpcpl/supplychain_Intelligence/actions/runs/49857868558)) |

## GitHub Actions CI

First run on push of `main` ([run #1](https://github.com/Jayakumarpcpl/supplychain_Intelligence/actions/runs/49857868558)): **Success** in 1m 19s. Lint/typecheck/tests/build/audit, API tests on PostgreSQL 16, Docker image build and CodeQL all passed; dependency review runs on pull requests only.

![GitHub Actions CI](evidence/16-github-actions-ci.png)

## Copilot sessions (add from VS Code)

These come from the Copilot Chat window and have to be captured by the team (they are not part of the application).

| Step | What to capture | Screenshot |
|---|---|---|
| 0 | `.github/copilot-instructions.md` applied; custom agents (backend, frontend, database, testing) in the agent picker | _add `evidence/copilot-00-agents.png`_ |
| 1-8 | Agent mode building the scaffold, schema, agents and API | _add `evidence/copilot-01-agent-mode.png`_ |
| 9-10 | `frontend` custom agent building the web app in the background | _add `evidence/copilot-09-frontend-agent.png`_ |
| 12 | Security review findings table and fixes | _add `evidence/copilot-12-security-review.png`_ |
| 15 | Final code review findings and v1.0.0 release notes | _add `evidence/copilot-15-code-review.png`_ |

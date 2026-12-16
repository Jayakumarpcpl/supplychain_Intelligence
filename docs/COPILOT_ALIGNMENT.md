# GitHub Copilot alignment

How SupplyChainIQ was built with GitHub Copilot and how it maps to the hackathon themes. Screenshot placeholders refer to
[COPILOT_EVIDENCE.md](COPILOT_EVIDENCE.md).

## How we used Copilot

| Copilot capability | What we did | Evidence |
|---|---|---|
| **Agent mode** | The whole repo was built step by step from a prompt pack (scaffold → schema → seed → auth → calculators → agents → LLM → API → UI → tests → docs), with a checkpoint after each step | _Screenshot: agent mode session_ |
| **Repository custom instructions** | `.github/copilot-instructions.md` encodes the non-negotiable rules: numbers only from calculators, LLM only for parsing/narratives with Zod + fallback, agents never create POs, every route authenticated/validated/audited, "Simulated demo data" labels | _Screenshot: instructions applied_ |
| **Custom agents** | `.github/agents/backend`, `frontend`, `database`, `testing` agents own their folders and rules. The frontend was built by the `frontend` agent against the finished API contract while the main session wrote tests and docs in parallel | _Screenshot: agent picker_ |
| **Generated tests** | Vitest suites for calculators (100% coverage), LLM service (mocked providers), every agent against the seeded DB, orchestrator failure/idempotency, end-to-end API flow (login → simulate → investigate → approve → actions → close) and the web components | _Screenshot: test run_ |
| **Code review** | A Copilot security-review agent reviewed every route for auth, validation, audit, secrets and PO creation; findings were fixed. A final senior-review pass is recorded in the release notes | _Screenshot: review findings_ |
| **GitHub Actions** | CI runs lint, typecheck, tests (SQLite and PostgreSQL 16 service container), build, `npm audit`, CodeQL and dependency review | _Screenshot: green CI run_ |

## AI and agentic innovation

- Seven single-purpose agents with Zod input/output contracts, orchestrated as a fixed dependency graph
  (1 → 2 → 3 → (4 ∥ 5) → 6 → 7) with idempotent, retried, persisted steps and live progress over SSE.
- **Trustworthy AI by design**: the LLM never produces numbers. A grounding check rejects any narrative containing a number
  that is not in the structured input, and every LLM path has a deterministic fallback, so the demo works with no key.
- Human-in-the-loop: recommendations need an approval by an authorised role; approvals create tracked actions, not transactions.

## Application modernisation

SupplyChainIQ sits **on top of** existing ERP. Inbound (supplier email, carrier feed) and outbound (ERP task, email)
integrations go through connector functions (`api/src/services/intake.ts`, `api/src/services/connectors.ts`) that are
simulated today and can be swapped for real ERP/EDI/email adapters without touching agents or calculators.

## DevSecOps

JWT + role permission map on every route, Zod validation (strict queries), audit log of logins, denials and every state
change, helmet, CORS allow-list, login rate limiting, bcrypt, secret redaction in logs and audit details, env-only
config, `npm audit` (0 high findings; transitive Prisma CLI advisories fixed with npm overrides), CodeQL, dependency review.

## Engineering productivity

A typed monorepo with one `npm run dev` (or `docker compose up -d --build` for PostgreSQL + API + web), reproducible seed data, a one-command scenario runner (`npm run scenario`),
generated API docs (`npm run docs:api -w api`, Swagger at `/api/docs`) and a single CI workflow.

## Partner business innovation

The connector interface (inbound message → structured event, outbound approved action → partner system) is the extension
point for partners: an ERP vendor, logistics provider or supplier portal can plug in its own adapter, and the same agents,
calculators and approval workflow apply. The cost assumptions are organisation settings, so each customer can configure them.

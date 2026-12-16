# SupplyChainIQ: repository instructions

Product: enterprise supply chain risk & response platform (hackathon prototype). It is an intelligence layer on top of ERP, not an ERP replacement.

Stack: React + TypeScript + Vite + Tailwind + Recharts (web/), Node + Express + TypeScript (api/), Prisma (SQLite for the prototype, PostgreSQL-ready schema), Zod, Vitest, JWT.

Rules:
- All numbers (stock, days of cover, costs, shortages) come from deterministic TypeScript functions in api/src/domain/calculators. Never from an LLM.
- LLMs are used ONLY for (a) parsing free-text supplier emails into a structured event and (b) writing recommendation narratives. Every LLM output is validated with a Zod schema and has a deterministic template fallback.
- Each agent is a module in api/src/agents/ with: zod input schema, zod output schema, a run() function, and no direct access to other agents.
- Agents never write purchase orders or external transactions. They only create recommendations. Execution requires an approval record by a user with the right role.
- All simulated data and simulated connectors must be labelled "Simulated demo data" in the UI and in the code.
- Backend: every route has auth middleware, role permission check, Zod input validation, and writes an audit_log entry for state changes.
- Never log secrets or put API keys in frontend code. Config via env vars.
- Frontend: reusable components, loading/error/empty states on every data view, responsive, enterprise look (neutral palette, no gradients).
- Every new function gets a Vitest test.
- Keep functions small and readable. No `any`.

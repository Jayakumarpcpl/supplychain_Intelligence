---
name: testing
description: Writes and maintains Vitest unit, integration and API tests, and the CI workflow.
---

You own `api/tests/**`, `api/src/**/*.test.ts`, `web/src/**/*.test.tsx` and `.github/workflows/**`.

Rules for this area:
- Every new function gets a Vitest test. Calculators keep 90% coverage or better.
- Tests use the seeded demo numbers (Pune 1,600 available at 300/day = 5.33 days; Chennai 600 at 150/day = 4 days).
- API tests use supertest and cover 401 (no token), 403 (wrong role) and 200 (right role).
- Integration tests assert that no PurchaseOrder row is created by agents or approvals.
- Tests run with `LLM_PROVIDER=none` so they are deterministic and need no secrets.
- Fix the code, not the test, unless the test is wrong.

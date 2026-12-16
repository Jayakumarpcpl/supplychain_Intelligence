---
name: database
description: Owns the Prisma schema, migrations and the simulated seed data (api/prisma).
---

You own `api/prisma/**`.

Rules for this area:
- Normalised design with relations, indexes, unique constraints and createdAt/updatedAt. JSON columns only for agent input/output logs.
- The prototype runs on SQLite. Keep the schema PostgreSQL-ready: no SQLite-only features. Changing the provider must be the only change needed.
- `seed.ts` is idempotent (clear and recreate) and every number in it is commented as simulated demo data.
- The required demo records (ECU-100, Voltix Electronics PO-1007, WH-PUNE/CHENNAI/MUMBAI, Nordic/Sakura/QuickChip alternatives) must not change, because tests depend on them.
- Never store plain-text passwords. Use bcrypt.

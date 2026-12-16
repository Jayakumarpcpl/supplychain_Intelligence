# SupplyChainIQ API

> Generated from `api/src/openapi.ts` by `npm run docs:api -w api`. Do not edit the route table by hand.
> Interactive docs: `/api/docs` (Swagger UI) and `/api/openapi.json`. All data is **Simulated demo data**.

Every route except `/api/health` and `/api/auth/login` needs `Authorization: Bearer <JWT>` (8 h token).
Errors are JSON: `{ "error": string, "details"?: [{ path, message }] }` with 400 (validation), 401 (no/invalid token),
403 (role not permitted, audited as `PERMISSION_DENIED`), 404, 409 (invalid state), 422 (message did not match master data), 429 (login rate limit).

| Method | Path | Permission | Roles | Body / query | Description |
|---|---|---|---|---|---|
| GET | `/api/health` | - | public | - | Health check (public) |
| POST | `/api/auth/login` | - | public | `email`: string, `password`: string | Log in and receive a JWT (rate limited) |
| GET | `/api/auth/me` | - | any authenticated | - | Current user and permissions |
| GET | `/api/dashboard/summary` | dashboard:view | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE, EXECUTIVE | - | Executive dashboard KPIs and charts |
| GET | `/api/suppliers` | suppliers:view | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE, EXECUTIVE | - | Suppliers with performance |
| GET | `/api/suppliers/{id}` | suppliers:view | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE, EXECUTIVE | - | Supplier detail |
| GET | `/api/purchase-orders` | purchaseOrders:view | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE, EXECUTIVE | - | Purchase orders with delay and linked disruption |
| GET | `/api/inventory` | inventory:view | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE, EXECUTIVE | `materialCode?`: string, `warehouseCode?`: string | Inventory with days of cover |
| GET | `/api/production-orders` | production:view | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE, EXECUTIVE | - | Production orders with risk status |
| GET | `/api/settings/assumptions` | reports:view | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE, EXECUTIVE | - | Sample cost assumptions |
| GET | `/api/disruptions` | disruptions:view | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE, EXECUTIVE | `supplierId?`: string, `materialId?`: string, `facilityId?`: string, `severity?`: LOW \| MEDIUM \| HIGH \| CRITICAL, `from?`: string, `to?`: string, `status?`: active \| closed \| all | Disruptions (filters: supplier, facility, material, severity, date) |
| GET | `/api/disruptions/{id}` | disruptions:view | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE, EXECUTIVE | - | Disruption detail |
| GET | `/api/disruptions/{id}/investigation` | disruptions:view | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE, EXECUTIVE | - | Agent steps with findings |
| GET | `/api/disruptions/{id}/investigation/stream` | disruptions:view | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE, EXECUTIVE | - | Server-Sent Events: live agent progress |
| POST | `/api/disruptions/{id}/investigation/rerun` | investigation:run | ADMIN, PROCUREMENT | - | Re-run investigation (idempotent) (audited) |
| POST | `/api/disruptions/{id}/close` | disruptions:close | ADMIN, PROCUREMENT | `finalOutcome`: string, `actualCost`: number | Close a disruption with the final outcome (audited) |
| GET | `/api/simulate/sample-messages` | disruptions:simulate | ADMIN, PROCUREMENT | - | Sample supplier email and carrier message |
| POST | `/api/simulate/supplier-update` | disruptions:simulate | ADMIN, PROCUREMENT | `rawMessage`: string, `wait?`: boolean | Simulated supplier email: creates the event and runs the orchestrator (audited) |
| POST | `/api/simulate/shipment-update` | disruptions:simulate | ADMIN, PROCUREMENT | `rawMessage`: string, `wait?`: boolean | Simulated carrier message (transport delay) (audited) |
| POST | `/api/simulate/reset` | demo:reset | ADMIN, PROCUREMENT | - | Reset the simulated demo data (audited) |
| GET | `/api/recovery-plans` | recovery:view | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE, EXECUTIVE | - | Recovery plans |
| GET | `/api/recovery-plans/{id}` | recovery:view | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE, EXECUTIVE | - | Recovery plan with options, approvals and actions |
| POST | `/api/recovery-plans/{id}/decision` | approvals:decide | ADMIN, PROCUREMENT | `decision`: APPROVE \| REJECT \| MODIFY, `optionKey?`: A \| B \| C \| D \| E, `comment`: string | Approve / reject / request modification (never creates a PO) (audited) |
| PATCH | `/api/recovery-actions/{id}` | actions:update | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE | `status`: IN_PROGRESS \| COMPLETED | Advance a recovery action (owning department or ADMIN) (audited) |
| GET | `/api/reports/impact/{disruptionId}` | reports:view | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE, EXECUTIVE | - | Business impact report |
| GET | `/api/audit-logs` | audit:view | ADMIN | `action?`: string, `entityType?`: string, `limit`: integer | Audit log |
| GET | `/api/notifications` | notifications:view | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE, EXECUTIVE | - | Notifications for the current user |
| POST | `/api/notifications/read-all` | notifications:view | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE, EXECUTIVE | - | Mark all notifications read (audited) |
| POST | `/api/notifications/{id}/read` | notifications:view | ADMIN, PROCUREMENT, INVENTORY, PRODUCTION, FINANCE, EXECUTIVE | - | Mark one notification read (audited) |

## Key responses

- `POST /api/auth/login` → `{ token, user: { id, email, name, role }, permissions: string[] }`
- `POST /api/simulate/supplier-update` → `201 { simulated: true, label, message, disruptionId, reference, duplicate, kind, supplierName, materialCode, delayDays, newExpectedDate, shipmentNo, affectedPoNumbers, parserSource }`.
  A repeated trigger for the same open event returns `200` with `duplicate: true` and the existing `disruptionId`. The investigation runs in the background (`wait: true` awaits it).
- `GET /api/disruptions/{id}/investigation` → `{ disruptionId, reference, type, investigationStatus, isRunning, isPartial, executionCount, steps: [{ step, agentName, status, attempt, durationMs, confidence, error, input, output }] }`.
  Each `output` is the agent's Zod-validated result: `{ summary, findings[], supportingRecords[], confidence, uncertaintyNotes[], data }` (see [AGENTS.md](AGENTS.md)).
- `GET /api/disruptions/{id}/investigation/stream` → `text/event-stream` with events `snapshot` (full investigation view), `step` (`{ agentName, status, durationMs, error, reused }`) and `done` (`{ investigationStatus }`).
- `GET /api/recovery-plans/{id}` → plan with `options[]` (A-E: `estimatedCost`, `costFormula`, `timeToRecoverDays`, `coveredQty`, `feasible`, `recommended`, `responsibleDepartment`, `advantages[]`, `limitations[]`, `rationale`, `proposedActions[]`), `approvals[]`, `actions[]` (with `canUpdate`), `canDecide`, `narrativeSource` (`AI` | `FALLBACK`) and `executionNotice`.
- `POST /api/recovery-plans/{id}/decision` → `APPROVE` creates RecoveryActions + Notifications and logs a *Simulated ERP/Email connector* message. It **never creates a purchase order**.
- `GET /api/reports/impact/{disruptionId}` → disruption, supplier, affected POs, inventory exposure, production impact, alternatives, financial impact (ACTUAL/ESTIMATE lines with formulas), recommendation, approvals, actions and `costComparison` (estimated vs actual).

---
name: frontend
description: Builds the SupplyChainIQ React web app (web/src) with an enterprise look.
---

You own `web/**`.

Rules for this area:
- React + TypeScript + Vite + Tailwind + Recharts + react-router + @tanstack/react-query.
- Use the reusable components in `web/src/components/ui` (Card, KpiCard, DataTable, StatusBadge, Tabs, Drawer, EmptyState, ErrorState, Skeleton, ConfirmDialog, Timeline). Do not duplicate them.
- Every data view has loading, error and empty states.
- Neutral grey/blue palette, 8px spacing grid, no gradients, readable tables, responsive down to tablet width.
- Simulated data is always labelled "Simulated demo data". Estimates are labelled "ESTIMATE".
- Never put API keys or secrets in frontend code. The only config is `VITE_API_URL`.
- Hide or make read-only any module the current role cannot use. The API stays the source of truth for permissions.
- No `any`.

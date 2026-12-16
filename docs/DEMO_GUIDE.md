# Demo guide (5 minutes)

All data is **Simulated demo data** (fictional "Meridian Motors"). Run it with Docker Desktop (`docker compose up -d --build`, then open http://localhost:8080) or locally with
`npm run dev` (http://localhost:5173). See the README for both setups.
Every demo account uses the password `Demo@1234`; the login page has one-click buttons for each role.

## Before you present

1. Log in as **admin@meridian.demo** and click **Reset demo** in the top bar (ADMIN only). Disruptions, plans, actions and
   notifications return to the seeded state; the audit log is kept.
2. Log out and log in as **procurement@meridian.demo**.
3. Optional: keep a second browser window logged in as **inventory@meridian.demo** for the action tracker.

## Narrative and click path

| Time | Say | Click |
|---|---|---|
| 0:00 | "Meridian Motors builds cars in Pune and Chennai. Everything you see is simulated demo data. SupplyChainIQ sits on top of ERP and watches supplier risk." | **Executive dashboard**: KPI cards, risk distribution, supplier on-time chart. Point at the amber "Simulated demo data" banner and the **ESTIMATE** tag on financial exposure |
| 0:30 | "A supplier email arrives." | **Control tower** → **Simulate supplier delay**. Show the prefilled Voltix email (PO-1007, ECU-100, 12 days) → **Send simulated message**. Toast: *"Critical supplier delivery delay detected."* with supplier, material, PO and delay |
| 1:00 | "Seven agents investigate, each with one job. The LLM only reads the email and writes the explanation; every number comes from deterministic calculators." | The **AI Risk Investigation** page opens and the timeline fills live: monitoring → purchase orders → inventory → production ∥ alternatives → risk → response |
| 1:45 | "Pune has 1,600 units: 5.33 days of cover against a 12-day delay. Chennai has 4 days but PO-1011 arrives on time. Mumbai has 3,500 spare." | Expand **Inventory Intelligence Agent**: per-warehouse table, Pune highlighted. Click **Supporting records** to open the drawer with real record links |
| 2:15 | "CO-5001, a high-priority USD 1.25M order, would miss its date. QuickChip is cheapest but not approved, so it is shown and greyed out, never recommended." | Expand **Production Impact Agent** and **Alternative Supplier Agent**. Hover a cost line in **Risk Financial Agent** to show its formula and ACTUAL/ESTIMATE tag |
| 2:45 | "Re-running is safe: completed steps are reused, nothing is duplicated." | **Re-run investigation** → the note confirms the execution count is unchanged |
| 3:00 | "Four options, costed by calculators. The cheapest feasible option that covers the shortfall is recommended: transfer 2,000 units from Mumbai for USD 2,400." | **Open recovery plan**: options A-D side by side, AI-recommended badge on B, narrative badge (AI or Fallback) |
| 3:30 | "The agent cannot buy anything. A procurement manager decides, and no purchase order is created automatically." | **Approve** on option B → enter a comment → the confirm dialog states *"No purchase order or external transaction will be executed automatically."* |
| 3:50 | "Approval turns into tracked actions per department, with notifications." | Show the action tracker (Inventory, Production, Procurement, Finance) and the bell. In the inventory window: **Start** → **Mark complete** on the transfer |
| 4:20 | "When every action is done, procurement closes the disruption with the actual cost." | (Complete the remaining actions as their owners, or as admin) → **Close disruption** with final outcome and actual cost |
| 4:40 | "One report for management: what happened, what we did, estimated vs actual cost, who approved it." | **Impact reports** → the disruption → **Print / Download PDF** |
| 4:55 | "Every login, denial and decision is in the audit log." | (as admin) **Audit log** |

Extra (if time): **Simulate transport delay** on the Control tower shows a *Transport* badge, shipment SHP-2041 details and
Option E (re-route/expedite, USD 3,360).

## If the LLM is unavailable

Nothing changes in the flow. With `LLM_PROVIDER=none` or any LLM error/timeout, the email is parsed by the deterministic
regex parser and the recommendation text comes from a template. The UI shows a **Fallback** badge
("Generated without AI (fallback)"). Say: *"The AI is optional by design. It never produces numbers, so the
recommendation is identical with or without it."*

## Troubleshooting

| Symptom | Fix |
|---|---|
| Login fails after a reset | Log in again (users are recreated) |
| "Too many login attempts" | Wait 15 minutes or raise `LOGIN_RATE_LIMIT` in `api/.env` |
| Timeline finishes instantly | `AGENT_STEP_DELAY_MS` in `api/.env` controls the demo pacing (700 ms in `.env.example`, 0 if unset) |
| Simulation rejected (422) | The message must name a known supplier and material (or a known shipment) and a delay |
| Docker: page does not load | `docker compose ps` (all services running, api healthy); `docker compose logs api`. JWT_SECRET must be set in the root `.env` |
| Reset button missing | Only ADMIN can reset; in production it also needs `DEMO_MODE=true` |

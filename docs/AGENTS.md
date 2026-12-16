# Agents

Each agent is a module in `api/src/agents/` that exports `{ name, version, inputSchema, outputSchema, run(input, ctx) }`
(built with `defineAgent`, which validates input and output with Zod). Agents receive an `AgentContext` with a **read-only**
`DataReader`, the requesting user, a logger, the LLM service, the simulated "today" and the sample cost settings. They
never call each other (the orchestrator chains them), never write to the database and never create purchase orders.

Every output has the same envelope: `summary`, `findings[{message, severity}]`, `supportingRecords[{type, id, label}]`,
`confidence` (0-1), `uncertaintyNotes[]` and an agent-specific `data` object.

| # | Agent | Responsibility | Data / tools | Key `data` output | Deterministic vs LLM | Boundaries |
|---|---|---|---|---|---|---|
| 1 | SupplierMonitoringAgent | Turn a raw supplier email or carrier message into a validated event | `llm.parseSupplierMessage` (LLM or regex fallback), supplier/material/shipment lookups | `kind`, supplier, material, PO, shipment, `delayDays`, `newExpectedDate`, `reason`, `parserSource` | **LLM** (parsing only, Zod-validated, regex fallback); validation against master data is deterministic | Rejects unknown suppliers, materials, shipments or messages without a delay (HTTP 422). The intake service, not the agent, persists the Disruption |
| 2 | PurchaseOrderAnalysisAgent | Find affected open/partial POs | open PO lines for supplier + material (transport: the shipment's PO) | `affectedPurchaseOrders[]` (remaining qty, dates, priority), `totalDelayedQty`, `delayedOrderValue`, `originalUnitPrice` | Deterministic | Read-only |
| 3 | InventoryIntelligenceAgent | Stock position per warehouse | inventory, on-time incoming PO lines; `availableStock`, `daysOfCover`, `stockoutDate`, `shortfall`, `coverageGapDays` | `warehouses[]`, `totalShortfallQty`, `maxCoverageGapDays`, `needByDate`, `transferCandidates[]`, `formulas` | Deterministic | Transport delays evaluate the destination warehouse first |
| 4 | ProductionImpactAgent | Production and customer impact | production requirements, customer orders; `customerExposure` | `productionOrders[]` (impacted, potential delay), `customerOrdersAtRisk[]`, `totalValueAtRisk`, `highPriorityAtRisk`, `lineDaysLost` | Deterministic | Read-only |
| 5 | AlternativeSupplierAgent | Compare alternative sources | supplier materials; `rankAlternatives` | `alternatives[]` (eligible, ineligible reason, feasible, arrival, total cost, rank), `recommendedSupplierId` | Deterministic | Non-APPROVED suppliers are listed but flagged ineligible and never recommended |
| 6 | RiskFinancialAgent | Severity and financial impact | `severityScore`, `additionalProcurementCost`, `expeditedShippingCost`, `downtimeExposure` | `severity`, `severityRule`, `costLines[]` each with `basis` (ACTUAL from records / ESTIMATE from sample assumptions), `formula`, `inputs` | Deterministic | Works with partial inputs (marks lower confidence) |
| 7 | ResponseCoordinationAgent | Recovery options and recommendation | `additionalProcurementCost`, `transferCost`, `expeditedShippingCost`, `downtimeExposure`; `llm.writeRecommendationNarrative` | `options[]` A-E (cost, formula, time, coverage, feasibility, department, proposed actions), `recommendedOptionKey`, `narrativeSummary`, `narrativeSource` | Numbers and the recommendation rule are **deterministic**; only the explanation text is **LLM** (rejected if it contains numbers not in the input JSON, then template) | Produces recommendations only; nothing is executed |

## Options built by agent 7

| Key | Option | Cost formula (calculator) | Feasible when |
|---|---|---|---|
| A | Emergency purchase from the best approved alternative | `qty × (altUnitPrice − originalUnitPrice) + qty × freightPerUnit` | the alternative is feasible and covers the shortfall (omitted for transport delays when a transfer covers the gap) |
| B | Inter-warehouse transfer from surplus warehouses | `qty × standardFreightPerUnit` | transfer covers the shortfall and arrives before the need-by date |
| C | Partial expedited delivery from the original supplier | `qty × (expeditedRate − standardRate)` | partial delivery lead time fits before the need-by date |
| D | Reprioritise production (defer the lowest-priority impacted order) | `lineDaysLost × costPerLineDay` | a deferrable order covers the shortfall |
| E | Re-route / expedite the shipment (transport delays only) | `qty × (expeditedRate − standardRate)` | air/alternate carrier lead time fits before the need-by date |

Recommendation rule (`pickRecommended`): the lowest-cost feasible option that covers the full shortfall; ties go to the
faster option. In the seeded supplier scenario this is **Option B** (transfer 2,000 units WH-MUMBAI → WH-PUNE, USD 2,400).

## Seeded scenario results (Simulated demo data)

| Agent | Result |
|---|---|
| 1 | Voltix Electronics, ECU-100, PO-1007, 12-day delay, new date 2027-01-03 |
| 2 | PO-1007 only (5,000 units, USD 210,000 delayed value) |
| 3 | WH-PUNE 1,600 available, 5.33 days, shortfall 2,000; WH-CHENNAI 600 available, 4 days, covered by PO-1011 (1,200); WH-MUMBAI 3,500 surplus |
| 4 | PRD-2001 and PRD-2002 (Pune) impacted; CO-5001 (HIGH, USD 1,250,000) misses 2026-12-24 |
| 5 | Nordic Components rank 1 (feasible), Sakura Micro rank 2 (too slow), QuickChip Trading ineligible (PENDING) |
| 6 | CRITICAL; procurement premium 12,400, expedite 5,600, downtime 566,950 (ESTIMATE); customer exposure 1,250,000 (ACTUAL) |
| 7 | A 12,400 · **B 2,400 (recommended)** · C 5,600 · D 566,950 |

Run it yourself: `npm run scenario` (or `npm run scenario -- transport` for the SHP-2041 transport delay).

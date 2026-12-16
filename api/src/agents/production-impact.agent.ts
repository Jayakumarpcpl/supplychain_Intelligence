import { z } from 'zod';
import { addDays, customerExposure, round2, toIsoDate, type CustomerOrderAtRisk } from '../domain/calculators';
import { agentOutputBaseSchema, defineAgent, isoDateSchema } from './types';

export const productionImpactInput = z.object({
  materialId: z.string(),
  facilityGaps: z.array(z.object({ facilityId: z.string(), facilityCode: z.string(), coverageGapDays: z.number(), shortfallQty: z.number() })),
});

const productionOrderImpactSchema = z.object({
  productionOrderId: z.string(),
  orderNo: z.string(),
  facilityCode: z.string(),
  productionLine: z.string(),
  productCode: z.string(),
  qty: z.number(),
  requiredQty: z.number(),
  startDate: isoDateSchema,
  dueDate: isoDateSchema,
  priority: z.string(),
  impacted: z.boolean(),
  potentialDelayDays: z.number(),
  projectedCompletionDate: isoDateSchema,
});

const customerOrderAtRiskSchema = z.object({
  orderNo: z.string(),
  customerName: z.string(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']),
  orderValue: z.number(),
  commitmentDate: isoDateSchema,
  projectedCompletionDate: isoDateSchema,
  productionOrderNo: z.string(),
  facilityCode: z.string(),
});

export const productionImpactOutput = agentOutputBaseSchema.extend({
  data: z.object({
    productionOrders: z.array(productionOrderImpactSchema),
    customerOrdersAtRisk: z.array(customerOrderAtRiskSchema),
    totalValueAtRisk: z.number(),
    highPriorityAtRisk: z.boolean(),
    lineDaysLost: z.number(),
    lineDaysLostFormula: z.string(),
    customerExposureFormula: z.string(),
  }),
});
export type ProductionImpactOutput = z.infer<typeof productionImpactOutput>;
type CustomerRisk = z.infer<typeof customerOrderAtRiskSchema>;

/** Agent 4: production orders and customer commitments that the material shortfall puts at risk. */
export const productionImpactAgent = defineAgent({
  name: 'ProductionImpactAgent',
  version: '1.0.0',
  inputSchema: productionImpactInput,
  outputSchema: productionImpactOutput,
  async run(input, ctx) {
    const requirements = await ctx.data.productionRequirements(input.materialId);
    const gapFor = (facilityId: string) => input.facilityGaps.find((f) => f.facilityId === facilityId)?.coverageGapDays ?? 0;
    const orders = requirements.map((r) => {
      const po = r.productionOrder;
      const delay = gapFor(po.facilityId);
      return {
        productionOrderId: po.id,
        orderNo: po.orderNo,
        facilityCode: po.facility.code,
        productionLine: po.productionLine,
        productCode: po.productCode,
        qty: po.qty,
        requiredQty: r.totalRequired,
        startDate: toIsoDate(po.startDate),
        dueDate: toIsoDate(po.dueDate),
        priority: po.priority,
        impacted: delay > 0,
        potentialDelayDays: delay,
        projectedCompletionDate: toIsoDate(addDays(po.dueDate, delay)),
      };
    });

    const atRisk: CustomerRisk[] = [];
    let exposureFormula = '';
    for (const r of requirements) {
      const po = r.productionOrder;
      const exposure = customerExposure(
        po.customerOrders.map((c) => ({ ...c, plannedCompletionDate: po.dueDate })),
        gapFor(po.facilityId),
      );
      exposureFormula = exposure.formula;
      atRisk.push(...exposure.value.ordersAtRisk.map((c: CustomerOrderAtRisk) => ({ ...c, productionOrderNo: po.orderNo, facilityCode: po.facility.code })));
    }
    const lineDaysLost = round2(input.facilityGaps.reduce((s, f) => s + f.coverageGapDays, 0));
    const totalValueAtRisk = round2(atRisk.reduce((s, c) => s + c.orderValue, 0));
    const impacted = orders.filter((o) => o.impacted);
    return {
      summary: `${impacted.length} of ${orders.length} production orders impacted; ${atRisk.length} customer order(s) worth ${totalValueAtRisk} at risk.`,
      findings: [
        ...impacted.map((o) => ({
          message: `${o.orderNo} (${o.facilityCode} ${o.productionLine}) may slip ${o.potentialDelayDays} days to ${o.projectedCompletionDate}.`,
          severity: o.priority === 'HIGH' ? ('HIGH' as const) : ('MEDIUM' as const),
        })),
        ...atRisk.map((c) => ({
          message: `${c.orderNo} for ${c.customerName} (${c.priority}) misses its ${c.commitmentDate} commitment.`,
          severity: c.priority === 'HIGH' ? ('CRITICAL' as const) : ('HIGH' as const),
        })),
      ],
      supportingRecords: [
        ...orders.map((o) => ({ type: 'ProductionOrder' as const, id: o.productionOrderId, label: o.orderNo })),
        ...requirements.flatMap((r) =>
          r.productionOrder.customerOrders
            .filter((c) => atRisk.some((a) => a.orderNo === c.orderNo))
            .map((c) => ({ type: 'CustomerOrder' as const, id: c.id, label: c.orderNo })),
        ),
      ],
      confidence: 0.85,
      uncertaintyNotes: ['Assumes the production order due date slips by the facility coverage gap; actual rescheduling may differ.'],
      data: {
        productionOrders: orders,
        customerOrdersAtRisk: atRisk,
        totalValueAtRisk,
        highPriorityAtRisk: atRisk.some((c) => c.priority === 'HIGH'),
        lineDaysLost,
        lineDaysLostFormula: 'Σ coverageGapDays per facility (one line-equivalent idle per uncovered day)',
        customerExposureFormula: exposureFormula || 'Σ orderValue where plannedCompletionDate + delayDays > commitmentDate',
      },
    };
  },
});

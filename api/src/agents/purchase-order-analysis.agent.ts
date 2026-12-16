import { z } from 'zod';
import { round2, toIsoDate } from '../domain/calculators';
import { agentOutputBaseSchema, defineAgent, isoDateSchema } from './types';

export const purchaseOrderAnalysisInput = z.object({
  kind: z.enum(['SUPPLIER_DELAY', 'TRANSPORT_DELAY']),
  supplierId: z.string(),
  materialId: z.string(),
  poNumber: z.string().nullable(),
  delayDays: z.number().int().positive(),
  newExpectedDate: isoDateSchema,
});

const affectedPoSchema = z.object({
  purchaseOrderId: z.string(),
  poNumber: z.string(),
  supplierName: z.string(),
  status: z.string(),
  priority: z.string(),
  orderedQty: z.number(),
  receivedQty: z.number(),
  remainingQty: z.number(),
  unitPrice: z.number(),
  expectedDate: isoDateSchema,
  newExpectedDate: isoDateSchema,
});

export const purchaseOrderAnalysisOutput = agentOutputBaseSchema.extend({
  data: z.object({
    affectedPurchaseOrders: z.array(affectedPoSchema),
    totalDelayedQty: z.number(),
    delayedOrderValue: z.number(),
    delayedOrderValueFormula: z.string(),
    originalUnitPrice: z.number(),
  }),
});
export type PurchaseOrderAnalysisOutput = z.infer<typeof purchaseOrderAnalysisOutput>;

/** Agent 2: finds open/partial POs affected by the delay (transport: only the shipment's PO). */
export const purchaseOrderAnalysisAgent = defineAgent({
  name: 'PurchaseOrderAnalysisAgent',
  version: '1.0.0',
  inputSchema: purchaseOrderAnalysisInput,
  outputSchema: purchaseOrderAnalysisOutput,
  async run(input, ctx) {
    const lines =
      input.kind === 'TRANSPORT_DELAY' && input.poNumber
        ? await ctx.data.purchaseOrderItemsByPoNumber(input.poNumber, input.materialId)
        : await ctx.data.openPurchaseOrderItems(input.supplierId, input.materialId);
    const affected = lines.map((l) => ({
      purchaseOrderId: l.purchaseOrderId,
      poNumber: l.purchaseOrder.poNumber,
      supplierName: l.purchaseOrder.supplier.name,
      status: l.purchaseOrder.status,
      priority: l.purchaseOrder.priority,
      orderedQty: l.qty,
      receivedQty: l.receivedQty,
      remainingQty: l.qty - l.receivedQty,
      unitPrice: l.unitPrice,
      expectedDate: toIsoDate(l.purchaseOrder.expectedDate),
      newExpectedDate: input.newExpectedDate,
    }));
    const totalDelayedQty = affected.reduce((s, p) => s + p.remainingQty, 0);
    const delayedOrderValue = round2(affected.reduce((s, p) => s + p.remainingQty * p.unitPrice, 0));
    const poList = affected.map((p) => p.poNumber).join(', ') || 'none';
    return {
      summary: `${affected.length} open purchase order(s) affected (${poList}); ${totalDelayedQty} units delayed by ${input.delayDays} days.`,
      findings: affected.map((p) => ({
        message: `${p.poNumber}: ${p.remainingQty} units from ${p.supplierName}, expected ${p.expectedDate}, now ${p.newExpectedDate}.`,
        severity: p.priority === 'HIGH' ? ('HIGH' as const) : ('MEDIUM' as const),
      })),
      supportingRecords: affected.map((p) => ({ type: 'PurchaseOrder' as const, id: p.purchaseOrderId, label: p.poNumber })),
      confidence: affected.length > 0 ? 0.95 : 0.6,
      uncertaintyNotes: affected.length === 0 ? ['No open purchase orders found for this supplier and material.'] : [],
      data: {
        affectedPurchaseOrders: affected,
        totalDelayedQty,
        delayedOrderValue,
        delayedOrderValueFormula: 'Σ remainingQty × unitPrice of affected PO lines',
        originalUnitPrice: affected[0]?.unitPrice ?? 0,
      },
    };
  },
});

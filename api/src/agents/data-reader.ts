import type { Db } from '../db/client';

/**
 * Read-only data access for agents. Agents receive this instead of the Prisma client,
 * so they cannot create or modify records (including purchase orders).
 */
export function createDataReader(db: Db) {
  return {
    listSupplierNames: async (): Promise<string[]> => (await db.supplier.findMany({ select: { name: true } })).map((s) => s.name),

    findSupplierByName: async (name: string) => {
      const suppliers = await db.supplier.findMany();
      const target = name.trim().toLowerCase();
      return suppliers.find((s) => s.name.toLowerCase() === target) ?? suppliers.find((s) => target.includes(s.name.toLowerCase())) ?? null;
    },

    findMaterialByCode: (code: string) => db.material.findUnique({ where: { code: code.toUpperCase() } }),

    supplierSuppliesMaterial: async (supplierId: string, materialId: string): Promise<boolean> =>
      (await db.supplierMaterial.count({ where: { supplierId, materialId } })) > 0,

    findShipment: (shipmentNo: string) =>
      db.shipment.findUnique({
        where: { shipmentNo: shipmentNo.toUpperCase() },
        include: { destinationWarehouse: true, purchaseOrder: { include: { supplier: true, items: { include: { material: true } } } } },
      }),

    openPurchaseOrderItems: (supplierId: string, materialId: string) =>
      db.purchaseOrderItem.findMany({
        where: { materialId, purchaseOrder: { supplierId, status: { in: ['OPEN', 'PARTIAL', 'DELAYED'] } } },
        include: { purchaseOrder: { include: { supplier: true } } },
        orderBy: { purchaseOrder: { expectedDate: 'asc' } },
      }),

    purchaseOrderItemsByPoNumber: (poNumber: string, materialId: string) =>
      db.purchaseOrderItem.findMany({
        where: { materialId, purchaseOrder: { poNumber } },
        include: { purchaseOrder: { include: { supplier: true } } },
      }),

    warehouses: () => db.warehouse.findMany({ include: { facility: true }, orderBy: { code: 'asc' } }),

    inventoryForMaterial: (materialId: string) =>
      db.inventory.findMany({ where: { materialId }, include: { warehouse: { include: { facility: true } } }, orderBy: { warehouse: { code: 'asc' } } }),

    /** Open PO lines for the material arriving on or before `byDate`, excluding the given (affected) POs. */
    incomingSupply: (materialId: string, excludePoIds: string[], byDate: Date) =>
      db.purchaseOrderItem.findMany({
        where: {
          materialId,
          purchaseOrderId: { notIn: excludePoIds },
          purchaseOrder: { status: { in: ['OPEN', 'PARTIAL'] }, expectedDate: { lte: byDate } },
        },
        include: { purchaseOrder: true },
      }),

    productionRequirements: (materialId: string) =>
      db.productionMaterialRequirement.findMany({
        where: { materialId },
        include: { productionOrder: { include: { facility: true, customerOrders: true } } },
        orderBy: { productionOrder: { dueDate: 'asc' } },
      }),

    supplierMaterials: (materialId: string) =>
      db.supplierMaterial.findMany({ where: { materialId }, include: { supplier: true }, orderBy: { unitPrice: 'asc' } }),
  };
}

export type DataReader = ReturnType<typeof createDataReader>;

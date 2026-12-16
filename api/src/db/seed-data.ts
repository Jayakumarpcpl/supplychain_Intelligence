// Simulated demo data for "Meridian Motors", a fictional automobile manufacturer.
// EVERY number in this file is simulated demo data and not taken from any real company.
import bcrypt from 'bcryptjs';
import type { Prisma, PrismaClient } from '@prisma/client';

export const DEMO_PASSWORD = 'Demo@1234';
export const SIMULATION_DATE = '2026-12-16';

const d = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

type Tx = Prisma.TransactionClient;

export interface SeedSummary {
  suppliers: number;
  materials: number;
  purchaseOrders: number;
  warehouses: number;
  facilities: number;
  productionOrders: number;
  customerOrders: number;
  users: number;
  shipments: number;
}

async function clearAll(tx: Tx, preserveAuditLog: boolean): Promise<void> {
  if (!preserveAuditLog) await tx.auditLog.deleteMany();
  await tx.notification.deleteMany();
  await tx.approval.deleteMany();
  await tx.recoveryAction.deleteMany();
  await tx.proposedAction.deleteMany();
  await tx.recoveryOption.deleteMany();
  await tx.recoveryPlan.deleteMany();
  await tx.alternativeSupplierRecommendation.deleteMany();
  await tx.riskAssessment.deleteMany();
  await tx.agentFinding.deleteMany();
  await tx.agentExecution.deleteMany();
  await tx.affectedPurchaseOrder.deleteMany();
  await tx.disruptionEvent.deleteMany();
  await tx.disruption.deleteMany();
  await tx.shipment.deleteMany();
  await tx.customerOrder.deleteMany();
  await tx.productionMaterialRequirement.deleteMany();
  await tx.productionOrder.deleteMany();
  await tx.purchaseOrderItem.deleteMany();
  await tx.purchaseOrder.deleteMany();
  await tx.inventory.deleteMany();
  await tx.warehouse.deleteMany();
  await tx.productionFacility.deleteMany();
  await tx.supplierMaterial.deleteMany();
  await tx.material.deleteMany();
  await tx.supplier.deleteMany();
  await tx.user.deleteMany();
  await tx.organisationSetting.deleteMany();
  await tx.organisation.deleteMany();
}

async function seedOrganisation(tx: Tx): Promise<string> {
  const org = await tx.organisation.create({
    data: { code: 'MERIDIAN', name: 'Meridian Motors (Simulated demo data)', simulationDate: d(SIMULATION_DATE) },
  });
  // SAMPLE ASSUMPTIONS (simulated): used for ESTIMATE cost lines.
  const settings = [
    { key: 'standardFreightPerUnit', label: 'Standard freight', value: 1.2, unit: 'USD/unit' },
    { key: 'expeditedFreightPerUnit', label: 'Expedited freight', value: 4.0, unit: 'USD/unit' },
    { key: 'downtimeCostPerLineDay', label: 'Production downtime cost', value: 85000, unit: 'USD/line-day' },
    { key: 'transferLeadDays', label: 'Inter-warehouse transfer lead time', value: 2, unit: 'days' },
    { key: 'partialDeliveryLeadDays', label: 'Partial delivery lead time (original supplier)', value: 5, unit: 'days' },
    { key: 'expeditedShipmentLeadDays', label: 'Air freight / re-route lead time', value: 2, unit: 'days' },
  ];
  await tx.organisationSetting.createMany({
    data: settings.map((s) => ({ ...s, organisationId: org.id, isSampleAssumption: true })),
  });
  return org.id;
}

async function seedUsers(tx: Tx, organisationId: string): Promise<number> {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const users = [
    { email: 'admin@meridian.demo', name: 'Anita Rao', role: 'ADMIN' },
    { email: 'procurement@meridian.demo', name: 'Vikram Shah', role: 'PROCUREMENT' },
    { email: 'inventory@meridian.demo', name: 'Meera Iyer', role: 'INVENTORY' },
    { email: 'production@meridian.demo', name: 'Arjun Patil', role: 'PRODUCTION' },
    { email: 'finance@meridian.demo', name: 'Kavya Nair', role: 'FINANCE' },
    { email: 'executive@meridian.demo', name: 'Rahul Desai', role: 'EXECUTIVE' },
  ] as const;
  await tx.user.createMany({ data: users.map((u) => ({ ...u, organisationId, passwordHash })) });
  return users.length;
}

// Simulated supplier master data.
const SUPPLIERS = [
  { code: 'SUP-001', name: 'Voltix Electronics', country: 'Taiwan', approvalStatus: 'APPROVED', certification: 'ISO 9001, IATF 16949', onTimeRate: 0.91, avgLeadTimeDays: 14, qualityRating: 4.3 },
  { code: 'SUP-002', name: 'Nordic Components', country: 'Sweden', approvalStatus: 'APPROVED', certification: 'ISO 9001, IATF 16949', onTimeRate: 0.96, avgLeadTimeDays: 3, qualityRating: 4.7 },
  { code: 'SUP-003', name: 'Sakura Micro', country: 'Japan', approvalStatus: 'APPROVED', certification: 'IATF 16949', onTimeRate: 0.94, avgLeadTimeDays: 9, qualityRating: 4.6 },
  { code: 'SUP-004', name: 'QuickChip Trading', country: 'UAE', approvalStatus: 'PENDING', certification: 'None', onTimeRate: 0.78, avgLeadTimeDays: 2, qualityRating: 3.4 },
  { code: 'SUP-005', name: 'Bharat Castings', country: 'India', approvalStatus: 'APPROVED', certification: 'ISO 9001', onTimeRate: 0.89, avgLeadTimeDays: 7, qualityRating: 4.1 },
  { code: 'SUP-006', name: 'Deccan Polymers', country: 'India', approvalStatus: 'APPROVED', certification: 'ISO 9001', onTimeRate: 0.87, avgLeadTimeDays: 5, qualityRating: 4.0 },
  { code: 'SUP-007', name: 'Rhine Bearings GmbH', country: 'Germany', approvalStatus: 'APPROVED', certification: 'ISO 9001, IATF 16949', onTimeRate: 0.95, avgLeadTimeDays: 12, qualityRating: 4.8 },
  { code: 'SUP-008', name: 'Pearl River Harness Co', country: 'China', approvalStatus: 'APPROVED', certification: 'ISO 9001', onTimeRate: 0.85, avgLeadTimeDays: 18, qualityRating: 3.9 },
  { code: 'SUP-009', name: 'Coastal Glassworks', country: 'India', approvalStatus: 'APPROVED', certification: 'ISO 9001', onTimeRate: 0.9, avgLeadTimeDays: 6, qualityRating: 4.2 },
  { code: 'SUP-010', name: 'Apex Tyres Ltd', country: 'India', approvalStatus: 'REJECTED', certification: 'ISO 9001', onTimeRate: 0.72, avgLeadTimeDays: 8, qualityRating: 3.1 },
] as const;

const MATERIALS = [
  { code: 'ECU-100', name: 'ECU-100 Engine Control Unit', category: 'Electronics' },
  { code: 'BMS-200', name: 'Battery Management Module', category: 'Electronics' },
  { code: 'SEN-110', name: 'Oxygen Sensor', category: 'Electronics' },
  { code: 'HRN-300', name: 'Wiring Harness', category: 'Electrical' },
  { code: 'BRG-400', name: 'Wheel Bearing', category: 'Mechanical' },
  { code: 'CST-500', name: 'Engine Block Casting', category: 'Mechanical' },
  { code: 'PLY-600', name: 'Bumper Polymer Shell', category: 'Body' },
  { code: 'GLS-700', name: 'Windshield Glass', category: 'Body' },
  { code: 'TYR-800', name: 'Tyre 205/55 R16', category: 'Wheels' },
  { code: 'BRK-900', name: 'Brake Caliper', category: 'Mechanical' },
  { code: 'SHK-150', name: 'Shock Absorber', category: 'Mechanical' },
  { code: 'RAD-250', name: 'Radiator Assembly', category: 'Thermal' },
  { code: 'SFR-350', name: 'Seat Frame', category: 'Interior' },
  { code: 'LMP-450', name: 'LED Headlamp', category: 'Electrical' },
  { code: 'FLT-550', name: 'Oil Filter', category: 'Consumables' },
] as const;

// [supplierCode, materialCode, unitPrice, leadTimeDays, availableQty] (simulated)
const SUPPLIER_MATERIALS: ReadonlyArray<readonly [string, string, number, number, number]> = [
  ['SUP-001', 'ECU-100', 42, 14, 10000], // original supplier price $42
  ['SUP-002', 'ECU-100', 47, 3, 4000], // AltA Nordic: approved, fast
  ['SUP-003', 'ECU-100', 44, 9, 6000], // AltB Sakura: approved, slower
  ['SUP-004', 'ECU-100', 39, 2, 8000], // AltC QuickChip: PENDING approval, never eligible
  ['SUP-001', 'BMS-200', 65, 14, 3000],
  ['SUP-003', 'SEN-110', 18, 9, 9000],
  ['SUP-008', 'HRN-300', 55, 18, 5000],
  ['SUP-007', 'BRG-400', 22, 12, 12000],
  ['SUP-005', 'CST-500', 310, 7, 800],
  ['SUP-006', 'PLY-600', 75, 5, 2500],
  ['SUP-009', 'GLS-700', 120, 6, 1800],
  ['SUP-010', 'TYR-800', 48, 8, 10000],
  ['SUP-007', 'BRK-900', 64, 12, 4000],
  ['SUP-007', 'SHK-150', 38, 12, 6000],
  ['SUP-005', 'RAD-250', 92, 7, 1500],
  ['SUP-006', 'SFR-350', 140, 5, 1200],
  ['SUP-008', 'LMP-450', 85, 18, 3000],
  ['SUP-006', 'FLT-550', 4, 5, 30000],
];

type IdMap = Map<string, string>;

async function seedMasterData(tx: Tx): Promise<{ suppliers: IdMap; materials: IdMap }> {
  const suppliers: IdMap = new Map();
  for (const s of SUPPLIERS) {
    const row = await tx.supplier.create({
      data: { ...s, contactEmail: `orders@${s.name.toLowerCase().replace(/[^a-z]+/g, '')}.example` },
    });
    suppliers.set(s.code, row.id);
  }
  const materials: IdMap = new Map();
  for (const m of MATERIALS) {
    const row = await tx.material.create({ data: { ...m, unit: 'pcs' } });
    materials.set(m.code, row.id);
  }
  await tx.supplierMaterial.createMany({
    data: SUPPLIER_MATERIALS.map(([sup, mat, unitPrice, leadTimeDays, availableQty]) => ({
      supplierId: need(suppliers, sup),
      materialId: need(materials, mat),
      unitPrice,
      leadTimeDays,
      availableQty,
    })),
  });
  return { suppliers, materials };
}

function need(map: IdMap, key: string): string {
  const value = map.get(key);
  if (!value) throw new Error(`Seed reference missing: ${key}`);
  return value;
}

async function seedSites(tx: Tx, materials: IdMap): Promise<{ facilities: IdMap; warehouses: IdMap }> {
  const facilities: IdMap = new Map();
  const pune = await tx.productionFacility.create({
    data: { code: 'PLANT-PUNE', name: 'Pune Assembly Plant', city: 'Pune', lineCount: 3 },
  });
  const chennai = await tx.productionFacility.create({
    data: { code: 'PLANT-CHENNAI', name: 'Chennai Assembly Plant', city: 'Chennai', lineCount: 2 },
  });
  facilities.set('PLANT-PUNE', pune.id).set('PLANT-CHENNAI', chennai.id);

  const warehouses: IdMap = new Map();
  const whDefs = [
    { code: 'WH-PUNE', name: 'Pune Plant Warehouse', city: 'Pune', facilityId: pune.id },
    { code: 'WH-CHENNAI', name: 'Chennai Plant Warehouse', city: 'Chennai', facilityId: chennai.id },
    { code: 'WH-MUMBAI', name: 'Mumbai Distribution Hub', city: 'Mumbai', facilityId: null },
  ];
  for (const w of whDefs) {
    const row = await tx.warehouse.create({ data: w });
    warehouses.set(w.code, row.id);
  }

  // Required ECU-100 stock positions (simulated).
  const ecu = need(materials, 'ECU-100');
  const ecuStock = [
    { wh: 'WH-PUNE', currentQty: 2400, reservedQty: 800, reorderThreshold: 2000, avgDailyConsumption: 300 },
    { wh: 'WH-CHENNAI', currentQty: 3100, reservedQty: 2500, reorderThreshold: 1000, avgDailyConsumption: 150 },
    { wh: 'WH-MUMBAI', currentQty: 4000, reservedQty: 500, reorderThreshold: 500, avgDailyConsumption: 0 },
  ];
  const rows: Prisma.InventoryCreateManyInput[] = ecuStock.map(({ wh, ...rest }) => ({
    ...rest,
    warehouseId: need(warehouses, wh),
    materialId: ecu,
  }));

  // Other materials get simple, deterministic simulated stock levels.
  MATERIALS.filter((m) => m.code !== 'ECU-100').forEach((m, i) => {
    whDefs.forEach((w, j) => {
      const currentQty = 1500 + ((i * 7 + j * 3) % 10) * 250;
      rows.push({
        warehouseId: need(warehouses, w.code),
        materialId: need(materials, m.code),
        currentQty,
        reservedQty: Math.round(currentQty * 0.2),
        reorderThreshold: 600,
        avgDailyConsumption: w.code === 'WH-MUMBAI' ? 0 : 60 + ((i + j) % 5) * 20,
      });
    });
  });
  await tx.inventory.createMany({ data: rows });
  return { facilities, warehouses };
}

interface PoDef {
  poNumber: string;
  supplier: string;
  material: string;
  qty: number;
  receivedQty?: number;
  status: 'OPEN' | 'PARTIAL' | 'RECEIVED' | 'DELAYED';
  orderedDate: string;
  expectedDate: string;
  warehouse: string;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH';
}

// 20 simulated purchase orders. PO-1007 and PO-1011 are required by the demo scenario.
const PURCHASE_ORDERS: PoDef[] = [
  { poNumber: 'PO-1001', supplier: 'SUP-007', material: 'BRG-400', qty: 6000, status: 'OPEN', orderedDate: '2026-11-20', expectedDate: '2026-12-28', warehouse: 'WH-PUNE' },
  { poNumber: 'PO-1002', supplier: 'SUP-001', material: 'ECU-100', qty: 3000, receivedQty: 3000, status: 'RECEIVED', orderedDate: '2026-10-25', expectedDate: '2026-11-30', warehouse: 'WH-PUNE' },
  { poNumber: 'PO-1003', supplier: 'SUP-001', material: 'BMS-200', qty: 1500, status: 'OPEN', orderedDate: '2026-11-28', expectedDate: '2026-12-30', warehouse: 'WH-CHENNAI' },
  { poNumber: 'PO-1004', supplier: 'SUP-005', material: 'CST-500', qty: 400, status: 'OPEN', orderedDate: '2026-12-01', expectedDate: '2026-12-21', warehouse: 'WH-PUNE' },
  { poNumber: 'PO-1005', supplier: 'SUP-006', material: 'PLY-600', qty: 1200, receivedQty: 600, status: 'PARTIAL', orderedDate: '2026-11-25', expectedDate: '2026-12-18', warehouse: 'WH-CHENNAI' },
  { poNumber: 'PO-1006', supplier: 'SUP-009', material: 'GLS-700', qty: 900, status: 'OPEN', orderedDate: '2026-12-03', expectedDate: '2026-12-26', warehouse: 'WH-PUNE' },
  { poNumber: 'PO-1007', supplier: 'SUP-001', material: 'ECU-100', qty: 5000, status: 'OPEN', orderedDate: '2026-11-15', expectedDate: '2026-12-22', warehouse: 'WH-PUNE', priority: 'HIGH' },
  { poNumber: 'PO-1008', supplier: 'SUP-008', material: 'HRN-300', qty: 2500, status: 'OPEN', orderedDate: '2026-11-18', expectedDate: '2027-01-08', warehouse: 'WH-CHENNAI' },
  { poNumber: 'PO-1009', supplier: 'SUP-007', material: 'BRK-900', qty: 2000, status: 'RECEIVED', receivedQty: 2000, orderedDate: '2026-10-30', expectedDate: '2026-12-05', warehouse: 'WH-PUNE' },
  { poNumber: 'PO-1010', supplier: 'SUP-010', material: 'TYR-800', qty: 8000, status: 'DELAYED', orderedDate: '2026-11-10', expectedDate: '2026-12-12', warehouse: 'WH-MUMBAI' },
  { poNumber: 'PO-1011', supplier: 'SUP-003', material: 'ECU-100', qty: 1200, status: 'OPEN', orderedDate: '2026-12-01', expectedDate: '2026-12-19', warehouse: 'WH-CHENNAI', priority: 'HIGH' },
  { poNumber: 'PO-1012', supplier: 'SUP-003', material: 'SEN-110', qty: 4000, status: 'OPEN', orderedDate: '2026-12-02', expectedDate: '2026-12-24', warehouse: 'WH-PUNE' },
  { poNumber: 'PO-1013', supplier: 'SUP-007', material: 'SHK-150', qty: 3000, status: 'OPEN', orderedDate: '2026-11-29', expectedDate: '2027-01-02', warehouse: 'WH-CHENNAI' },
  { poNumber: 'PO-1014', supplier: 'SUP-005', material: 'RAD-250', qty: 700, status: 'PARTIAL', receivedQty: 300, orderedDate: '2026-11-22', expectedDate: '2026-12-20', warehouse: 'WH-PUNE' },
  { poNumber: 'PO-1015', supplier: 'SUP-006', material: 'SFR-350', qty: 600, status: 'OPEN', orderedDate: '2026-12-04', expectedDate: '2026-12-27', warehouse: 'WH-CHENNAI' },
  { poNumber: 'PO-1016', supplier: 'SUP-008', material: 'LMP-450', qty: 1800, status: 'OPEN', orderedDate: '2026-11-26', expectedDate: '2027-01-12', warehouse: 'WH-PUNE' },
  { poNumber: 'PO-1017', supplier: 'SUP-006', material: 'FLT-550', qty: 15000, status: 'RECEIVED', receivedQty: 15000, orderedDate: '2026-11-01', expectedDate: '2026-11-20', warehouse: 'WH-MUMBAI' },
  { poNumber: 'PO-1018', supplier: 'SUP-002', material: 'ECU-100', qty: 800, status: 'RECEIVED', receivedQty: 800, orderedDate: '2026-10-20', expectedDate: '2026-11-05', warehouse: 'WH-MUMBAI' },
  { poNumber: 'PO-1019', supplier: 'SUP-009', material: 'GLS-700', qty: 500, status: 'OPEN', orderedDate: '2026-12-08', expectedDate: '2027-01-04', warehouse: 'WH-CHENNAI' },
  { poNumber: 'PO-1020', supplier: 'SUP-007', material: 'BRG-400', qty: 4000, status: 'OPEN', orderedDate: '2026-12-05', expectedDate: '2027-01-10', warehouse: 'WH-CHENNAI' },
];

const PRICE_LOOKUP = new Map(SUPPLIER_MATERIALS.map(([s, m, price]) => [`${s}:${m}`, price]));

async function seedPurchaseOrders(tx: Tx, refs: { suppliers: IdMap; materials: IdMap; warehouses: IdMap }): Promise<IdMap> {
  const ids: IdMap = new Map();
  for (const po of PURCHASE_ORDERS) {
    const row = await tx.purchaseOrder.create({
      data: {
        poNumber: po.poNumber,
        supplierId: need(refs.suppliers, po.supplier),
        warehouseId: need(refs.warehouses, po.warehouse),
        status: po.status,
        priority: po.priority ?? 'MEDIUM',
        orderedDate: d(po.orderedDate),
        expectedDate: d(po.expectedDate),
        items: {
          create: {
            materialId: need(refs.materials, po.material),
            qty: po.qty,
            receivedQty: po.receivedQty ?? 0,
            unitPrice: PRICE_LOOKUP.get(`${po.supplier}:${po.material}`) ?? 0,
          },
        },
      },
    });
    ids.set(po.poNumber, row.id);
  }
  return ids;
}

interface ProdDef {
  orderNo: string;
  facility: string;
  line: string;
  productCode: string;
  qty: number;
  startDate: string;
  dueDate: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  materials: ReadonlyArray<readonly [string, number]>;
}

// 10 simulated production orders. PRD-2001..2004 consume ECU-100 (2 Pune, 2 Chennai).
const PRODUCTION_ORDERS: ProdDef[] = [
  { orderNo: 'PRD-2001', facility: 'PLANT-PUNE', line: 'Line 1', productCode: 'MX-SUV-200', qty: 1500, startDate: '2026-12-14', dueDate: '2026-12-20', priority: 'HIGH', materials: [['ECU-100', 1], ['HRN-300', 1]] },
  { orderNo: 'PRD-2002', facility: 'PLANT-PUNE', line: 'Line 2', productCode: 'MX-SEDAN-100', qty: 2000, startDate: '2026-12-18', dueDate: '2026-12-28', priority: 'MEDIUM', materials: [['ECU-100', 1], ['BRG-400', 4]] },
  { orderNo: 'PRD-2003', facility: 'PLANT-CHENNAI', line: 'Line 1', productCode: 'MX-HATCH-50', qty: 1200, startDate: '2026-12-15', dueDate: '2026-12-24', priority: 'MEDIUM', materials: [['ECU-100', 1], ['GLS-700', 1]] },
  { orderNo: 'PRD-2004', facility: 'PLANT-CHENNAI', line: 'Line 2', productCode: 'MX-EV-300', qty: 900, startDate: '2026-12-22', dueDate: '2027-01-05', priority: 'LOW', materials: [['ECU-100', 1], ['BMS-200', 1]] },
  { orderNo: 'PRD-2005', facility: 'PLANT-PUNE', line: 'Line 3', productCode: 'MX-SUV-200', qty: 800, startDate: '2027-01-04', dueDate: '2027-01-15', priority: 'MEDIUM', materials: [['TYR-800', 4], ['BRK-900', 4]] },
  { orderNo: 'PRD-2006', facility: 'PLANT-CHENNAI', line: 'Line 1', productCode: 'MX-HATCH-50', qty: 1000, startDate: '2027-01-06', dueDate: '2027-01-18', priority: 'LOW', materials: [['PLY-600', 2], ['LMP-450', 2]] },
  { orderNo: 'PRD-2007', facility: 'PLANT-PUNE', line: 'Line 1', productCode: 'MX-SEDAN-100', qty: 1200, startDate: '2027-01-08', dueDate: '2027-01-20', priority: 'MEDIUM', materials: [['SHK-150', 4], ['RAD-250', 1]] },
  { orderNo: 'PRD-2008', facility: 'PLANT-CHENNAI', line: 'Line 2', productCode: 'MX-EV-300', qty: 600, startDate: '2027-01-10', dueDate: '2027-01-24', priority: 'HIGH', materials: [['SFR-350', 4], ['SEN-110', 2]] },
  { orderNo: 'PRD-2009', facility: 'PLANT-PUNE', line: 'Line 2', productCode: 'MX-SUV-200', qty: 700, startDate: '2027-01-12', dueDate: '2027-01-26', priority: 'LOW', materials: [['CST-500', 1], ['FLT-550', 1]] },
  { orderNo: 'PRD-2010', facility: 'PLANT-CHENNAI', line: 'Line 1', productCode: 'MX-HATCH-50', qty: 900, startDate: '2027-01-15', dueDate: '2027-01-29', priority: 'MEDIUM', materials: [['GLS-700', 1], ['HRN-300', 1]] },
];

// 8 simulated customer orders. CO-5001 is HIGH priority with commitment within 10 days of the simulation date.
const CUSTOMER_ORDERS = [
  { orderNo: 'CO-5001', production: 'PRD-2001', customerName: 'Apex Fleet Services', commitmentDate: '2026-12-24', priority: 'HIGH', orderValue: 1250000 },
  { orderNo: 'CO-5002', production: 'PRD-2002', customerName: 'Zenith Car Rentals', commitmentDate: '2027-01-15', priority: 'MEDIUM', orderValue: 860000 },
  { orderNo: 'CO-5003', production: 'PRD-2003', customerName: 'Coromandel Motors Dealership', commitmentDate: '2026-12-30', priority: 'MEDIUM', orderValue: 540000 },
  { orderNo: 'CO-5004', production: 'PRD-2005', customerName: 'Western Logistics', commitmentDate: '2027-01-20', priority: 'MEDIUM', orderValue: 610000 },
  { orderNo: 'CO-5005', production: 'PRD-2006', customerName: 'Sunrise Cabs', commitmentDate: '2027-01-25', priority: 'LOW', orderValue: 420000 },
  { orderNo: 'CO-5006', production: 'PRD-2007', customerName: 'Metro Auto Mall', commitmentDate: '2027-01-28', priority: 'MEDIUM', orderValue: 735000 },
  { orderNo: 'CO-5007', production: 'PRD-2008', customerName: 'GreenWay EV Leasing', commitmentDate: '2027-01-30', priority: 'HIGH', orderValue: 980000 },
  { orderNo: 'CO-5008', production: 'PRD-2010', customerName: 'Highland Motors', commitmentDate: '2027-02-05', priority: 'LOW', orderValue: 455000 },
] as const;

async function seedProduction(tx: Tx, refs: { facilities: IdMap; materials: IdMap }): Promise<void> {
  const ids: IdMap = new Map();
  for (const p of PRODUCTION_ORDERS) {
    const row = await tx.productionOrder.create({
      data: {
        orderNo: p.orderNo,
        facilityId: need(refs.facilities, p.facility),
        productionLine: p.line,
        productCode: p.productCode,
        qty: p.qty,
        startDate: d(p.startDate),
        dueDate: d(p.dueDate),
        priority: p.priority,
        requirements: {
          create: p.materials.map(([code, perUnit]) => ({
            materialId: need(refs.materials, code),
            qtyPerUnit: perUnit,
            totalRequired: Math.round(perUnit * p.qty),
          })),
        },
      },
    });
    ids.set(p.orderNo, row.id);
  }
  await tx.customerOrder.createMany({
    data: CUSTOMER_ORDERS.map(({ production, commitmentDate, ...rest }) => ({
      ...rest,
      productionOrderId: need(ids, production),
      commitmentDate: d(commitmentDate),
    })),
  });
}

// 6 simulated shipments. SHP-2041 carries PO-1011 (ECU-100) to WH-CHENNAI by sea.
async function seedShipments(tx: Tx, refs: { purchaseOrders: IdMap; warehouses: IdMap }): Promise<number> {
  const shipments = [
    { shipmentNo: 'SHP-2041', po: 'PO-1011', carrier: 'BlueWave Shipping', mode: 'SEA', origin: 'Yokohama, JP', wh: 'WH-CHENNAI', plannedArrival: '2026-12-19' },
    { shipmentNo: 'SHP-2042', po: 'PO-1007', carrier: 'Formosa Air Cargo', mode: 'AIR', origin: 'Taipei, TW', wh: 'WH-PUNE', plannedArrival: '2026-12-22' },
    { shipmentNo: 'SHP-2043', po: 'PO-1001', carrier: 'EuroSea Lines', mode: 'SEA', origin: 'Hamburg, DE', wh: 'WH-PUNE', plannedArrival: '2026-12-28' },
    { shipmentNo: 'SHP-2044', po: 'PO-1004', carrier: 'Deccan Roadways', mode: 'ROAD', origin: 'Kolhapur, IN', wh: 'WH-PUNE', plannedArrival: '2026-12-21' },
    { shipmentNo: 'SHP-2045', po: 'PO-1012', carrier: 'BlueWave Shipping', mode: 'SEA', origin: 'Osaka, JP', wh: 'WH-PUNE', plannedArrival: '2026-12-24' },
    { shipmentNo: 'SHP-2046', po: 'PO-1009', carrier: 'EuroSea Lines', mode: 'SEA', origin: 'Rotterdam, NL', wh: 'WH-PUNE', plannedArrival: '2026-12-05', status: 'DELIVERED' },
  ] as const;
  await tx.shipment.createMany({
    data: shipments.map((s) => ({
      shipmentNo: s.shipmentNo,
      purchaseOrderId: need(refs.purchaseOrders, s.po),
      destinationWarehouseId: need(refs.warehouses, s.wh),
      carrier: s.carrier,
      mode: s.mode,
      origin: s.origin,
      status: 'status' in s ? s.status : 'IN_TRANSIT',
      plannedArrival: d(s.plannedArrival),
    })),
  });
  return shipments.length;
}

/**
 * Clears every table and recreates the simulated Meridian Motors dataset. Idempotent.
 * `preserveAuditLog` keeps audit history (used by the demo reset; user links become null as users are recreated).
 */
export async function seedDatabase(prisma: PrismaClient, options: { preserveAuditLog?: boolean } = {}): Promise<SeedSummary> {
  return prisma.$transaction(
    async (tx) => {
      await clearAll(tx, options.preserveAuditLog ?? false);
      const organisationId = await seedOrganisation(tx);
      const users = await seedUsers(tx, organisationId);
      const { suppliers, materials } = await seedMasterData(tx);
      const { facilities, warehouses } = await seedSites(tx, materials);
      const purchaseOrders = await seedPurchaseOrders(tx, { suppliers, materials, warehouses });
      await seedProduction(tx, { facilities, materials });
      const shipments = await seedShipments(tx, { purchaseOrders, warehouses });
      return {
        suppliers: SUPPLIERS.length,
        materials: MATERIALS.length,
        purchaseOrders: PURCHASE_ORDERS.length,
        warehouses: warehouses.size,
        facilities: facilities.size,
        productionOrders: PRODUCTION_ORDERS.length,
        customerOrders: CUSTOMER_ORDERS.length,
        users,
        shipments,
      };
    },
    { timeout: 60000 },
  );
}

/** Seeds only when the database has no organisation yet (container start), so restarts keep demo progress. */
export async function seedIfEmpty(prisma: PrismaClient): Promise<SeedSummary | null> {
  if ((await prisma.organisation.count()) > 0) return null;
  return seedDatabase(prisma);
}
import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { RequireAuth, RequirePermission } from './auth/RequireAuth';
import { AppLayout } from './components/layout/AppLayout';
import { EmptyState } from './components/ui/EmptyState';
import { SkeletonRows } from './components/ui/Skeleton';
import type { Permission } from './lib/permissions';
import { LoginPage } from './pages/LoginPage';

/** Lazy-loads a named page export so each page ships as its own chunk. */
function page<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  return lazy(async () => ({ default: (await load())[name] }));
}

const DashboardPage = page(() => import('./pages/DashboardPage'), 'DashboardPage');
const ControlTowerPage = page(() => import('./pages/ControlTowerPage'), 'ControlTowerPage');
const InvestigationPage = page(() => import('./pages/InvestigationPage'), 'InvestigationPage');
const RecoveryListPage = page(() => import('./pages/RecoveryListPage'), 'RecoveryListPage');
const RecoveryDetailPage = page(() => import('./pages/RecoveryDetailPage'), 'RecoveryDetailPage');
const ReportsPage = page(() => import('./pages/ReportsPage'), 'ReportsPage');
const ReportPage = page(() => import('./pages/ReportPage'), 'ReportPage');
const SuppliersPage = page(() => import('./pages/SuppliersPage'), 'SuppliersPage');
const SupplierDetailPage = page(() => import('./pages/SupplierDetailPage'), 'SupplierDetailPage');
const PurchaseOrdersPage = page(() => import('./pages/PurchaseOrdersPage'), 'PurchaseOrdersPage');
const InventoryPage = page(() => import('./pages/InventoryPage'), 'InventoryPage');
const ProductionPage = page(() => import('./pages/ProductionPage'), 'ProductionPage');
const AuditLogPage = page(() => import('./pages/AuditLogPage'), 'AuditLogPage');
const SettingsPage = page(() => import('./pages/SettingsPage'), 'SettingsPage');

const guard = (permission: Permission, content: ReactNode) => (
  <RequirePermission permission={permission}>
    <Suspense fallback={<SkeletonRows rows={6} label="Loading page" />}>{content}</Suspense>
  </RequirePermission>
);

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={guard('dashboard:view', <DashboardPage />)} />
        <Route path="control-tower" element={guard('disruptions:view', <ControlTowerPage />)} />
        <Route path="disruptions/:id" element={<Navigate to="investigation" replace />} />
        <Route path="disruptions/:id/investigation" element={guard('disruptions:view', <InvestigationPage />)} />
        <Route path="recovery" element={guard('recovery:view', <RecoveryListPage />)} />
        <Route path="recovery/:id" element={guard('recovery:view', <RecoveryDetailPage />)} />
        <Route path="reports" element={guard('reports:view', <ReportsPage />)} />
        <Route path="reports/:disruptionId" element={guard('reports:view', <ReportPage />)} />
        <Route path="suppliers" element={guard('suppliers:view', <SuppliersPage />)} />
        <Route path="suppliers/:id" element={guard('suppliers:view', <SupplierDetailPage />)} />
        <Route path="purchase-orders" element={guard('purchaseOrders:view', <PurchaseOrdersPage />)} />
        <Route path="inventory" element={guard('inventory:view', <InventoryPage />)} />
        <Route path="production" element={guard('production:view', <ProductionPage />)} />
        <Route path="audit" element={guard('audit:view', <AuditLogPage />)} />
        <Route path="settings" element={guard('reports:view', <SettingsPage />)} />
        <Route path="*" element={<EmptyState title="Page not found" message="Use the navigation to find what you need." />} />
      </Route>
    </Routes>
  );
}

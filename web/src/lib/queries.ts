import { useMutation, useQueries, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api } from './api';
import type { AuditFilters, CloseDisruptionBody, DecisionBody, DisruptionFilters, InvestigationView } from './types';

export const queryKeys = {
  dashboard: ['dashboard'] as const,
  suppliers: ['suppliers'] as const,
  supplier: (id: string) => ['suppliers', id] as const,
  purchaseOrders: ['purchase-orders'] as const,
  inventory: ['inventory'] as const,
  productionOrders: ['production-orders'] as const,
  assumptions: ['assumptions'] as const,
  disruptions: (filters: DisruptionFilters = {}) => ['disruptions', 'list', filters] as const,
  disruption: (id: string) => ['disruptions', 'detail', id] as const,
  investigation: (id: string) => ['investigation', id] as const,
  sampleMessages: ['sample-messages'] as const,
  recoveryPlans: ['recovery-plans'] as const,
  recoveryPlan: (id: string) => ['recovery-plans', id] as const,
  report: (id: string) => ['report', id] as const,
  auditLogs: (filters: AuditFilters) => ['audit-logs', filters] as const,
  notifications: ['notifications'] as const,
};

/** After a state change most views can be affected (dashboard, lists, plan); refetch the active ones. */
export function invalidateAll(client: QueryClient): Promise<void> {
  return client.invalidateQueries();
}

export const useDashboard = () => useQuery({ queryKey: queryKeys.dashboard, queryFn: api.dashboard });
export const useSuppliers = () => useQuery({ queryKey: queryKeys.suppliers, queryFn: api.suppliers });
export const useSupplier = (id: string) => useQuery({ queryKey: queryKeys.supplier(id), queryFn: () => api.supplier(id) });
export const usePurchaseOrders = () => useQuery({ queryKey: queryKeys.purchaseOrders, queryFn: api.purchaseOrders });
export const useInventory = () => useQuery({ queryKey: queryKeys.inventory, queryFn: api.inventory });
export const useProductionOrders = () => useQuery({ queryKey: queryKeys.productionOrders, queryFn: api.productionOrders });
export const useAssumptions = () => useQuery({ queryKey: queryKeys.assumptions, queryFn: api.assumptions });

export const useDisruptions = (filters: DisruptionFilters = {}) =>
  useQuery({ queryKey: queryKeys.disruptions(filters), queryFn: () => api.disruptions(filters) });
export const useDisruption = (id: string) => useQuery({ queryKey: queryKeys.disruption(id), queryFn: () => api.disruption(id) });

// The server's in-process flag is authoritative; a stale RUNNING status must not keep polling forever.
const isLive = (view: InvestigationView | undefined) => Boolean(view?.isRunning);

/** Investigation view. Polls every 3s while running as a fallback to the SSE stream. */
export const useInvestigation = (id: string) =>
  useQuery({
    queryKey: queryKeys.investigation(id),
    queryFn: () => api.investigation(id),
    refetchInterval: (query) => (isLive(query.state.data) ? 3000 : false),
  });

export const useInvestigations = (ids: string[]) =>
  useQueries({ queries: ids.map((id) => ({ queryKey: queryKeys.investigation(id), queryFn: () => api.investigation(id), staleTime: 60_000 })) });

export const useSampleMessages = (enabled: boolean) =>
  useQuery({ queryKey: queryKeys.sampleMessages, queryFn: api.sampleMessages, enabled, staleTime: Infinity });

export const useRecoveryPlans = () => useQuery({ queryKey: queryKeys.recoveryPlans, queryFn: api.recoveryPlans });
export const useRecoveryPlan = (id: string) => useQuery({ queryKey: queryKeys.recoveryPlan(id), queryFn: () => api.recoveryPlan(id) });
export const useImpactReport = (id: string) => useQuery({ queryKey: queryKeys.report(id), queryFn: () => api.impactReport(id) });
export const useAuditLogs = (filters: AuditFilters) => useQuery({ queryKey: queryKeys.auditLogs(filters), queryFn: () => api.auditLogs(filters) });

export const useNotifications = () =>
  useQuery({ queryKey: queryKeys.notifications, queryFn: api.notifications, refetchInterval: 15_000 });

function useInvalidatingMutation<V, R>(fn: (vars: V) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateAll(client) });
}

export const useSimulate = () =>
  useInvalidatingMutation(({ kind, rawMessage }: { kind: 'supplier' | 'transport'; rawMessage: string }) =>
    kind === 'supplier' ? api.simulateSupplier(rawMessage) : api.simulateShipment(rawMessage),
  );
export const useResetDemo = () => useInvalidatingMutation(() => api.resetDemo());
export const useRerunInvestigation = () => useInvalidatingMutation((id: string) => api.rerunInvestigation(id));
export const useDecision = (planId: string) => useInvalidatingMutation((body: DecisionBody) => api.decide(planId, body));
export const useAdvanceAction = () =>
  useInvalidatingMutation(({ id, status }: { id: string; status: 'IN_PROGRESS' | 'COMPLETED' }) => api.updateAction(id, status));
export const useCloseDisruption = (disruptionId: string) =>
  useInvalidatingMutation((body: CloseDisruptionBody) => api.closeDisruption(disruptionId, body));
export const useMarkNotificationRead = () => useInvalidatingMutation((id: string) => api.markNotificationRead(id));
export const useMarkAllNotificationsRead = () => useInvalidatingMutation(() => api.markAllNotificationsRead());

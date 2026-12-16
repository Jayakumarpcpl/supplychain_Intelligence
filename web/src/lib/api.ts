import { tokenStore } from '../auth/token-store';
import type {
  AssumptionsResponse,
  AuditFilters,
  AuditLogEntry,
  CloseDisruptionBody,
  DashboardSummary,
  DecisionBody,
  DisruptionDetail,
  DisruptionFilters,
  DisruptionListItem,
  ImpactReport,
  InventoryListItem,
  InvestigationView,
  ListResponse,
  LoginResponse,
  MeResponse,
  Notification,
  NotificationsResponse,
  ProductionOrderListItem,
  PurchaseOrderListItem,
  RecoveryAction,
  RecoveryPlanDetail,
  RecoveryPlanListItem,
  RerunResponse,
  ResetResponse,
  SampleMessages,
  SimulateResponse,
  SupplierDetail,
  SupplierListItem,
} from './types';

const baseUrl: string = import.meta.env.VITE_API_URL ?? '';

export interface ApiIssue {
  path: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly issues: ApiIssue[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export type QueryParams = Record<string, string | number | boolean | null | undefined>;

/** Builds "?a=1&b=2", dropping empty values (list endpoints reject unknown or blank params). */
export function buildQueryString(params?: QueryParams): string {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export function apiUrl(path: string): string {
  return `${baseUrl}${path}`;
}

let unauthorizedHandler: (() => void) | null = null;

/** Registered by the AuthProvider: called on any 401 so the app logs out and returns to /login. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export function handleUnauthorized(): void {
  tokenStore.clear();
  unauthorizedHandler?.();
}

export function authHeaders(): Record<string, string> {
  const token = tokenStore.get();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function isIssueList(value: unknown): value is ApiIssue[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'object' && v !== null && 'message' in v);
}

/** Turns a failed response into an ApiError with the server's message and validation issues. */
export async function toApiError(res: Response): Promise<ApiError> {
  let message = `Request failed (${res.status})`;
  let issues: ApiIssue[] = [];
  try {
    const body: unknown = await res.json();
    if (typeof body === 'object' && body !== null) {
      const record = body as Record<string, unknown>;
      if (typeof record.error === 'string') message = record.error;
      if (isIssueList(record.details)) issues = record.details;
    }
  } catch {
    // non-JSON error body: keep the generic message
  }
  return new ApiError(message, res.status, issues);
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH';
  body?: unknown;
  query?: QueryParams;
  signal?: AbortSignal;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json', ...authHeaders() };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(apiUrl(`${path}${buildQueryString(options.query)}`), {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
  });
  if (res.status === 401 && path !== '/api/auth/login') handleUnauthorized();
  if (!res.ok) throw await toApiError(res);
  return (await res.json()) as T;
}

/** Human-readable error text, including field issues for 400 responses. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const details = error.issues.map((i) => (i.path ? `${i.path}: ${i.message}` : i.message)).join('; ');
    return details ? `${error.message} (${details})` : error.message;
  }
  if (error instanceof Error) return error.message;
  return 'Unexpected error';
}

const enc = encodeURIComponent;

export const api = {
  login: (email: string, password: string) => apiRequest<LoginResponse>('/api/auth/login', { method: 'POST', body: { email, password } }),
  me: () => apiRequest<MeResponse>('/api/auth/me'),

  dashboard: () => apiRequest<DashboardSummary>('/api/dashboard/summary'),
  suppliers: () => apiRequest<ListResponse<SupplierListItem>>('/api/suppliers'),
  supplier: (id: string) => apiRequest<SupplierDetail>(`/api/suppliers/${enc(id)}`),
  purchaseOrders: () => apiRequest<ListResponse<PurchaseOrderListItem>>('/api/purchase-orders'),
  inventory: () => apiRequest<ListResponse<InventoryListItem>>('/api/inventory'),
  productionOrders: () => apiRequest<ListResponse<ProductionOrderListItem>>('/api/production-orders'),
  assumptions: () => apiRequest<AssumptionsResponse>('/api/settings/assumptions'),

  disruptions: (filters: DisruptionFilters = {}) => apiRequest<ListResponse<DisruptionListItem>>('/api/disruptions', { query: { ...filters } }),
  disruption: (id: string) => apiRequest<DisruptionDetail>(`/api/disruptions/${enc(id)}`),
  investigation: (id: string) => apiRequest<InvestigationView>(`/api/disruptions/${enc(id)}/investigation`),
  rerunInvestigation: (id: string) => apiRequest<RerunResponse>(`/api/disruptions/${enc(id)}/investigation/rerun`, { method: 'POST' }),
  closeDisruption: (id: string, body: CloseDisruptionBody) => apiRequest<unknown>(`/api/disruptions/${enc(id)}/close`, { method: 'POST', body }),

  sampleMessages: () => apiRequest<SampleMessages>('/api/simulate/sample-messages'),
  simulateSupplier: (rawMessage: string) => apiRequest<SimulateResponse>('/api/simulate/supplier-update', { method: 'POST', body: { rawMessage } }),
  simulateShipment: (rawMessage: string) => apiRequest<SimulateResponse>('/api/simulate/shipment-update', { method: 'POST', body: { rawMessage } }),
  resetDemo: () => apiRequest<ResetResponse>('/api/simulate/reset', { method: 'POST' }),

  recoveryPlans: () => apiRequest<ListResponse<RecoveryPlanListItem>>('/api/recovery-plans'),
  recoveryPlan: (id: string) => apiRequest<RecoveryPlanDetail>(`/api/recovery-plans/${enc(id)}`),
  decide: (id: string, body: DecisionBody) => apiRequest<unknown>(`/api/recovery-plans/${enc(id)}/decision`, { method: 'POST', body }),
  updateAction: (id: string, status: 'IN_PROGRESS' | 'COMPLETED') =>
    apiRequest<RecoveryAction>(`/api/recovery-actions/${enc(id)}`, { method: 'PATCH', body: { status } }),

  impactReport: (disruptionId: string) => apiRequest<ImpactReport>(`/api/reports/impact/${enc(disruptionId)}`),
  auditLogs: (filters: AuditFilters = {}) => apiRequest<{ items: AuditLogEntry[] }>('/api/audit-logs', { query: { ...filters } }),

  notifications: () => apiRequest<NotificationsResponse>('/api/notifications'),
  markNotificationRead: (id: string) => apiRequest<Notification>(`/api/notifications/${enc(id)}/read`, { method: 'POST' }),
  markAllNotificationsRead: () => apiRequest<{ updated: number }>('/api/notifications/read-all', { method: 'POST' }),
};

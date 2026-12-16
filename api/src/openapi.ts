import { OpenAPIRegistry, OpenApiGeneratorV3, extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
import { z, type AnyZodObject } from 'zod';
import { PERMISSIONS, type Permission } from './config/permissions';
import { loginSchema } from './routes/auth';
import { actionUpdateBody, auditQuery, closeDisruptionBody, decisionBody, disruptionQuery, inventoryQuery, simulateMessageBody } from './routes/schemas';

extendZodWithOpenApi(z);

type Method = 'get' | 'post' | 'patch';

interface RouteDoc {
  method: Method;
  path: string;
  summary: string;
  permission?: Permission;
  body?: AnyZodObject;
  query?: AnyZodObject;
  params?: string[];
  stateChange?: boolean;
}

/** Every API route. Kept next to the request schemas so the docs cannot drift from validation. */
export const ROUTES: RouteDoc[] = [
  { method: 'get', path: '/api/health', summary: 'Health check (public)' },
  { method: 'post', path: '/api/auth/login', summary: 'Log in and receive a JWT (rate limited)', body: loginSchema },
  { method: 'get', path: '/api/auth/me', summary: 'Current user and permissions' },
  { method: 'get', path: '/api/dashboard/summary', summary: 'Executive dashboard KPIs and charts', permission: 'dashboard:view' },
  { method: 'get', path: '/api/suppliers', summary: 'Suppliers with performance', permission: 'suppliers:view' },
  { method: 'get', path: '/api/suppliers/{id}', summary: 'Supplier detail', permission: 'suppliers:view', params: ['id'] },
  { method: 'get', path: '/api/purchase-orders', summary: 'Purchase orders with delay and linked disruption', permission: 'purchaseOrders:view' },
  { method: 'get', path: '/api/inventory', summary: 'Inventory with days of cover', permission: 'inventory:view', query: inventoryQuery },
  { method: 'get', path: '/api/production-orders', summary: 'Production orders with risk status', permission: 'production:view' },
  { method: 'get', path: '/api/settings/assumptions', summary: 'Sample cost assumptions', permission: 'reports:view' },
  { method: 'get', path: '/api/disruptions', summary: 'Disruptions (filters: supplier, facility, material, severity, date)', permission: 'disruptions:view', query: disruptionQuery },
  { method: 'get', path: '/api/disruptions/{id}', summary: 'Disruption detail', permission: 'disruptions:view', params: ['id'] },
  { method: 'get', path: '/api/disruptions/{id}/investigation', summary: 'Agent steps with findings', permission: 'disruptions:view', params: ['id'] },
  { method: 'get', path: '/api/disruptions/{id}/investigation/stream', summary: 'Server-Sent Events: live agent progress', permission: 'disruptions:view', params: ['id'] },
  { method: 'post', path: '/api/disruptions/{id}/investigation/rerun', summary: 'Re-run investigation (idempotent)', permission: 'investigation:run', params: ['id'], stateChange: true },
  { method: 'post', path: '/api/disruptions/{id}/close', summary: 'Close a disruption with the final outcome', permission: 'disruptions:close', params: ['id'], body: closeDisruptionBody, stateChange: true },
  { method: 'get', path: '/api/simulate/sample-messages', summary: 'Sample supplier email and carrier message', permission: 'disruptions:simulate' },
  { method: 'post', path: '/api/simulate/supplier-update', summary: 'Simulated supplier email: creates the event and runs the orchestrator', permission: 'disruptions:simulate', body: simulateMessageBody, stateChange: true },
  { method: 'post', path: '/api/simulate/shipment-update', summary: 'Simulated carrier message (transport delay)', permission: 'disruptions:simulate', body: simulateMessageBody, stateChange: true },
  { method: 'post', path: '/api/simulate/reset', summary: 'Reset the simulated demo data', permission: 'demo:reset', stateChange: true },
  { method: 'get', path: '/api/recovery-plans', summary: 'Recovery plans', permission: 'recovery:view' },
  { method: 'get', path: '/api/recovery-plans/{id}', summary: 'Recovery plan with options, approvals and actions', permission: 'recovery:view', params: ['id'] },
  { method: 'post', path: '/api/recovery-plans/{id}/decision', summary: 'Approve / reject / request modification (never creates a PO)', permission: 'approvals:decide', params: ['id'], body: decisionBody, stateChange: true },
  { method: 'patch', path: '/api/recovery-actions/{id}', summary: 'Advance a recovery action (owning department or ADMIN)', permission: 'actions:update', params: ['id'], body: actionUpdateBody, stateChange: true },
  { method: 'get', path: '/api/reports/impact/{disruptionId}', summary: 'Business impact report', permission: 'reports:view', params: ['disruptionId'] },
  { method: 'get', path: '/api/audit-logs', summary: 'Audit log', permission: 'audit:view', query: auditQuery },
  { method: 'get', path: '/api/notifications', summary: 'Notifications for the current user', permission: 'notifications:view' },
  { method: 'post', path: '/api/notifications/read-all', summary: 'Mark all notifications read', permission: 'notifications:view', stateChange: true },
  { method: 'post', path: '/api/notifications/{id}/read', summary: 'Mark one notification read', permission: 'notifications:view', params: ['id'], stateChange: true },
];

export function buildOpenApiDocument() {
  const registry = new OpenAPIRegistry();
  registry.registerComponent('securitySchemes', 'bearerAuth', { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' });
  for (const route of ROUTES) {
    const roles = route.permission ? (PERMISSIONS[route.permission] as readonly string[]).join(', ') : 'public';
    const isPublic = route.path === '/api/health' || route.path === '/api/auth/login';
    registry.registerPath({
      method: route.method,
      path: route.path,
      summary: route.summary,
      description: `Permission: ${route.permission ?? 'authenticated'} (roles: ${roles}).${route.stateChange ? ' Writes an audit log entry.' : ''}`,
      security: isPublic ? [] : [{ bearerAuth: [] }],
      request: {
        params: route.params ? z.object(Object.fromEntries(route.params.map((p) => [p, z.string()]))) : undefined,
        query: route.query,
        body: route.body ? { content: { 'application/json': { schema: route.body } } } : undefined,
      },
      responses: {
        200: { description: 'OK' },
        400: { description: 'Validation error' },
        ...(isPublic ? {} : { 401: { description: 'Not authenticated' }, 403: { description: 'Role not permitted' } }),
      },
    });
  }
  return new OpenApiGeneratorV3(registry.definitions).generateDocument({
    openapi: '3.0.3',
    info: { title: 'SupplyChainIQ API', version: '1.0.0', description: 'Supply chain risk & response API. All data is Simulated demo data.' },
  });
}

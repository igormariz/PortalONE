/**
 * Permission codes that grant read visibility to each module. They mirror the
 * RBAC checks enforced by the API routes so dashboard sections and shortcuts
 * are only rendered (and fetched) for profiles with module access.
 */
export const CRM_ACCESS_PERMISSIONS = [
  'crm:read',
  'crm:manage',
  'crm:view_all',
] as const;

export const WAREHOUSE_ACCESS_PERMISSIONS = [
  'equipment:read',
  'equipment:manage',
] as const;

export const EVENTS_ACCESS_PERMISSIONS = [
  'events:read',
  'events:manage',
] as const;

export const LOGISTICS_ACCESS_PERMISSIONS = [
  'logistics:read',
  'logistics:manage',
] as const;

export const COORDINATOR_ACCESS_PERMISSIONS = [
  'coordinator:read',
  'coordinator:manage',
  'coordinator:view_all',
] as const;

export const CONTRACTS_ACCESS_PERMISSIONS = [
  'contracts:read',
  'contracts:manage',
  'contracts:view_all',
] as const;

export function hasAnyModulePermission(
  permissions: readonly string[],
  hasPermission: (permissionCode: string) => boolean,
): boolean {
  return permissions.some((code) => hasPermission(code));
}

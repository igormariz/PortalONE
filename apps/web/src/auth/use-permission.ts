import { RECORDS_DELETE_PERMISSION } from '@portalone/shared';
import { useAuth } from '@/auth/auth-context';

/** UX-only permission check. The backend always enforces the real rule. */
export function usePermission(permissionCode: string): boolean {
  return useAuth().hasPermission(permissionCode);
}

/**
 * Dedicated helper for permanent record deletion visibility across the entire
 * app. Never bypasses for administrators — always reflects `records:delete`.
 */
export function useCanDeleteRecords(): boolean {
  return usePermission(RECORDS_DELETE_PERMISSION);
}

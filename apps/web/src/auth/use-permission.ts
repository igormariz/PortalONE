import { useAuth } from '@/auth/auth-context';

/** UX-only permission check. The backend always enforces the real rule. */
export function usePermission(permissionCode: string): boolean {
  return useAuth().hasPermission(permissionCode);
}

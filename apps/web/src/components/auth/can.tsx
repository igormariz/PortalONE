import type { ReactNode } from 'react';
import { usePermission } from '@/auth/use-permission';

type CanProps = {
  permission: string;
  children: ReactNode;
  fallback?: ReactNode;
};

/** Renders children only when the current user has the permission (UX only). */
export function Can({ permission, children, fallback = null }: CanProps) {
  const allowed = usePermission(permission);
  return allowed ? children : fallback;
}

import type { AuthUser, RoleSummary } from '@portalone/shared';

export type AuthContext = {
  sessionId: string;
  user: AuthUser;
  roles: RoleSummary[];
  permissions: string[];
};

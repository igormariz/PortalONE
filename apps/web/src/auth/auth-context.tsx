import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  authProfileSchema,
  type AuthSession,
  type AuthUser,
  type LoginRequest,
  type RoleSummary,
} from '@portalone/shared';
import {
  apiRequest,
  loginRequest,
  logoutRequest,
  refreshSession,
  setSessionListener,
} from '@/lib/api';
type AuthState =
  | { status: 'loading'; user: null; roles: []; permissions: [] }
  | { status: 'anonymous'; user: null; roles: []; permissions: [] }
  | {
      status: 'authenticated';
      user: AuthUser;
      roles: RoleSummary[];
      permissions: string[];
    };

type AuthContextValue = {
  status: AuthState['status'];
  user: AuthUser | null;
  roles: RoleSummary[];
  permissions: string[];
  login: (input: LoginRequest) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  hasPermission: (permissionCode: string) => boolean;
};

const initialState: AuthState = {
  status: 'loading',
  user: null,
  roles: [],
  permissions: [],
};

const anonymousState: AuthState = {
  status: 'anonymous',
  user: null,
  roles: [],
  permissions: [],
};

const AuthContext = createContext<AuthContextValue | null>(null);

function fromSession(session: AuthSession): AuthState {
  return {
    status: 'authenticated',
    user: session.user,
    roles: session.roles,
    permissions: session.permissions,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(initialState);

  useEffect(() => {
    let active = true;

    const unsubscribe = setSessionListener((session) => {
      if (!active) {
        return;
      }

      setState(session ? fromSession(session) : anonymousState);
    });

    void refreshSession().catch(() => {
      if (active) {
        setState(anonymousState);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const login = useCallback(async (input: LoginRequest) => {
    const session = await loginRequest(input);
    setState(fromSession(session));
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } finally {
      setState(anonymousState);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const profile = await apiRequest('/api/private/auth/me', {
        schema: authProfileSchema,
      });
      setState({
        status: 'authenticated',
        user: profile.user,
        roles: profile.roles,
        permissions: profile.permissions,
      });
    } catch {
      await refreshSession();
    }
  }, []);

  const hasPermission = useCallback(
    (permissionCode: string) =>
      state.status === 'authenticated' && state.permissions.includes(permissionCode),
    [state],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      status: state.status,
      user: state.user,
      roles: state.roles,
      permissions: state.permissions,
      login,
      logout,
      refreshProfile,
      hasPermission,
    }),
    [state, login, logout, refreshProfile, hasPermission],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return context;
}

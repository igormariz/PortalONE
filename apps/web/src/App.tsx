import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/auth/auth-context';
import { PublicOnly, RequireAuth } from '@/components/auth/route-guards';
import { RequirePermission } from '@/components/auth/require-permission';
import { AppLayout } from '@/components/layout/app-layout';
import { AuditPage } from '@/pages/audit-page';
import { DashboardPage } from '@/pages/dashboard-page';
import { LoginPage } from '@/pages/login-page';
import { RolesPage } from '@/pages/roles-page';
import { UsersPage } from '@/pages/users-page';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<PublicOnly />}>
            <Route path="/login" element={<LoginPage />} />
          </Route>

          <Route element={<RequireAuth />}>
            <Route element={<AppLayout />}>
              <Route index element={<DashboardPage />} />
              <Route
                path="usuarios"
                element={
                  <RequirePermission permission="users:read">
                    <UsersPage />
                  </RequirePermission>
                }
              />
              <Route
                path="perfis"
                element={
                  <RequirePermission permission="roles:read">
                    <RolesPage />
                  </RequirePermission>
                }
              />
              <Route
                path="auditoria"
                element={
                  <RequirePermission permission="audit:read">
                    <AuditPage />
                  </RequirePermission>
                }
              />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

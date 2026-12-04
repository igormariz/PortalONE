import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/auth/auth-context';
import { PublicOnly, RequireAuth } from '@/components/auth/route-guards';
import { RequirePermission } from '@/components/auth/require-permission';
import { AppLayout } from '@/components/layout/app-layout';
import { AuditPage } from '@/pages/audit-page';
import { ContractDetailPage } from '@/pages/contract-detail-page';
import { ContractTemplateEditorPage } from '@/pages/contract-template-editor-page';
import { ContractTemplatesPage } from '@/pages/contract-templates-page';
import { ContractsPage } from '@/pages/contracts-page';
import { CrmPage } from '@/pages/crm-page';
import { DashboardPage } from '@/pages/dashboard-page';
import { LoginPage } from '@/pages/login-page';
import { PeoplePage } from '@/pages/people-page';
import { RolesPage } from '@/pages/roles-page';
import { SettingsPage } from '@/pages/settings-page';
import { UsersPage } from '@/pages/users-page';
import { VenuesPage } from '@/pages/venues-page';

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
                path="pessoas"
                element={
                  <RequirePermission permission="people:read">
                    <PeoplePage />
                  </RequirePermission>
                }
              />
              <Route
                path="crm"
                element={
                  <RequirePermission permission="crm:read">
                    <CrmPage />
                  </RequirePermission>
                }
              />
              <Route
                path="modelos-contrato"
                element={
                  <RequirePermission permission="contracts:read">
                    <ContractTemplatesPage />
                  </RequirePermission>
                }
              />
              <Route
                path="contratos"
                element={
                  <RequirePermission permission="contracts:read">
                    <ContractsPage />
                  </RequirePermission>
                }
              />
              <Route
                path="contratos/:id"
                element={
                  <RequirePermission permission="contracts:read">
                    <ContractDetailPage />
                  </RequirePermission>
                }
              />
              <Route
                path="modelos-contrato/novo"
                element={
                  <RequirePermission permission="contracts:read">
                    <ContractTemplateEditorPage />
                  </RequirePermission>
                }
              />
              <Route
                path="modelos-contrato/:id"
                element={
                  <RequirePermission permission="contracts:read">
                    <ContractTemplateEditorPage />
                  </RequirePermission>
                }
              />
              <Route
                path="locais"
                element={
                  <RequirePermission permission="venues:read">
                    <VenuesPage />
                  </RequirePermission>
                }
              />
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
                path="configuracoes"
                element={
                  <RequirePermission permission="settings:read">
                    <SettingsPage />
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

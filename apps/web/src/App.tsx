import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useSearchParams,
} from 'react-router-dom';
import { AuthProvider } from '@/auth/auth-context';
import { RealtimeProvider } from '@/lib/realtime';
import { PublicOnly, RequireAuth } from '@/components/auth/route-guards';
import { RequirePermission } from '@/components/auth/require-permission';
import { AppLayout } from '@/components/layout/app-layout';
import { AdmFinanceiroPage } from '@/pages/adm-financeiro-page';
import { AgendaEventsPage } from '@/pages/agenda-events-page';
import { AuditPage } from '@/pages/audit-page';
import { ContractDetailPage } from '@/pages/contract-detail-page';
import { ContractTemplateEditorPage } from '@/pages/contract-template-editor-page';
import { CoordinatorEventPage } from '@/pages/coordinator-event-page';
import { CoordinatorPage } from '@/pages/coordinator-page';
import { CrmPage } from '@/pages/crm-page';
import { DashboardPage } from '@/pages/dashboard-page';
import { EventDetailPage } from '@/pages/event-detail-page';
import { EventsPage } from '@/pages/events-page';
import { LogisticsEventPage } from '@/pages/logistics-event-page';
import { LogisticsKitPage } from '@/pages/logistics-kit-page';
import { LogisticsPage } from '@/pages/logistics-page';
import { LoginPage } from '@/pages/login-page';
import { MyEventsPage } from '@/pages/my-events-page';
import { PeoplePage } from '@/pages/people-page';
import { SettingsPage } from '@/pages/settings-page';
import { UniversityManualPage } from '@/pages/university-manual-page';
import { UniversityOnePage } from '@/pages/university-one-page';
import { UsersPage } from '@/pages/users-page';
import { VenuesPage } from '@/pages/venues-page';
import { WarehouseCheckoutScannerPage } from '@/pages/warehouse-checkout-scanner-page';
import { WarehouseCaseModelDetailPage } from '@/pages/warehouse-case-model-detail-page';
import { WarehouseDispatchPage } from '@/pages/warehouse-dispatch-page';
import { WarehouseEquipmentListPage } from '@/pages/warehouse-equipment-list-page';
import { WarehouseItemModelDetailPage } from '@/pages/warehouse-item-model-detail-page';
import { WarehousePage } from '@/pages/warehouse-page';
import { MaintenancePage } from '@/pages/maintenance-page';
import { MaintenanceDetailPage } from '@/pages/maintenance-detail-page';
import { WarehouseUnitGate } from '@/components/warehouse/warehouse-unit-gate';

function ContractsRedirect() {
  const [searchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'modelos' ? 'modelos' : 'contratos';

  return <Navigate to={`/adm-financeiro?tab=${tab}`} replace />;
}

function SettingsRedirect() {
  const [searchParams] = useSearchParams();
  const query = searchParams.toString();

  return (
    <Navigate
      to={`/configuracoes${query ? `?${query}` : ''}`}
      replace
    />
  );
}

const CRM_PERMISSIONS = ['crm:read', 'crm:manage', 'crm:view_all'];

function CrmRoute() {
  const [searchParams] = useSearchParams();
  const tab = searchParams.get('tab');

  if (tab === 'contratos' || tab === 'modelos') {
    return <Navigate to={`/adm-financeiro?tab=${tab}`} replace />;
  }

  return (
    <RequirePermission anyOf={CRM_PERMISSIONS}>
      <CrmPage />
    </RequirePermission>
  );
}

function WarehouseDispatchRoute() {
  const [searchParams] = useSearchParams();
  const listId = searchParams.get('listId');

  if (listId) {
    const unitId = searchParams.get('unitId');
    return (
      <Navigate
        to={`/armazem/expedicao/listas/${listId}${unitId ? `?unitId=${unitId}` : ''}`}
        replace
      />
    );
  }

  return (
    <RequirePermission anyOf={['equipment:read', 'equipment:manage']}>
      <WarehouseDispatchPage />
    </RequirePermission>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <RealtimeProvider>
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
              <Route path="crm" element={<CrmRoute />} />
              <Route
                path="agenda-de-eventos"
                element={
                  <RequirePermission
                    anyOf={[
                      'events:read',
                      'events:manage',
                      'crm:read',
                      'crm:manage',
                      'crm:view_all',
                      'settings:manage',
                    ]}
                  >
                    <AgendaEventsPage />
                  </RequirePermission>
                }
              />
              <Route path="meus-eventos" element={<MyEventsPage />} />
              <Route
                path="eventos"
                element={
                  <RequirePermission anyOf={['events:read', 'events:manage']}>
                    <EventsPage />
                  </RequirePermission>
                }
              />
              <Route
                path="eventos/:id"
                element={
                  <RequirePermission anyOf={['events:read', 'events:manage']}>
                    <EventDetailPage />
                  </RequirePermission>
                }
              />
              <Route
                path="armazem"
                element={
                  <RequirePermission anyOf={['equipment:read', 'equipment:manage']}>
                    <WarehouseUnitGate>
                      <WarehousePage />
                    </WarehouseUnitGate>
                  </RequirePermission>
                }
              />
              <Route
                path="armazem/modelos/:modelId"
                element={
                  <RequirePermission anyOf={['equipment:read', 'equipment:manage']}>
                    <WarehouseUnitGate>
                      <WarehouseItemModelDetailPage />
                    </WarehouseUnitGate>
                  </RequirePermission>
                }
              />
              <Route
                path="armazem/cases/:caseModelId"
                element={
                  <RequirePermission anyOf={['equipment:read', 'equipment:manage']}>
                    <WarehouseUnitGate>
                      <WarehouseCaseModelDetailPage />
                    </WarehouseUnitGate>
                  </RequirePermission>
                }
              />
              <Route
                path="armazem/expedicao/listas/:listId"
                element={
                  <RequirePermission anyOf={['equipment:read', 'equipment:manage']}>
                    <WarehouseUnitGate>
                      <WarehouseEquipmentListPage />
                    </WarehouseUnitGate>
                  </RequirePermission>
                }
              />
              <Route
                path="armazem/expedicao/:eventId"
                element={
                  <RequirePermission anyOf={['equipment:read', 'equipment:manage']}>
                    <WarehouseUnitGate>
                      <WarehouseDispatchRoute />
                    </WarehouseUnitGate>
                  </RequirePermission>
                }
              />
              <Route
                path="armazem/expedicao/:eventId/conferencia"
                element={
                  <RequirePermission anyOf={['equipment:read', 'equipment:manage']}>
                    <WarehouseUnitGate>
                      <WarehouseCheckoutScannerPage />
                    </WarehouseUnitGate>
                  </RequirePermission>
                }
              />
              <Route
                path="manutencao"
                element={
                  <RequirePermission anyOf={['maintenance:read', 'maintenance:manage']}>
                    <MaintenancePage />
                  </RequirePermission>
                }
              />
              <Route
                path="manutencao/:orderId"
                element={
                  <RequirePermission anyOf={['maintenance:read', 'maintenance:manage']}>
                    <MaintenanceDetailPage />
                  </RequirePermission>
                }
              />
              <Route
                path="logistica"
                element={
                  <RequirePermission anyOf={['logistics:read', 'logistics:manage']}>
                    <LogisticsPage />
                  </RequirePermission>
                }
              />
              <Route
                path="logistica/eventos/:eventId"
                element={
                  <RequirePermission anyOf={['logistics:read', 'logistics:manage']}>
                    <LogisticsEventPage />
                  </RequirePermission>
                }
              />
              <Route
                path="logistica/kits/novo"
                element={
                  <RequirePermission anyOf={['logistics:read', 'logistics:manage']}>
                    <LogisticsKitPage />
                  </RequirePermission>
                }
              />
              <Route
                path="logistica/kits/:kitId"
                element={
                  <RequirePermission anyOf={['logistics:read', 'logistics:manage']}>
                    <LogisticsKitPage />
                  </RequirePermission>
                }
              />
              <Route
                path="coordenador"
                element={
                  <RequirePermission
                    anyOf={[
                      'coordinator:read',
                      'coordinator:manage',
                      'coordinator:view_all',
                    ]}
                  >
                    <CoordinatorPage />
                  </RequirePermission>
                }
              />
              <Route
                path="coordenador/eventos/:eventId"
                element={
                  <RequirePermission
                    anyOf={[
                      'coordinator:read',
                      'coordinator:manage',
                      'coordinator:view_all',
                    ]}
                  >
                    <CoordinatorEventPage />
                  </RequirePermission>
                }
              />
              <Route
                path="adm-financeiro"
                element={
                  <RequirePermission
                    anyOf={[
                      'contracts:read',
                      'contracts:manage',
                      'contracts:view_all',
                      'settings:read',
                      'settings:manage',
                      'finance:read',
                      'finance:manage',
                    ]}
                  >
                    <AdmFinanceiroPage />
                  </RequirePermission>
                }
              />
              <Route
                path="modelos-contrato"
                element={<Navigate to="/adm-financeiro?tab=modelos" replace />}
              />
              <Route path="contratos" element={<ContractsRedirect />} />
              <Route
                path="contratos/:id"
                element={
                  <RequirePermission
                    anyOf={['contracts:read', 'contracts:manage', 'contracts:view_all']}
                  >
                    <ContractDetailPage />
                  </RequirePermission>
                }
              />
              <Route
                path="modelos-contrato/novo"
                element={
                  <RequirePermission
                    anyOf={[
                      'contracts:read',
                      'contracts:manage',
                      'contracts:view_all',
                      'settings:read',
                      'settings:manage',
                    ]}
                  >
                    <ContractTemplateEditorPage />
                  </RequirePermission>
                }
              />
              <Route
                path="modelos-contrato/:id"
                element={
                  <RequirePermission
                    anyOf={[
                      'contracts:read',
                      'contracts:manage',
                      'contracts:view_all',
                      'settings:read',
                      'settings:manage',
                    ]}
                  >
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
                  <RequirePermission anyOf={['users:read', 'roles:read']}>
                    <UsersPage />
                  </RequirePermission>
                }
              />
              <Route
                path="perfis"
                element={<Navigate to="/usuarios?tab=perfis" replace />}
              />
              <Route
                path="configuracoes"
                element={
                  <RequirePermission permission="settings:read">
                    <SettingsPage />
                  </RequirePermission>
                }
              />
              <Route path="settings" element={<SettingsRedirect />} />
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

          <Route element={<RequireAuth />}>
            <Route path="universidade-one" element={<UniversityOnePage />} />
            <Route path="universidade-one/manual" element={<UniversityManualPage />} />
            <Route
              path="universidade-one/manual/:moduleSlug"
              element={<UniversityManualPage />}
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </RealtimeProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

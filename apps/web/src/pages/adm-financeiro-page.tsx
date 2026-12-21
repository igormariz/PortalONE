import { useEffect } from 'react';
import { FileSignature, FileText, Receipt } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { AdminEventInvoicesPanel } from '@/components/finance/admin-event-invoices-panel';
import { PageHeader } from '@/components/page-header';
import { StudioSlidingTabs } from '@/components/ui/studio-primitives';
import { ContractTemplatesPage } from '@/pages/contract-templates-page';
import { ContractsPage } from '@/pages/contracts-page';

type AdmFinanceiroTab = 'contratos' | 'modelos' | 'nfs';

export function AdmFinanceiroPage() {
  const { hasPermission } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const canAccessContracts = [
    'contracts:read',
    'contracts:manage',
    'contracts:view_all',
  ].some((permission) => hasPermission(permission));
  const canAccessTemplates = [
    'contracts:read',
    'contracts:manage',
    'contracts:view_all',
    'settings:read',
    'settings:manage',
  ].some((permission) => hasPermission(permission));
  const canAccessFinance = ['finance:read', 'finance:manage'].some(
    (permission) => hasPermission(permission),
  );

  const tabs = [
    ...(canAccessContracts
      ? [
          {
            id: 'contratos' as const,
            label: 'Contratos',
            icon: <FileSignature className="size-4" />,
          },
        ]
      : []),
    ...(canAccessTemplates
      ? [
          {
            id: 'modelos' as const,
            label: 'Modelos de contrato',
            icon: <FileText className="size-4" />,
          },
        ]
      : []),
    ...(canAccessFinance
      ? [
          {
            id: 'nfs' as const,
            label: 'NF-es de Colaboradores',
            icon: <Receipt className="size-4" />,
          },
        ]
      : []),
  ];

  const defaultTab: AdmFinanceiroTab = canAccessContracts
    ? 'contratos'
    : canAccessTemplates
      ? 'modelos'
      : 'nfs';
  const requestedTab = searchParams.get('tab');
  const activeTab: AdmFinanceiroTab =
    requestedTab === 'nfs' && canAccessFinance
      ? 'nfs'
      : requestedTab === 'modelos' && canAccessTemplates
        ? 'modelos'
        : requestedTab === 'contratos' && canAccessContracts
          ? 'contratos'
          : defaultTab;

  useEffect(() => {
    if (requestedTab !== activeTab) {
      setSearchParams({ tab: activeTab }, { replace: true });
    }
  }, [activeTab, requestedTab, setSearchParams]);

  function switchTab(tab: AdmFinanceiroTab) {
    setSearchParams({ tab }, { replace: true });
  }

  return (
    <div className="sv-canvas-bg min-w-0 space-y-6">
      <PageHeader
        eyebrow="GESTÃO CONTRATUAL & FINANCEIRA"
        title="Adm/Financeiro"
        description="Contratos, modelos e NF-es enviadas pelos colaboradores para conferência e aprovação financeira."
      />

      {tabs.length > 1 ? (
        <StudioSlidingTabs<AdmFinanceiroTab>
          ariaLabel="Seções do Adm/Financeiro"
          activeTab={activeTab}
          onChange={switchTab}
          tabs={tabs}
        />
      ) : null}

      {activeTab === 'nfs' ? (
        <AdminEventInvoicesPanel />
      ) : activeTab === 'modelos' ? (
        <ContractTemplatesPage embedded />
      ) : (
        <ContractsPage embedded />
      )}
    </div>
  );
}

import { useEffect } from 'react';
import { FileSignature, FileText } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { PageHeader } from '@/components/page-header';
import { StudioSlidingTabs } from '@/components/ui/studio-primitives';
import { ContractTemplatesPage } from '@/pages/contract-templates-page';
import { ContractsPage } from '@/pages/contracts-page';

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
  ];
  const defaultTab: 'contratos' | 'modelos' = canAccessContracts
    ? 'contratos'
    : 'modelos';
  const requestedTab = searchParams.get('tab');
  const activeTab =
    requestedTab === 'modelos' && canAccessTemplates
      ? 'modelos'
      : requestedTab === 'contratos' && canAccessContracts
        ? 'contratos'
        : defaultTab;

  useEffect(() => {
    if (requestedTab !== activeTab) {
      setSearchParams({ tab: activeTab }, { replace: true });
    }
  }, [activeTab, requestedTab, setSearchParams]);

  function switchTab(tab: 'contratos' | 'modelos') {
    setSearchParams({ tab }, { replace: true });
  }

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow="GESTÃO CONTRATUAL & FINANCEIRA"
        title="Adm/Financeiro"
        description="Contratos e modelos liberados pelo comercial após a conclusão do lead para Ganho."
      />

      {tabs.length > 1 ? (
        <StudioSlidingTabs<'contratos' | 'modelos'>
          ariaLabel="Seções do Adm/Financeiro"
          activeTab={activeTab}
          onChange={switchTab}
          tabs={tabs}
        />
      ) : null}

      {activeTab === 'modelos' ? (
        <ContractTemplatesPage embedded />
      ) : (
        <ContractsPage embedded />
      )}
    </div>
  );
}

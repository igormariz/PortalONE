import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { PageHeader } from '@/components/page-header';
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
      ? [{ id: 'contratos' as const, label: 'Contratos' }]
      : []),
    ...(canAccessTemplates
      ? [{ id: 'modelos' as const, label: 'Modelos de contrato' }]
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
    <div className="space-y-6">
      <PageHeader
        title="Adm/Financeiro"
        description="Contratos e modelos liberados pelo comercial após a conclusão do lead para Ganho."
      />

      {tabs.length > 1 ? (
        <div
          role="tablist"
          aria-label="Seções do Adm/Financeiro"
          className="flex w-full gap-1 rounded-xl border border-border/70 bg-card p-1 sm:w-fit"
        >
          {tabs.map((tab) => {
            const selected = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => switchTab(tab.id)}
                className={
                  selected
                    ? 'min-h-11 min-w-0 flex-1 rounded-lg bg-primary px-2 text-xs font-medium text-primary-foreground shadow-sm sm:flex-none sm:px-4 sm:text-sm'
                    : 'min-h-11 min-w-0 flex-1 rounded-lg px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:flex-none sm:px-4 sm:text-sm'
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {activeTab === 'modelos' ? (
        <ContractTemplatesPage embedded />
      ) : (
        <ContractsPage embedded />
      )}
    </div>
  );
}

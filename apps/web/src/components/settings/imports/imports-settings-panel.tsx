import { useState } from 'react';
import { Boxes, FileSpreadsheet, type LucideIcon } from 'lucide-react';
import { SettingsDomainShell } from '@/components/settings/settings-domain-shell';
import { WarehouseImportModule } from '@/components/settings/imports/warehouse-import-module';
import { cn } from '@/lib/utils';

type ImportModuleId = 'warehouse';

type ImportModuleDefinition = {
  id: ImportModuleId;
  title: string;
  description: string;
  icon: LucideIcon;
};

const IMPORT_MODULES: ReadonlyArray<ImportModuleDefinition> = [
  {
    id: 'warehouse',
    title: 'Equipamentos, Cases e Kits de equipamentos',
    description:
      'Importe cadastros ou exporte a base completa de modelos, unidades de equipamentos, Cases, vínculos, Kits de equipamentos e itens de kit em .xlsx ou .csv.',
    icon: Boxes,
  },
];

export function ImportsSettingsPanel({
  canManage,
}: {
  canManage: boolean;
}) {
  const [activeModuleId, setActiveModuleId] =
    useState<ImportModuleId>('warehouse');

  return (
    <SettingsDomainShell
      domainId="imports"
      icon={FileSpreadsheet}
      title="Central de Import/Export"
      description="Importe cadastros em lote com pré-validação completa ou exporte toda a base de dados em Excel e CSV."
      tabs={[]}
      activeTab=""
      onTabChange={() => undefined}
      sectionTitle="Módulos disponíveis"
      sectionDescription="Selecione o tipo de cadastro para importar ou exportar."
    >
      <div className="min-w-0 space-y-4">
        <div
          className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
          role="group"
          aria-label="Módulos de importação e exportação"
        >
          {IMPORT_MODULES.map((module) => {
            const active = module.id === activeModuleId;
            const Icon = module.icon;
            return (
              <button
                key={module.id}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveModuleId(module.id)}
                className={cn(
                  'sv-surface sv-surface-interactive flex min-h-11 min-w-0 items-start gap-3 rounded-2xl p-4 text-left outline-none',
                  'focus-visible:border-amber-400 focus-visible:ring-[3px] focus-visible:ring-amber-500/20',
                  active &&
                    'border-amber-300/80 bg-amber-50/60 shadow-[0_12px_28px_-14px_rgba(245,158,11,0.35)]',
                )}
                data-import-module-card={module.id}
              >
                <span
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-2xl border',
                    active
                      ? 'border-amber-300 bg-white text-amber-700'
                      : 'border-zinc-200 bg-[#faf9f6] text-zinc-500',
                  )}
                >
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold tracking-tight text-zinc-950">
                      {module.title}
                    </span>
                    <span
                      className={cn(
                        'rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                        active
                          ? 'border-amber-200 bg-white text-amber-800'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-500',
                      )}
                    >
                      {active ? 'Ativo' : 'Disponível'}
                    </span>
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-zinc-600">
                    {module.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {activeModuleId === 'warehouse' ? (
          <WarehouseImportModule canManage={canManage} />
        ) : null}
      </div>
    </SettingsDomainShell>
  );
}

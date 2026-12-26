import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export type SettingsDomainTab = {
  id: string;
  label: string;
};

type SettingsDomainShellProps = {
  domainId: string;
  icon: LucideIcon;
  title: string;
  description: string;
  tabs: ReadonlyArray<SettingsDomainTab>;
  activeTab: string;
  onTabChange: (tab: string) => void;
  sectionTitle: string;
  sectionDescription: string;
  action?: ReactNode;
  beforeTabs?: ReactNode;
  children: ReactNode;
};

export function SettingsDomainShell({
  domainId,
  icon: Icon,
  title,
  description,
  tabs,
  activeTab,
  onTabChange,
  sectionTitle,
  sectionDescription,
  action,
  beforeTabs,
  children,
}: SettingsDomainShellProps) {
  return (
    <div className="min-w-0 space-y-4" data-settings-domain={domainId}>
      <div
        className="sv-surface sv-spotlight-cone rounded-3xl p-4 sm:p-5"
        data-settings-domain-banner={domainId}
      >
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-amber-200/80 bg-amber-50 text-amber-700">
            <Icon className="size-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold tracking-tight text-zinc-950">
              {title}
            </h2>
            <p className="mt-0.5 text-sm text-zinc-600">{description}</p>
          </div>
        </div>
      </div>

      {beforeTabs}

      {tabs.length > 0 ? (
        <div
          className="flex gap-2 overflow-x-auto pb-1"
          data-settings-domain-tabs={domainId}
        >
          {tabs.map((tab) => {
            const active = tab.id === activeTab;

            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => onTabChange(tab.id)}
                className={cn(
                  'min-h-11 shrink-0 rounded-full border px-3.5 text-sm font-medium transition-colors',
                  active
                    ? 'border-zinc-900 bg-zinc-900 text-white shadow-xs'
                    : 'border-zinc-200/80 bg-white text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900',
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      ) : null}

      <div
        className="flex flex-wrap items-center justify-between gap-3"
        data-settings-section-header={domainId}
      >
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{sectionTitle}</h3>
          <p className="text-xs text-muted-foreground">{sectionDescription}</p>
        </div>
        {action}
      </div>

      {children}
    </div>
  );
}

import { useCallback, useState } from 'react';
import { LayoutGrid, Table2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export type WarehouseCatalogViewMode = 'cards' | 'table';

function readStoredView(storageKey: string): WarehouseCatalogViewMode {
  if (typeof window === 'undefined') return 'cards';
  try {
    const stored = window.localStorage.getItem(storageKey);
    return stored === 'table' ? 'table' : 'cards';
  } catch {
    return 'cards';
  }
}

function writeStoredView(storageKey: string, mode: WarehouseCatalogViewMode) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, mode);
  } catch {
    // Preferência segue em memória quando o armazenamento não está disponível.
  }
}

export function useWarehouseCatalogView(storageKey: string) {
  const [view, setViewState] = useState<WarehouseCatalogViewMode>(() =>
    readStoredView(storageKey),
  );

  const setView = useCallback(
    (next: WarehouseCatalogViewMode) => {
      setViewState(next);
      writeStoredView(storageKey, next);
    },
    [storageKey],
  );

  return [view, setView] as const;
}

export function WarehouseCatalogViewToggle({
  value,
  onChange,
  className,
}: {
  value: WarehouseCatalogViewMode;
  onChange: (view: WarehouseCatalogViewMode) => void;
  className?: string;
}) {
  const options: Array<{
    value: WarehouseCatalogViewMode;
    label: string;
    icon: typeof LayoutGrid;
  }> = [
    { value: 'cards', label: 'Cartões', icon: LayoutGrid },
    { value: 'table', label: 'Tabela', icon: Table2 },
  ];

  return (
    <div
      role="group"
      aria-label="Visualização do catálogo"
      data-catalog-view-toggle="true"
      className={cn(
        'inline-flex w-full max-w-full shrink-0 items-center gap-1 rounded-2xl border border-zinc-200/80 bg-[#efede7]/85 p-1.5 sm:w-auto',
        className,
      )}
    >
      {options.map((option) => {
        const active = value === option.value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            data-catalog-view-option={option.value}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all sm:min-h-9 sm:flex-none sm:text-sm',
              active
                ? 'bg-white text-zinc-900 shadow-[0_6px_18px_-12px_rgba(217,119,6,0.55)] ring-1 ring-amber-300/70'
                : 'text-zinc-600 hover:bg-white/60 hover:text-zinc-900',
            )}
          >
            <Icon
              className={cn(
                'size-4 shrink-0',
                active ? 'text-amber-600' : 'text-zinc-500',
              )}
            />
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

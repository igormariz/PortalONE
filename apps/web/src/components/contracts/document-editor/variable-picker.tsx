import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ContractVariable } from '@portalone/shared';
import { Braces, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export function VariablePickerButton({
  variables,
  onInsert,
  compact = false,
  label = 'Variável',
}: {
  variables: ContractVariable[];
  onInsert: (key: string) => void;
  compact?: boolean;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [position, setPosition] = useState({ left: 16, top: 80 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      setSearch('');
      return;
    }

    const updatePosition = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(380, window.innerWidth - 24);
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
      const top = Math.max(12, Math.min(rect.bottom + 8, window.innerHeight - 420));
      setPosition({ left, top });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    const handlePointerDown = (event: PointerEvent) => {
      if (
        !panelRef.current?.contains(event.target as Node) &&
        !buttonRef.current?.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [open]);

  const groups = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');
    const filtered = variables.filter(
      (variable) =>
        !term ||
        variable.label.toLocaleLowerCase('pt-BR').includes(term) ||
        variable.key.toLocaleLowerCase('pt-BR').includes(term) ||
        variable.description.toLocaleLowerCase('pt-BR').includes(term),
    );
    const map = new Map<string, ContractVariable[]>();

    for (const variable of filtered) {
      const list = map.get(variable.group) ?? [];
      list.push(variable);
      map.set(variable.group, list);
    }

    return [...map.entries()];
  }, [variables, search]);

  return (
    <>
      <Button
        ref={buttonRef}
        type="button"
        variant="outline"
        size={compact ? 'icon-sm' : 'sm'}
        className="shrink-0"
        onClick={() => setOpen((current) => !current)}
        aria-label={label}
        title={label}
      >
        <Braces className="size-4" />
        {compact ? null : label}
      </Button>

      {open
        ? createPortal(
            <div
              ref={panelRef}
              data-slot="variable-panel"
              className="fixed z-[90] flex max-h-[min(420px,80dvh)] w-[min(380px,calc(100vw-24px))] flex-col overflow-hidden rounded-xl border border-border bg-popover shadow-2xl"
              style={{ left: position.left, top: position.top }}
            >
              <div className="flex items-center gap-2 border-b border-border/70 p-3">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Buscar variável..."
                    className="h-9 pl-9"
                    autoFocus
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setOpen(false)}
                  aria-label="Fechar variáveis"
                >
                  <X className="size-4" />
                </Button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
                {groups.length === 0 ? (
                  <p className="p-4 text-center text-sm text-muted-foreground">
                    Nenhuma variável encontrada.
                  </p>
                ) : (
                  groups.map(([group, items]) => (
                    <div key={group} className="mb-3 last:mb-0">
                      <p className="px-2 pb-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                        {group}
                      </p>
                      <div className="space-y-1">
                        {items.map((variable) => (
                          <button
                            key={variable.key}
                            type="button"
                            className={cn(
                              'flex min-h-11 w-full flex-col rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted',
                            )}
                            onClick={() => {
                              onInsert(variable.key);
                              setOpen(false);
                            }}
                          >
                            <span className="text-sm font-medium">{variable.label}</span>
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {`{{${variable.key}}}`}
                            </span>
                            <span className="line-clamp-1 text-[11px] text-muted-foreground">
                              {variable.description}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronsUpDown, Loader2, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export type ComboboxOption = {
  value: string;
  label: string;
  description?: string;
};

type ComboboxProps = {
  value: string | null;
  onChange: (value: string | null) => void;
  options: ComboboxOption[];
  placeholder: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  loading?: boolean;
  allowClear?: boolean;
  id?: string;
  className?: string;
};

export function Combobox({
  value,
  onChange,
  options,
  placeholder,
  searchPlaceholder = 'Pesquisar...',
  emptyMessage = 'Nenhum resultado.',
  disabled = false,
  loading = false,
  allowClear = false,
  id,
  className,
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = options.find((option) => option.value === value);

  const filteredOptions = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');

    if (!term) {
      return options;
    }

    return options.filter(
      (option) =>
        option.label.toLocaleLowerCase('pt-BR').includes(term) ||
        option.description?.toLocaleLowerCase('pt-BR').includes(term),
    );
  }, [options, search]);

  useEffect(() => {
    if (!open) {
      setSearch('');
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [open]);

  function selectValue(nextValue: string | null) {
    onChange(nextValue);
    setOpen(false);
  }

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <button
        id={id}
        type="button"
        className={cn(
          'flex h-11 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left text-base shadow-xs outline-none transition-[color,box-shadow] md:h-9 md:text-sm',
          'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50',
        )}
        onClick={() => setOpen((current) => !current)}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className={cn('truncate', !selected && 'text-muted-foreground')}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
      </button>

      {open ? (
        <div className="mt-2 overflow-hidden rounded-md border border-border bg-popover shadow-md">
          <div className="relative border-b border-border/70 p-2">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={searchPlaceholder}
              className="h-11 border-0 pl-8 shadow-none focus-visible:ring-0 md:h-9"
              autoFocus
            />
          </div>

          <div
            role="listbox"
            className="max-h-56 overflow-y-auto overscroll-contain p-1"
          >
            {loading ? (
              <div className="flex items-center justify-center gap-2 p-4 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Carregando...
              </div>
            ) : filteredOptions.length === 0 ? (
              <p className="p-4 text-center text-sm text-muted-foreground">
                {emptyMessage}
              </p>
            ) : (
              filteredOptions.map((option) => {
                const active = option.value === value;

                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={cn(
                      'flex min-h-11 w-full items-center gap-2 rounded-sm px-3 py-2 text-left text-sm hover:bg-muted',
                      active && 'bg-muted/70',
                    )}
                    onClick={() => selectValue(option.value)}
                  >
                    <Check
                      className={cn(
                        'size-4 shrink-0',
                        active ? 'text-primary opacity-100' : 'opacity-0',
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{option.label}</span>
                      {option.description ? (
                        <span className="block truncate text-xs text-muted-foreground">
                          {option.description}
                        </span>
                      ) : null}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {allowClear && value ? (
            <div className="border-t border-border/70 p-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full justify-start"
                onClick={() => selectValue(null)}
              >
                <X className="size-4" />
                Limpar seleção
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

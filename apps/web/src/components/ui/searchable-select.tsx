import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useFocusScopeBranch } from '@radix-ui/react-focus-scope';
import { Check, ChevronDown, Loader2, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export type SearchableSelectOption = {
  value: string;
  label: string;
  searchText?: string;
  disabled?: boolean;
  meta?: unknown;
};

export type SearchableSelectLoadResult = {
  options: SearchableSelectOption[];
  hasMore?: boolean;
};

type SearchableSelectProps = {
  id?: string;
  name?: string;
  value: string | null;
  selectedOption?: SearchableSelectOption | null;
  onChange: (value: string | null, option: SearchableSelectOption | null) => void;
  options?: SearchableSelectOption[];
  loadOptions?: (
    query: string,
  ) => Promise<SearchableSelectLoadResult>;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  loadingMessage?: string;
  moreResultsMessage?: string;
  disabled?: boolean;
  allowClear?: boolean;
  clearAriaLabel?: string;
  invalid?: boolean;
  required?: boolean;
  className?: string;
  triggerClassName?: string;
  renderValue?: (option: SearchableSelectOption) => ReactNode;
  renderOption?: (option: SearchableSelectOption) => ReactNode;
  'aria-label'?: string;
};

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function optionText(option: SearchableSelectOption): string {
  return normalizeSearch(`${option.label} ${option.searchText ?? ''}`);
}

export const SearchableSelect = forwardRef<
  HTMLButtonElement,
  SearchableSelectProps
>(function SearchableSelect(
  {
    id,
    name,
    value,
    selectedOption,
    onChange,
    options = [],
    loadOptions,
    placeholder = 'Selecione...',
    searchPlaceholder = 'Digite para buscar...',
    emptyMessage,
    loadingMessage = 'Buscando...',
    moreResultsMessage,
    disabled = false,
    allowClear = false,
    clearAriaLabel = 'Limpar seleção',
    invalid = false,
    required = false,
    className,
    triggerClassName,
    renderValue,
    renderOption,
    'aria-label': ariaLabel,
  },
  ref,
) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [portalNode, setPortalNode] = useState<HTMLDivElement | null>(null);
  useFocusScopeBranch(portalNode);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const loadRef = useRef(loadOptions);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [asyncOptions, setAsyncOptions] = useState<SearchableSelectOption[]>([]);
  const [asyncHasMore, setAsyncHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [internalSelected, setInternalSelected] =
    useState<SearchableSelectOption | null>(null);
  const [position, setPosition] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    width: number;
    maxHeight: number;
  } | null>(null);

  useImperativeHandle(ref, () => triggerRef.current as HTMLButtonElement, []);
  useEffect(() => {
    loadRef.current = loadOptions;
  }, [loadOptions]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setDebouncedQuery('');
    setHighlightedIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) {
      setDebouncedQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, open]);

  useEffect(() => {
    if (!open || !loadRef.current) return;
    let active = true;
    setLoading(true);
    setLoadError(false);
    void loadRef
      .current(debouncedQuery)
      .then((result) => {
        if (!active) return;
        setAsyncOptions(result.options);
        setAsyncHasMore(Boolean(result.hasMore));
        setHighlightedIndex(0);
      })
      .catch(() => {
        if (!active) return;
        setAsyncOptions([]);
        setAsyncHasMore(false);
        setLoadError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedQuery, open]);

  useEffect(() => {
    if (!open) return;
    const target = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(target);
  }, [open]);

  useEffect(() => {
    if (value === null) {
      setInternalSelected(null);
      return;
    }
    if (internalSelected?.value === value) return;
    const match =
      selectedOption ??
      options.find((option) => option.value === value) ??
      null;
    if (match) setInternalSelected(match);
  }, [value, selectedOption, options, internalSelected]);

  const selected = useMemo(() => {
    if (value === null) return null;
    return (
      selectedOption ??
      options.find((option) => option.value === value) ??
      (internalSelected?.value === value ? internalSelected : null)
    );
  }, [value, selectedOption, options, internalSelected]);

  const optionsList = useMemo(() => {
    if (loadOptions) return asyncOptions;
    const normalized = normalizeSearch(query);
    if (!normalized) return options;
    return options.filter((option) => optionText(option).includes(normalized));
  }, [asyncOptions, loadOptions, options, query]);

  const enabledIndexes = useMemo(
    () =>
      optionsList
        .map((option, index) => ({ option, index }))
        .filter(({ option }) => !option.disabled)
        .map(({ index }) => index),
    [optionsList],
  );

  useEffect(() => {
    if (highlightedIndex >= optionsList.length) {
      setHighlightedIndex(enabledIndexes[0] ?? 0);
    }
  }, [enabledIndexes, highlightedIndex, optionsList.length]);

  const updatePosition = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(rect.width, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 240 && spaceAbove > spaceBelow;
    const available = Math.max(120, openUp ? spaceAbove : spaceBelow);
    setPosition({
      left,
      width,
      maxHeight: Math.min(320, available),
      ...(openUp
        ? { bottom: window.innerHeight - rect.top + 6 }
        : { top: rect.bottom + 6 }),
    });
  };

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    updatePosition();
    const handle = () => updatePosition();
    window.addEventListener('resize', handle);
    window.addEventListener('scroll', handle, true);
    return () => {
      window.removeEventListener('resize', handle);
      window.removeEventListener('scroll', handle, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, optionsList.length, loading, loadError]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (triggerRef.current?.contains(target)) return;
      if (target.closest('[data-searchable-select-portal="true"]')) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    return () =>
      document.removeEventListener('pointerdown', handlePointerDown, true);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const option = document.getElementById(
      `${id ?? 'searchable-select'}-option-${highlightedIndex}`,
    );
    option?.scrollIntoView({ block: 'nearest' });
  }, [highlightedIndex, id, open]);

  function selectOption(option: SearchableSelectOption) {
    if (option.disabled) return;
    setInternalSelected(option);
    onChange(option.value, option);
    setOpen(false);
    window.setTimeout(() => triggerRef.current?.focus(), 0);
  }

  function moveHighlight(direction: 1 | -1) {
    if (enabledIndexes.length === 0) return;
    const currentPosition = enabledIndexes.indexOf(highlightedIndex);
    const nextPosition =
      currentPosition === -1
        ? direction === 1
          ? 0
          : enabledIndexes.length - 1
        : (currentPosition + direction + enabledIndexes.length) %
          enabledIndexes.length;
    setHighlightedIndex(enabledIndexes[nextPosition] ?? enabledIndexes[0] ?? 0);
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopPropagation();
      moveHighlight(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      moveHighlight(-1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      const option = optionsList[highlightedIndex];
      if (option) selectOption(option);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    }
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) setOpen(true);
      else moveHighlight(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  }

  const displayText = selected
    ? renderValue
      ? renderValue(selected)
      : selected.label
    : placeholder;

  return (
    <div className={cn('relative min-w-0', className)}>
      <button
        ref={triggerRef}
        id={id}
        name={name}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-invalid={invalid}
        aria-required={required}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          'flex min-h-10 w-full min-w-0 items-center gap-2 rounded-lg border border-input bg-transparent px-3 py-2 text-left text-sm shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50',
          allowClear && selected ? 'pr-14' : 'pr-8',
          invalid && 'border-destructive ring-destructive/20',
          triggerClassName,
        )}
      >
        <span
          className={cn(
            'min-w-0 flex-1 truncate',
            !selected && 'text-muted-foreground',
          )}
        >
          {displayText}
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      </button>
      {allowClear && selected && !disabled ? (
        <button
          type="button"
          aria-label={clearAriaLabel}
          className="absolute top-1/2 right-8 flex size-6 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setInternalSelected(null);
            onChange(null, null);
            setOpen(false);
          }}
        >
          <X className="size-3.5" />
        </button>
      ) : null}

      {open && position
        ? createPortal(
            <div
              ref={setPortalNode}
              data-searchable-select-portal="true"
              className="pointer-events-auto fixed z-[90] overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl"
              style={{
                left: position.left,
                width: position.width,
                maxHeight: position.maxHeight,
                ...(position.top !== undefined ? { top: position.top } : {}),
                ...(position.bottom !== undefined
                  ? { bottom: position.bottom }
                  : {}),
              }}
              onPointerDown={(event) => event.stopPropagation()}
            >
              <div className="flex items-center gap-2 border-b border-border/70 px-3 py-2">
                <Search className="size-4 shrink-0 text-muted-foreground" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={handleInputKeyDown}
                  placeholder={searchPlaceholder}
                  className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                  role="combobox"
                  aria-label={ariaLabel ? `${ariaLabel} — busca` : 'Busca'}
                  aria-autocomplete="list"
                  aria-expanded="true"
                  aria-controls={`${id ?? 'searchable-select'}-listbox`}
                />
                {loading ? (
                  <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
                ) : null}
              </div>
              <div
                id={`${id ?? 'searchable-select'}-listbox`}
                role="listbox"
                className="max-h-[inherit] overflow-y-auto overscroll-contain p-1"
                style={{ maxHeight: Math.max(80, position.maxHeight - 48) }}
              >
                {loading && optionsList.length === 0 ? (
                  <p className="px-3 py-4 text-sm text-muted-foreground">
                    {loadingMessage}
                  </p>
                ) : loadError ? (
                  <p className="px-3 py-4 text-sm text-destructive">
                    Não foi possível buscar os itens. Tente novamente.
                  </p>
                ) : optionsList.length === 0 ? (
                  <p className="px-3 py-4 text-sm text-muted-foreground">
                    {emptyMessage ??
                      (query
                        ? `Nenhum item encontrado para "${query}".`
                        : 'Nenhum item encontrado.')}
                  </p>
                ) : (
                  optionsList.map((option, index) => {
                    const selectedItem = option.value === value;
                    const highlighted = index === highlightedIndex;
                    return (
                      <button
                        key={option.value}
                        id={`${id ?? 'searchable-select'}-option-${index}`}
                        type="button"
                        role="option"
                        aria-selected={selectedItem}
                        disabled={option.disabled}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => selectOption(option)}
                        onMouseEnter={() => setHighlightedIndex(index)}
                        className={cn(
                          'flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-2 text-left text-sm outline-none transition-colors',
                          highlighted && 'bg-muted',
                          selectedItem && 'bg-primary/10',
                          option.disabled && 'cursor-not-allowed opacity-50',
                        )}
                      >
                        <span className="min-w-0 flex-1">
                          {renderOption ? renderOption(option) : option.label}
                        </span>
                        {selectedItem ? (
                          <Check className="size-4 shrink-0 text-primary" />
                        ) : null}
                      </button>
                    );
                  })
                )}
              </div>
              {asyncHasMore ? (
                <p className="border-t border-border/70 px-3 py-2 text-[11px] text-muted-foreground">
                  {moreResultsMessage ??
                    `Mostrando os ${optionsList.length} primeiros resultados — digite para refinar.`}
                </p>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
});

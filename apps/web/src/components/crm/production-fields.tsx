import { useEffect, useRef, useState, type ReactNode } from 'react';
import type {
  CrmPersonSuggestion,
  CrmProductionFields,
} from '@portalone/shared';
import {
  Building2,
  Check,
  Loader2,
  PenLine,
  Search,
  UserRound,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getErrorMessage, initials } from '@/lib/format';
import { listCrmPeopleSuggestions } from '@/lib/resources';
import { cn } from '@/lib/utils';

export type ProductionPersonKey = 'dj' | 'vj' | 'band';

export const EMPTY_PRODUCTION_FIELDS: CrmProductionFields = {
  video: '',
  pisoLightWay: '',
  pixelLine: '',
  djPersonId: null,
  djName: '',
  djPersonType: null,
  vjPersonId: null,
  vjName: '',
  vjPersonType: null,
  bandPersonId: null,
  bandName: '',
  bandPersonType: null,
};

export function emptyProductionFields(): CrmProductionFields {
  return { ...EMPTY_PRODUCTION_FIELDS };
}

export function productionFieldsFromRecord(
  value: Partial<CrmProductionFields> | null | undefined,
): CrmProductionFields {
  return {
    video: value?.video ?? '',
    pisoLightWay: value?.pisoLightWay ?? '',
    pixelLine: value?.pixelLine ?? '',
    djPersonId: value?.djPersonId ?? null,
    djName: value?.djName ?? '',
    djPersonType: value?.djPersonType ?? null,
    vjPersonId: value?.vjPersonId ?? null,
    vjName: value?.vjName ?? '',
    vjPersonType: value?.vjPersonType ?? null,
    bandPersonId: value?.bandPersonId ?? null,
    bandName: value?.bandName ?? '',
    bandPersonType: value?.bandPersonType ?? null,
  };
}

const PERSON_FIELD_LABELS: Record<ProductionPersonKey, string> = {
  dj: 'DJ',
  vj: 'VJ',
  band: 'Banda',
};

function normalizedForMatch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function highlightMatch(text: string, query: string): ReactNode {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) return text;
  const index = text
    .toLocaleLowerCase('pt-BR')
    .indexOf(trimmedQuery.toLocaleLowerCase('pt-BR'));
  if (index < 0) return text;
  const before = text.slice(0, index);
  const match = text.slice(index, index + trimmedQuery.length);
  const after = text.slice(index + trimmedQuery.length);
  return (
    <>
      {before}
      <mark className="rounded-sm bg-amber-100/90 px-0.5 text-inherit">
        {match}
      </mark>
      {after}
    </>
  );
}

function personTypeBadgeClass(personType: 'PF' | 'PJ' | null): string {
  if (personType === 'PJ') {
    return 'border-violet-200 bg-violet-50 text-violet-800';
  }
  if (personType === 'PF') {
    return 'border-sky-200 bg-sky-50 text-sky-800';
  }
  return 'border-zinc-200 bg-zinc-50 text-zinc-700';
}

export function PersonOrTextPickerModal({
  open,
  title,
  initialValue,
  onOpenChange,
  onSelectPerson,
  onUseFreeText,
  onClear,
}: {
  open: boolean;
  title: string;
  initialValue: {
    personId: string | null;
    name: string;
    personType: 'PF' | 'PJ' | null;
  };
  onOpenChange: (open: boolean) => void;
  onSelectPerson: (person: CrmPersonSuggestion) => void;
  onUseFreeText: (name: string) => void;
  onClear: () => void;
}) {
  const initialName = initialValue.name.trim();
  const hadInitialValue = Boolean(initialValue.personId || initialName);
  const [search, setSearch] = useState(initialName);
  const [suggestions, setSuggestions] = useState<CrmPersonSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const firstFetchRef = useRef(true);
  const trimmedSearch = search.trim();

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const delay = firstFetchRef.current ? 0 : 200;
    firstFetchRef.current = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      void listCrmPeopleSuggestions(search)
        .then((items) => {
          if (!active) return;
          setSuggestions(items);
        })
        .catch((caughtError) => {
          if (!active) return;
          setSuggestions([]);
          setError(getErrorMessage(caughtError));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, delay);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, search]);

  function handleUseFreeText() {
    if (!trimmedSearch) return;
    onUseFreeText(trimmedSearch);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onOpenChange(false);
      }}
    >
      <DialogContent
        className="max-w-lg"
        data-person-or-text-picker="true"
        data-person-picker-field={title}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Escolha um cadastro PF/PJ ou digite o nome livremente
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
              ref={inputRef}
              data-person-picker-search="true"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  handleUseFreeText();
                }
              }}
              placeholder="Digite o nome para buscar PF/PJ ou informar manualmente..."
              aria-label="Digite o nome para buscar PF/PJ ou informar manualmente..."
              autoFocus
              className="h-11 bg-white pr-9 pl-9 text-sm"
            />
            {loading ? (
              <Loader2 className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-amber-600" />
            ) : null}
          </div>

          {trimmedSearch ? (
            <button
              type="button"
              data-person-picker-free-text="true"
              onClick={handleUseFreeText}
              className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-xl border border-amber-200/90 bg-amber-50/80 px-3 py-2 text-left text-xs font-semibold text-amber-950 transition-colors hover:border-amber-300 hover:bg-amber-100/70 focus-visible:ring-2 focus-visible:ring-amber-400/50 focus-visible:outline-none"
            >
              <PenLine className="size-3.5 shrink-0 text-amber-700" />
              <span className="min-w-0 break-words">
                Usar "{trimmedSearch}" sem vínculo (texto livre)
              </span>
            </button>
          ) : null}

          <div className="min-w-0 space-y-2">
            <p className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
              Sugestões cadastradas (PF / PJ)
            </p>

            {error ? (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </p>
            ) : suggestions.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-200 bg-[#faf9f6] px-3 py-4 text-center text-xs leading-5 text-zinc-500">
                {loading
                  ? 'Buscando cadastros...'
                  : 'Nenhum cadastro encontrado. Use o texto digitado acima para continuar.'}
              </p>
            ) : (
              <div
                data-person-picker-suggestions="true"
                className="sv-subtle-scroll max-h-64 min-w-0 space-y-1.5 overflow-y-auto overscroll-contain pr-1"
              >
                {suggestions.map((person) => {
                  const secondary =
                    person.secondaryName &&
                    normalizedForMatch(person.secondaryName) !==
                      normalizedForMatch(person.name)
                      ? person.secondaryName
                      : null;
                  return (
                    <button
                      key={person.id}
                      type="button"
                      data-person-picker-suggestion={person.id}
                      data-person-picker-suggestion-name={person.name}
                      data-person-picker-suggestion-type={person.personType}
                      onClick={() => onSelectPerson(person)}
                      className="flex min-h-12 w-full min-w-0 items-center gap-2.5 rounded-xl border border-zinc-200/85 bg-white px-2.5 py-2 text-left transition-colors hover:border-amber-300 hover:bg-amber-50/40 focus-visible:ring-2 focus-visible:ring-amber-400/50 focus-visible:outline-none"
                    >
                      <span
                        className={cn(
                          'flex size-8 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold',
                          person.personType === 'PJ'
                            ? 'border-violet-200 bg-violet-50 text-violet-800'
                            : 'border-sky-200 bg-sky-50 text-sky-800',
                        )}
                      >
                        {initials(person.name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="min-w-0 text-sm font-semibold break-words text-zinc-900">
                            {highlightMatch(person.name, trimmedSearch)}
                          </span>
                          <Badge
                            variant="outline"
                            className={cn(
                              'shrink-0 gap-1 text-[10px]',
                              personTypeBadgeClass(person.personType),
                            )}
                          >
                            {person.personType === 'PJ' ? (
                              <Building2 className="size-2.5" />
                            ) : (
                              <UserRound className="size-2.5" />
                            )}
                            {person.personType}
                          </Badge>
                        </span>
                        {secondary ? (
                          <span className="mt-0.5 block text-[11px] leading-4 break-words text-zinc-500">
                            {secondary}
                          </span>
                        ) : person.documentMasked ? (
                          <span className="mt-0.5 block font-mono text-[10px] leading-4 text-zinc-500">
                            {person.documentMasked}
                          </span>
                        ) : null}
                      </span>
                      <Check className="size-4 shrink-0 text-transparent" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </DialogBody>

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:w-auto">
            {hadInitialValue ? (
              <Button
                type="button"
                variant="outline"
                data-person-picker-clear="true"
                className="min-h-11 w-full text-rose-700 hover:bg-rose-50 hover:text-rose-800 sm:w-auto"
                onClick={() => {
                  onClear();
                }}
              >
                <X className="size-4" />
                Limpar
              </Button>
            ) : null}
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-full sm:w-auto"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            {trimmedSearch ? (
              <Button
                type="button"
                data-person-picker-use-text="true"
                className="min-h-11 w-full sm:w-auto"
                onClick={handleUseFreeText}
              >
                <PenLine className="size-4" />
                Usar texto digitado
              </Button>
            ) : null}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ProductionPersonField({
  field,
  value,
  disabled,
  idPrefix,
  onOpen,
  onClear,
}: {
  field: ProductionPersonKey;
  value: {
    personId: string | null;
    name: string;
    personType: 'PF' | 'PJ' | null;
  };
  disabled: boolean;
  idPrefix: string;
  onOpen: () => void;
  onClear: () => void;
}) {
  const label = PERSON_FIELD_LABELS[field];
  const name = value.name.trim();
  const linked = Boolean(value.personId);
  const hasValue = Boolean(linked || name);
  const placeholder = `Selecionar ou informar ${label}...`;
  const triggerId = `${idPrefix}-${field}-trigger`;

  return (
    <div
      className="min-w-0 space-y-2"
      data-production-field={field}
      data-production-field-filled={hasValue ? 'true' : 'false'}
    >
      <Label htmlFor={triggerId} className="text-xs text-zinc-600">
        {label}
      </Label>
      <div
        data-production-field-control={field}
        className={cn(
          'flex min-h-[44px] w-full min-w-0 items-center justify-between gap-2.5 rounded-xl border bg-white px-3.5 py-2 shadow-2xs transition-colors',
          disabled
            ? 'border-zinc-200/70 bg-zinc-50/70'
            : 'border-zinc-200/90 hover:border-amber-300 focus-within:border-amber-400',
        )}
      >
        <button
          id={triggerId}
          type="button"
          data-production-field-trigger={field}
          disabled={disabled}
          onClick={onOpen}
          aria-label={`${label}${hasValue ? `: ${name}` : `: ${placeholder}`}`}
          className={cn(
            'flex min-h-7 min-w-0 flex-1 items-center gap-2 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-amber-400/50 focus-visible:outline-none disabled:cursor-not-allowed',
            !hasValue && 'justify-between',
          )}
        >
          {hasValue ? (
            <>
              <UserRound
                className="size-3.5 shrink-0 text-zinc-400"
                aria-hidden="true"
              />
              <span
                data-production-field-name={field}
                title={name}
                className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-900"
              >
                {name}
              </span>
            </>
          ) : (
            <>
              <span className="min-w-0 flex-1 truncate text-xs text-zinc-500">
                {placeholder}
              </span>
              <Search
                className="size-3.5 shrink-0 text-zinc-400"
                aria-hidden="true"
              />
            </>
          )}
        </button>
        {hasValue ? (
          <div className="flex shrink-0 items-center gap-2">
            {linked && value.personType ? (
              <Badge
                variant="outline"
                data-production-field-badge={field}
                data-person-type={value.personType}
                className={cn(
                  'shrink-0 gap-1 whitespace-nowrap text-[10px]',
                  personTypeBadgeClass(value.personType),
                )}
              >
                {value.personType}
              </Badge>
            ) : linked ? (
              <Badge
                variant="outline"
                data-production-field-badge={field}
                className="shrink-0 whitespace-nowrap text-[10px]"
              >
                Vinculado
              </Badge>
            ) : (
              <Badge
                variant="outline"
                data-production-field-badge={field}
                data-person-type="FREE_TEXT"
                className="shrink-0 border-amber-200 bg-amber-50 whitespace-nowrap text-[10px] text-amber-900"
              >
                Texto livre
              </Badge>
            )}
            {!disabled ? (
              <button
                type="button"
                data-production-field-clear={field}
                aria-label={`Limpar ${label}`}
                onClick={onClear}
                className="flex h-11 w-8 shrink-0 -my-2 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-rose-50 hover:text-rose-600 focus-visible:ring-2 focus-visible:ring-rose-300 focus-visible:outline-none"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function ProductionFieldsFields({
  value,
  onChange,
  disabled = false,
  idPrefix,
  personLayout = 'stacked',
}: {
  value: CrmProductionFields;
  onChange: (patch: Partial<CrmProductionFields>) => void;
  disabled?: boolean;
  idPrefix: string;
  personLayout?: 'stacked' | 'responsive';
}) {
  const [pickerField, setPickerField] = useState<ProductionPersonKey | null>(
    null,
  );

  function patchPersonLink(
    field: ProductionPersonKey,
    personId: string | null,
    name: string,
    personType: 'PF' | 'PJ' | null,
  ): Partial<CrmProductionFields> {
    if (field === 'dj') {
      return {
        djPersonId: personId,
        djName: name,
        djPersonType: personType,
      };
    }
    if (field === 'vj') {
      return {
        vjPersonId: personId,
        vjName: name,
        vjPersonType: personType,
      };
    }
    return {
      bandPersonId: personId,
      bandName: name,
      bandPersonType: personType,
    };
  }

  function fieldValue(field: ProductionPersonKey) {
    if (field === 'dj') {
      return {
        personId: value.djPersonId,
        name: value.djName,
        personType: value.djPersonType,
      };
    }
    if (field === 'vj') {
      return {
        personId: value.vjPersonId,
        name: value.vjName,
        personType: value.vjPersonType,
      };
    }
    return {
      personId: value.bandPersonId,
      name: value.bandName,
      personType: value.bandPersonType,
    };
  }

  const activeValue = pickerField ? fieldValue(pickerField) : null;

  return (
    <div className="min-w-0 space-y-4" data-production-fields="true">
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-w-0 space-y-2 sm:col-span-2">
          <Label htmlFor={`${idPrefix}-video`} className="text-xs text-zinc-600">
            Vídeo
          </Label>
          <Input
            id={`${idPrefix}-video`}
            data-production-input="video"
            value={value.video}
            onChange={(event) => onChange({ video: event.target.value })}
            placeholder="Ex.: Painel de LED, projeção, telão..."
            maxLength={5000}
            disabled={disabled}
          />
        </div>
        <div className="min-w-0 space-y-2">
          <Label
            htmlFor={`${idPrefix}-piso-light-way`}
            className="text-xs text-zinc-600"
          >
            PISO LIGHT WAY
          </Label>
          <Input
            id={`${idPrefix}-piso-light-way`}
            data-production-input="pisoLightWay"
            value={value.pisoLightWay}
            onChange={(event) => onChange({ pisoLightWay: event.target.value })}
            placeholder="Ex.: Metragem, formato, observação..."
            maxLength={5000}
            disabled={disabled}
          />
        </div>
        <div className="min-w-0 space-y-2">
          <Label
            htmlFor={`${idPrefix}-pixel-line`}
            className="text-xs text-zinc-600"
          >
            PIXEL LINE
          </Label>
          <Input
            id={`${idPrefix}-pixel-line`}
            data-production-input="pixelLine"
            value={value.pixelLine}
            onChange={(event) => onChange({ pixelLine: event.target.value })}
            placeholder="Ex.: Quantidade, posicionamento..."
            maxLength={5000}
            disabled={disabled}
          />
        </div>
      </div>

      <div
        className={cn(
          'grid min-w-0 grid-cols-1 gap-3 border-t border-dashed border-zinc-200/80 pt-4',
          personLayout === 'responsive' && 'lg:grid-cols-3',
        )}
      >
        {(['dj', 'vj', 'band'] as const).map((field) => (
          <ProductionPersonField
            key={field}
            field={field}
            value={fieldValue(field)}
            disabled={disabled}
            idPrefix={idPrefix}
            onOpen={() => {
              if (!disabled) setPickerField(field);
            }}
            onClear={() => {
              onChange(patchPersonLink(field, null, '', null));
            }}
          />
        ))}
      </div>

      {pickerField && activeValue ? (
        <PersonOrTextPickerModal
          open
          title={`Selecionar ${PERSON_FIELD_LABELS[pickerField]}`}
          initialValue={activeValue}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) setPickerField(null);
          }}
          onSelectPerson={(person) => {
            onChange(
              patchPersonLink(
                pickerField,
                person.id,
                person.name,
                person.personType,
              ),
            );
            setPickerField(null);
          }}
          onUseFreeText={(name) => {
            onChange(patchPersonLink(pickerField, null, name, null));
            setPickerField(null);
          }}
          onClear={() => {
            onChange(patchPersonLink(pickerField, null, '', null));
            setPickerField(null);
          }}
        />
      ) : null}
    </div>
  );
}

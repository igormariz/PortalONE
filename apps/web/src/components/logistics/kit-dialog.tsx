import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import type { LogisticsKit } from '@portalone/shared';
import {
  ArrowLeftRight,
  Briefcase,
  Cpu,
  Info,
  Loader2,
  Minus,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useValidationAlert } from '@/components/ui/floating-alert';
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
import {
  SearchableSelect,
  type SearchableSelectOption,
} from '@/components/ui/searchable-select';
import { Textarea } from '@/components/ui/textarea';
import { WarehouseModelImage } from '@/components/warehouse/warehouse-common';
import {
  categoryOption,
  renderCategoryOption,
} from '@/components/warehouse/warehouse-search-options';
import { useFormValidation } from '@/hooks/use-form-validation';
import { collectFormIssues } from '@/lib/form-validation';
import { getErrorMessage } from '@/lib/format';
import {
  createLogisticsKit,
  listWarehouseCaseModels,
  listWarehouseCategories,
  listWarehouseItemModels,
  updateLogisticsKit,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

type KitKind = 'ITEM' | 'CASE';

type KitModelOption = {
  id: string;
  kind: KitKind;
  name: string;
  categoryName: string | null;
  categoryColor: string | null;
  categoryPrefix: string | null;
  brand: string | null;
  modelCode: string | null;
  thumbPath: string | null;
  availableQuantity: number;
};

type KitRow = Omit<KitModelOption, 'availableQuantity'> & {
  modelId: string;
  availableQuantity: number | null;
  quantity: string;
};

type KitPickerState =
  | { mode: 'add' }
  | { mode: 'replace'; rowIndex: number }
  | null;

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function strippedNumericCode(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  return trimmed.replace(/^0+(?=\d)/, '');
}

function optionCode(option: KitModelOption): string | null {
  const code = option.modelCode?.trim() || option.categoryPrefix?.trim();
  return code || null;
}

function optionSearchText(option: KitModelOption): string {
  return normalizeSearchText(
    [
      option.name,
      option.categoryName ?? '',
      option.categoryPrefix ?? '',
      option.brand ?? '',
      option.modelCode ?? '',
      option.kind === 'CASE' ? 'case cases' : 'equipamento equipamentos',
    ].join(' '),
  );
}

function optionMatchesQuery(
  option: KitModelOption,
  rawQuery: string,
  normalizedQuery: string,
): boolean {
  if (!normalizedQuery) return true;
  if (optionSearchText(option).includes(normalizedQuery)) return true;
  const queryDigits = strippedNumericCode(rawQuery);
  if (!queryDigits) return false;
  return [option.modelCode, option.categoryPrefix].some((candidate) => {
    if (!candidate) return false;
    return strippedNumericCode(candidate) === queryDigits;
  });
}

function optionMatchRank(
  option: KitModelOption,
  rawQuery: string,
  normalizedQuery: string,
): number {
  if (!normalizedQuery) return 0;
  const queryDigits = strippedNumericCode(rawQuery);
  if (
    queryDigits &&
    [option.modelCode, option.categoryPrefix].some((candidate) => {
      if (!candidate) return false;
      return strippedNumericCode(candidate) === queryDigits;
    })
  ) {
    return 0;
  }
  const normalizedName = normalizeSearchText(option.name);
  if (normalizedName === normalizedQuery) return 0;
  if (normalizedName.startsWith(normalizedQuery)) return 1;
  return 2;
}

function clampQuantityInput(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed === '') return '1';
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return '1';
  return String(Math.max(1, Math.min(999, Math.trunc(parsed))));
}

function KitTypeBadge({ kind }: { kind: KitKind }) {
  if (kind === 'CASE') {
    return (
      <Badge
        variant="outline"
        className="gap-1 border-amber-300/80 bg-amber-50 px-1.5 py-0 text-[9px] font-bold text-amber-900"
      >
        <Briefcase className="size-2.5" />
        Case
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="gap-1 border-sky-200 bg-sky-50 px-1.5 py-0 text-[9px] font-bold text-sky-800"
    >
      <Cpu className="size-2.5" />
      Equipamento
    </Badge>
  );
}

export function LogisticsKitDialog({
  open,
  onOpenChange,
  kit,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kit: LogisticsKit | null;
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const { showValidationAlert } = useValidationAlert();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [selectedCategoryOption, setSelectedCategoryOption] =
    useState<SearchableSelectOption | null>(null);
  const [description, setDescription] = useState('');
  const [rows, setRows] = useState<KitRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [catalogOptions, setCatalogOptions] = useState<KitModelOption[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [pickerState, setPickerState] = useState<KitPickerState>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const catalogRequestRef = useRef(0);

  useEffect(() => {
    if (!open) return;
    setName(kit?.name ?? '');
    setCode(kit?.code ?? '');
    setCategoryId(kit?.categoryId ?? null);
    setSelectedCategoryOption(
      kit?.categoryId && kit.categoryName
        ? {
            value: kit.categoryId,
            label: kit.categoryName,
          }
        : null,
    );
    setDescription(kit?.description ?? '');
    setRows(
      kit?.items.map((item) => ({
        kind: item.itemModelId ? 'ITEM' : 'CASE',
        id: item.itemModelId ?? item.caseModelId ?? '',
        modelId: item.itemModelId ?? item.caseModelId ?? '',
        name: item.itemModelName ?? item.caseModelName ?? 'Modelo',
        categoryName: item.categoryName ?? null,
        categoryColor: item.categoryColor ?? null,
        categoryPrefix: null,
        brand: null,
        modelCode: null,
        thumbPath: item.thumbPath ?? null,
        availableQuantity: item.operationalStock ?? null,
        quantity: String(item.quantity),
      })) ?? [],
    );
    setError(null);
    setPickerState(null);
    setPickerSearch('');
    setCatalogError(null);
  }, [open, kit]);

  useEffect(() => {
    if (!open) {
      catalogRequestRef.current += 1;
      return;
    }
    void loadCatalogOptions();
  }, [open]);

  async function loadCatalogOptions() {
    const requestId = ++catalogRequestRef.current;
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const [caseModels, itemModels] = await Promise.all([
        listWarehouseCaseModels({ isActive: 'true' }),
        listWarehouseItemModels({
          isActive: 'true',
          itemKind: 'EQUIPAMENTO',
          equipmentMode: 'INDIVIDUAL',
        }),
      ]);
      if (requestId !== catalogRequestRef.current) return;
      const caseOptions: KitModelOption[] = caseModels
        .filter((model) => model.isActive)
        .map((model) => ({
          id: model.id,
          kind: 'CASE',
          name: model.name,
          categoryName: model.categoryName,
          categoryColor: model.categoryColor,
          categoryPrefix: model.categoryPrefix,
          brand: null,
          modelCode: null,
          thumbPath: model.thumbPath,
          availableQuantity: model.caseCounts.available,
        }));
      const itemOptions: KitModelOption[] = itemModels
        .filter(
          (model) =>
            model.isActive &&
            model.itemKind === 'EQUIPAMENTO' &&
            model.equipmentMode === 'INDIVIDUAL',
        )
        .map((model) => ({
          id: model.id,
          kind: 'ITEM',
          name: model.name,
          categoryName: model.categoryName,
          categoryColor: model.categoryColor,
          categoryPrefix: model.categoryPrefix,
          brand: model.brand,
          modelCode: model.modelCode,
          thumbPath: model.thumbPath,
          availableQuantity: model.trackByAsset
            ? model.assetCounts.available
            : model.bulkStockQuantity,
        }));
      setCatalogOptions([...caseOptions, ...itemOptions]);
    } catch (caught) {
      if (requestId !== catalogRequestRef.current) return;
      setCatalogOptions([]);
      setCatalogError(getErrorMessage(caught));
    } finally {
      if (requestId === catalogRequestRef.current) {
        setCatalogLoading(false);
      }
    }
  }

  function openAddPicker() {
    if (pickerState?.mode === 'add') {
      setPickerState(null);
      return;
    }
    setPickerState({ mode: 'add' });
    setPickerSearch('');
  }

  function openReplacePicker(rowIndex: number) {
    if (
      pickerState?.mode === 'replace' &&
      pickerState.rowIndex === rowIndex
    ) {
      setPickerState(null);
      setPickerSearch('');
      return;
    }
    setPickerState({ mode: 'replace', rowIndex });
    setPickerSearch('');
  }

  function closePicker() {
    setPickerState(null);
    setPickerSearch('');
  }

  function handleOptionSelect(option: KitModelOption) {
    if (pickerState?.mode === 'replace') {
      const targetIndex = pickerState.rowIndex;
      const targetRow = rows[targetIndex];
      if (!targetRow) {
        closePicker();
        return;
      }
      const duplicate = rows.some(
        (row, index) =>
          index !== targetIndex &&
          row.kind === option.kind &&
          row.modelId === option.id,
      );
      if (duplicate) return;
      setRows((current) =>
        current.map((row, index) =>
          index === targetIndex
            ? {
                ...option,
                modelId: option.id,
                quantity: row.quantity || '1',
              }
            : row,
        ),
      );
      closePicker();
      return;
    }
    const key = `${option.kind}:${option.id}`;
    if (rows.some((row) => `${row.kind}:${row.modelId}` === key)) return;
    setRows((current) => [
      ...current,
      { ...option, modelId: option.id, quantity: '1' },
    ]);
  }

  function updateRow(index: number, patch: Partial<KitRow>) {
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...patch } : row,
      ),
    );
  }

  function removeRow(index: number) {
    setRows((current) => current.filter((_, rowIndex) => rowIndex !== index));
    setPickerState((current) => {
      if (!current || current.mode === 'add') return current;
      if (current.rowIndex === index) return null;
      if (current.rowIndex > index) {
        return { ...current, rowIndex: current.rowIndex - 1 };
      }
      return current;
    });
  }

  function stepRowQuantity(index: number, delta: number) {
    setRows((current) =>
      current.map((row, rowIndex) => {
        if (rowIndex !== index) return row;
        const parsed = Number(row.quantity);
        const base = Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;
        return {
          ...row,
          quantity: String(Math.max(1, Math.min(999, base + delta))),
        };
      }),
    );
  }

  function changeRowQuantity(index: number, raw: string) {
    updateRow(index, { quantity: clampQuantityInput(raw) });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'logistics-kit-name': 'Nome do kit de equipamentos',
        'logistics-kit-code': 'Código',
      },
    });

    const trimmedCode = code.trim();
    if (trimmedCode && !/^\d+$/.test(trimmedCode)) {
      issues.push({
        fieldId: 'logistics-kit-code',
        message: 'O código deve conter apenas números (ex.: 00001).',
      });
    }
    if (rows.length === 0) {
      issues.push({
        message:
          'Adicione ao menos um modelo de case ou equipamento ao kit de equipamentos.',
      });
    }

    const emptyRowIndex = rows.findIndex((row) => !row.modelId);
    if (emptyRowIndex >= 0) {
      issues.push({
        fieldId: `logistics-kit-model-${emptyRowIndex}`,
        message: 'Selecione o modelo em todas as linhas do kit de equipamentos.',
      });
    }
    if (
      rows.some(
        (row) =>
          !Number.isInteger(Number(row.quantity)) || Number(row.quantity) < 1,
      )
    ) {
      issues.push({
        message:
          'As quantidades do kit de equipamentos devem ser inteiras e maiores que zero.',
      });
    }
    const keys = rows
      .filter((row) => row.modelId)
      .map((row) => `${row.kind}:${row.modelId}`);
    if (new Set(keys).size !== keys.length) {
      issues.push({
        message: 'Não repita o mesmo modelo no kit de equipamentos.',
      });
    }

    if (
      validation.showIssues(issues, {
        form,
        title: 'Revise o kit de equipamentos',
      })
    ) {
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        ...(trimmedCode ? { code: trimmedCode } : {}),
        categoryId: categoryId || null,
        name: name.trim(),
        description: description.trim() || null,
        items: rows.map((row) => ({
          itemModelId: row.kind === 'ITEM' ? row.modelId : null,
          caseModelId: row.kind === 'CASE' ? row.modelId : null,
          quantity: Number(row.quantity),
        })),
      };

      if (kit) {
        await updateLogisticsKit(kit.id, payload);
        onSaved('Kit de equipamentos atualizado.');
      } else {
        await createLogisticsKit(payload);
        onSaved('Kit de equipamentos criado.');
      }
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível salvar o kit de equipamentos',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Não foi possível salvar o kit de equipamentos',
          messages: [message],
          tone: 'error',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  const rawSearch = pickerSearch.trim();
  const normalizedSearch = normalizeSearchText(rawSearch);
  const filteredOptions = catalogOptions
    .filter((option) =>
      optionMatchesQuery(option, rawSearch, normalizedSearch),
    )
    .sort((left, right) => {
      const rankDifference =
        optionMatchRank(left, rawSearch, normalizedSearch) -
        optionMatchRank(right, rawSearch, normalizedSearch);
      if (rankDifference !== 0) return rankDifference;
      return (
        left.name.localeCompare(right.name, 'pt-BR', { sensitivity: 'base' }) ||
        left.kind.localeCompare(right.kind) ||
        left.id.localeCompare(right.id)
      );
    });
  const pickerOpen = pickerState !== null;
  const pickerTitle =
    pickerState?.mode === 'replace'
      ? `Trocar modelo da linha ${pickerState.rowIndex + 1}`
      : 'Adicionar Case ou Equipamento Individual';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <DialogHeader>
            <DialogTitle>
              {kit ? 'Editar Kit de equipamentos' : 'Novo Kit de equipamentos'}
            </DialogTitle>
            <DialogDescription>
              Monte uma receita reutilizável de Cases e Equipamentos. Ao aplicar o
              Kit de equipamentos em um evento, os itens são explodidos em demandas
              independentes.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                {error}
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="logistics-kit-name">
                  Nome do kit de equipamentos *
                </Label>
                <Input
                  id="logistics-kit-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Ex.: Kit de equipamentos P.A. Line Array Médio"
                  required
                  minLength={2}
                  maxLength={160}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="logistics-kit-code">Código (opcional)</Label>
                <Input
                  id="logistics-kit-code"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="Ex.: 00001 ou 1"
                  maxLength={20}
                />
                <p className="text-[11px] text-muted-foreground">
                  Somente números, único entre Cases, Equipamentos e Kits. Em
                  branco, gera automaticamente pela sequência única.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="logistics-kit-category">Categoria (opcional)</Label>
                <SearchableSelect
                  id="logistics-kit-category"
                  value={categoryId}
                  selectedOption={selectedCategoryOption}
                  onChange={(value, option) => {
                    setCategoryId(value);
                    setSelectedCategoryOption(option ?? null);
                  }}
                  placeholder="Selecionar categoria..."
                  searchPlaceholder="Buscar categoria por nome ou prefixo..."
                  allowClear
                  loadOptions={async (query) => {
                    const categories = await listWarehouseCategories();
                    const normalized = query.trim().toLowerCase();
                    const filtered = categories.filter(
                      (item) =>
                        (item.isActive || item.id === categoryId) &&
                        (!normalized ||
                          `${item.name} ${item.prefix}`
                            .toLowerCase()
                            .includes(normalized)),
                    );
                    return {
                      options: filtered.map(categoryOption),
                      hasMore: false,
                    };
                  }}
                  renderOption={renderCategoryOption}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="logistics-kit-description">Descrição técnica</Label>
              <Textarea
                id="logistics-kit-description"
                rows={2}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Aplicação recomendada, capacidade de público ou observações de montagem..."
                maxLength={3000}
              />
            </div>

            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3 text-xs text-amber-950">
              <Info className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <p className="leading-5">
                <strong>Regra de Composição:</strong> Modelos classificados como{' '}
                <em>Equipamento em Case</em> são vinculados exclusivamente dentro
                de Cases e não entram avulsos em Kits de equipamentos. Utilize{' '}
                <strong>Cases</strong> e <strong>Equipamentos Individuais</strong>.
              </p>
            </div>

            <div className="space-y-3 rounded-2xl border border-zinc-200/90 bg-[#faf9f6] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-zinc-900">
                    Composição do Kit de equipamentos ({rows.length})
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Combine Modelos de Case e Equipamentos Individuais sem repetir o
                    mesmo modelo.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={openAddPicker}
                  aria-expanded={pickerState?.mode === 'add'}
                  data-kit-add-item="true"
                  className={cn(
                    'rounded-xl bg-white',
                    pickerState?.mode === 'add' &&
                      'border-amber-300 bg-amber-50/70 text-amber-950 hover:bg-amber-50',
                  )}
                >
                  <Plus className="size-4" />
                  Adicionar item
                </Button>
              </div>

              {pickerOpen ? (
                <div
                  data-kit-model-picker="true"
                  className="min-w-0 space-y-2.5 rounded-2xl border border-amber-200/80 bg-white p-2.5 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 text-[11px] font-bold text-zinc-800">
                      {pickerTitle}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={closePicker}
                      aria-label="Fechar seletor de modelos"
                      className="rounded-lg text-zinc-500"
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>
                  <div className="relative min-w-0">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
                    <Input
                      id="logistics-kit-model-search"
                      value={pickerSearch}
                      onChange={(event) => setPickerSearch(event.target.value)}
                      placeholder="Buscar por nome, categoria ou código (ex.: 1 ou 00001)..."
                      className="h-11 rounded-xl bg-white pr-10 pl-9 text-sm md:h-9"
                      aria-label="Buscar modelos para o Kit de equipamentos"
                      autoComplete="off"
                    />
                    {pickerSearch ? (
                      <button
                        type="button"
                        onClick={() => setPickerSearch('')}
                        aria-label="Limpar busca de modelos"
                        className="absolute top-1/2 right-2.5 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
                      >
                        <X className="size-3.5" />
                      </button>
                    ) : null}
                  </div>

                  <div className="sv-subtle-scroll max-h-60 min-w-0 space-y-1 overflow-y-auto overscroll-contain pr-1">
                    {catalogLoading ? (
                      <div className="flex items-center justify-center gap-2 py-6 text-xs text-zinc-500">
                        <Loader2 className="size-4 animate-spin text-amber-600" />
                        Carregando modelos elegíveis...
                      </div>
                    ) : catalogError ? (
                      <div className="flex flex-col items-center gap-2 py-5 text-center text-xs text-rose-700">
                        <span className="break-words">{catalogError}</span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void loadCatalogOptions()}
                        >
                          Tentar novamente
                        </Button>
                      </div>
                    ) : filteredOptions.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-zinc-200 px-3 py-5 text-center text-xs text-zinc-500">
                        {catalogOptions.length === 0
                          ? 'Nenhum Case ou Equipamento Individual ativo encontrado.'
                          : 'Nenhum modelo encontrado para a busca informada.'}
                      </p>
                    ) : (
                      <div
                        role="listbox"
                        aria-label="Modelos elegíveis para o Kit de equipamentos"
                        className="space-y-1"
                        data-kit-model-list="true"
                      >
                        {filteredOptions.map((option) => {
                          const optionKey = `${option.kind}:${option.id}`;
                          const currentRow =
                            pickerState?.mode === 'replace'
                              ? rows[pickerState.rowIndex]
                              : undefined;
                          const isCurrent =
                            Boolean(currentRow) &&
                            currentRow?.kind === option.kind &&
                            currentRow?.modelId === option.id;
                          const isAdded = rows.some(
                            (row) =>
                              row.kind === option.kind &&
                              row.modelId === option.id,
                          );
                          const disabled =
                            pickerState?.mode === 'replace' && isCurrent
                              ? true
                              : isAdded;
                          const stateLabel =
                            pickerState?.mode === 'replace' && isCurrent
                              ? 'Atual'
                              : isAdded
                                ? 'Adicionado'
                                : null;
                          const code = optionCode(option);
                          return (
                            <button
                              key={optionKey}
                              type="button"
                              role="option"
                              aria-selected={false}
                              disabled={disabled}
                              data-kit-model-option={optionKey}
                              data-kit-option-kind={option.kind}
                              data-kit-option-name={option.name}
                              data-kit-option-code={option.modelCode ?? ''}
                              data-kit-option-state={
                                pickerState?.mode === 'replace' && isCurrent
                                  ? 'current'
                                  : isAdded
                                    ? 'added'
                                    : 'available'
                              }
                              onClick={() => handleOptionSelect(option)}
                              className={cn(
                                'flex w-full min-w-0 items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors',
                                'focus-visible:border-amber-400 focus-visible:ring-2 focus-visible:ring-amber-400/30 focus-visible:outline-none',
                                disabled
                                  ? 'cursor-not-allowed border-zinc-200/80 bg-zinc-50/70 opacity-70'
                                  : 'border-transparent hover:border-amber-200 hover:bg-amber-50/50',
                                isCurrent &&
                                  'border-amber-300 bg-amber-50/70 opacity-90',
                              )}
                            >
                              <WarehouseModelImage
                                path={option.thumbPath}
                                alt={option.name}
                                className="size-9 rounded-lg"
                                icon={option.kind === 'CASE' ? 'case' : 'item'}
                              />
                              <span className="min-w-0 flex-1 space-y-0.5">
                                <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                                  <span className="min-w-0 text-xs leading-4 font-semibold break-words text-zinc-900">
                                    {option.name}
                                  </span>
                                  <KitTypeBadge kind={option.kind} />
                                  {stateLabel ? (
                                    <Badge
                                      variant={
                                        stateLabel === 'Atual'
                                          ? 'secondary'
                                          : 'muted'
                                      }
                                      className="px-1.5 py-0 text-[9px]"
                                    >
                                      {stateLabel}
                                    </Badge>
                                  ) : null}
                                </span>
                                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] leading-3 text-zinc-500">
                                  {option.categoryName ? (
                                    <span className="inline-flex min-w-0 items-center gap-1">
                                      <span
                                        className="size-1.5 shrink-0 rounded-full"
                                        style={{
                                          backgroundColor:
                                            option.categoryColor ?? '#f59e0b',
                                        }}
                                      />
                                      <span className="truncate">
                                        {option.categoryName}
                                      </span>
                                    </span>
                                  ) : null}
                                  {code ? (
                                    <span className="sv-stencil shrink-0 rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[9px] font-semibold text-zinc-600">
                                      Código {code}
                                    </span>
                                  ) : null}
                                  <span className="sv-stencil shrink-0 text-[10px] font-semibold text-zinc-600">
                                    {option.availableQuantity} disp.
                                  </span>
                                </span>
                              </span>
                              {disabled ? null : (
                                <Plus className="size-3.5 shrink-0 text-amber-600" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <p className="text-[10px] leading-3 text-zinc-500">
                    Lista unificada de Cases e Equipamentos Individuais ativos.
                    Equipamentos Em Case não aparecem.
                  </p>
                </div>
              ) : null}

              {rows.length === 0 ? (
                <div
                  data-kit-empty-state="true"
                  className="rounded-xl border border-dashed border-zinc-300 bg-white p-6 text-center text-xs text-zinc-500"
                >
                  Nenhum componente adicionado. Use o botão acima ou a lista para
                  incluir Cases e Equipamentos no Kit de equipamentos.
                </div>
              ) : (
                <div
                  className="space-y-2.5"
                  data-kit-composition-list="true"
                >
                  {rows.map((row, index) => {
                    const rowCode =
                      row.modelCode?.trim() || row.categoryPrefix?.trim() || null;
                    const isReplaceTarget =
                      pickerState?.mode === 'replace' &&
                      pickerState.rowIndex === index;
                    const quantity = Number(row.quantity) || 1;
                    return (
                      <div
                        key={`${row.kind}:${row.modelId}:${index}`}
                        data-kit-composition-row={row.kind}
                        data-kit-composition-model={row.modelId}
                        className={cn(
                          'min-w-0 space-y-2 rounded-2xl border border-zinc-200/90 bg-white p-3 shadow-2xs',
                          isReplaceTarget &&
                            'border-amber-300 ring-2 ring-amber-400/20',
                        )}
                      >
                        <div className="flex min-w-0 flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 w-full flex-1 items-start gap-2">
                            <WarehouseModelImage
                              path={row.thumbPath}
                              alt={row.name}
                              className="size-8 shrink-0 rounded-lg"
                              icon={row.kind === 'CASE' ? 'case' : 'item'}
                            />
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                <p className="min-w-0 text-xs leading-4 font-semibold break-words text-zinc-900">
                                  {row.name}
                                </p>
                                <KitTypeBadge kind={row.kind} />
                              </div>
                              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] leading-3 text-zinc-500">
                                {row.categoryName ? (
                                  <span className="truncate">
                                    {row.categoryName}
                                  </span>
                                ) : null}
                                {rowCode ? (
                                  <span className="sv-stencil">
                                    Código {rowCode}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center justify-end gap-1 self-end sm:self-auto">
                            <div className="inline-flex items-center rounded-xl border border-zinc-200 bg-[#faf9f6] p-0.5">
                              <button
                                type="button"
                                disabled={
                                  !Number.isFinite(Number(row.quantity)) ||
                                  quantity <= 1
                                }
                                onClick={() => stepRowQuantity(index, -1)}
                                className="flex size-11 items-center justify-center rounded-lg text-zinc-600 hover:bg-white hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40 md:size-9"
                                aria-label={`Diminuir quantidade da linha ${index + 1}`}
                              >
                                <Minus className="size-3.5" />
                              </button>
                              <Input
                                type="number"
                                min="1"
                                max="999"
                                step="1"
                                inputMode="numeric"
                                value={row.quantity}
                                onChange={(event) =>
                                  changeRowQuantity(index, event.target.value)
                                }
                                onBlur={(event) =>
                                  updateRow(index, {
                                    quantity: clampQuantityInput(event.target.value),
                                  })
                                }
                                className="sv-stencil h-11 w-14 border-0 bg-transparent px-1 text-center text-sm font-bold shadow-none focus-visible:ring-0 md:h-9 md:w-16"
                                aria-label={`Quantidade ${index + 1}`}
                                required
                              />
                              <button
                                type="button"
                                disabled={quantity >= 999}
                                onClick={() => stepRowQuantity(index, 1)}
                                className="flex size-11 items-center justify-center rounded-lg text-zinc-600 hover:bg-white hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40 md:size-9"
                                aria-label={`Aumentar quantidade da linha ${index + 1}`}
                              >
                                <Plus className="size-3.5" />
                              </button>
                            </div>

                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              className={cn(
                                'rounded-lg text-zinc-500 hover:bg-amber-50 hover:text-amber-900 md:size-9',
                                isReplaceTarget &&
                                  'bg-amber-50 text-amber-900',
                              )}
                              onClick={() => openReplacePicker(index)}
                              aria-label={`Trocar modelo da linha ${index + 1}`}
                              title="Trocar modelo"
                            >
                              <ArrowLeftRight className="size-3.5" />
                            </Button>

                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              className="rounded-lg text-zinc-500 hover:bg-rose-50 hover:text-rose-700 md:size-9"
                              onClick={() => removeRow(index)}
                              aria-label={`Remover linha ${index + 1}`}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {submitting ? 'Salvando...' : 'Salvar Kit de equipamentos'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

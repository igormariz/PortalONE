import { useEffect, useState, type FormEvent } from 'react';
import {
  warehouseEquipmentModelsBulkConversionPreviewSchema,
  type WarehouseCategory,
  type WarehouseEquipmentModelsBulkConversionPreview,
  type WarehouseEquipmentModelsBulkUpdateRequest,
  type WarehouseEquipmentModelsBulkUpdateResponse,
  type WarehouseEquipmentMode,
  type WarehouseItemModel,
} from '@portalone/shared';
import {
  AlertTriangle,
  Briefcase,
  Cpu,
  Layers,
  Loader2,
  Save,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { ApiError } from '@/lib/api';
import { getErrorMessage } from '@/lib/format';
import {
  bulkUpdateWarehouseItemModels,
} from '@/lib/resources';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

type FieldKey =
  | 'equipmentMode'
  | 'categoryId'
  | 'brand'
  | 'modelCode'
  | 'description'
  | 'weightKg'
  | 'powerWatts'
  | 'heightCm'
  | 'lengthCm'
  | 'widthCm'
  | 'trackByAsset';

type StockQuantityMode = 'KEEP_REGISTERED_COUNT' | 'SET_FIXED';

const EMPTY_FIELDS: Record<FieldKey, boolean> = {
  equipmentMode: false,
  categoryId: false,
  brand: false,
  modelCode: false,
  description: false,
  weightKg: false,
  powerWatts: false,
  heightCm: false,
  lengthCm: false,
  widthCm: false,
  trackByAsset: false,
};

type ConversionPromptState = {
  preview: WarehouseEquipmentModelsBulkConversionPreview;
  baseRequest: WarehouseEquipmentModelsBulkUpdateRequest;
  error: string | null;
  submitting: boolean;
};

function parseDecimalInput(value: string): {
  value: number | null;
  invalid: boolean;
} {
  const normalized = value.trim().replace(',', '.');
  if (!normalized) return { value: null, invalid: false };
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return { value: null, invalid: true };
  return { value: parsed, invalid: false };
}

function readConversionPreview(
  error: ApiError,
): WarehouseEquipmentModelsBulkConversionPreview | null {
  if (!error.payload || typeof error.payload !== 'object') return null;
  const root = error.payload as { error?: unknown };
  if (!root.error || typeof root.error !== 'object') return null;
  const parsed = warehouseEquipmentModelsBulkConversionPreviewSchema.safeParse(
    root.error,
  );
  return parsed.success ? parsed.data : null;
}

function ModeToggleHeader({
  title,
  description,
  htmlFor,
  field,
  enabled,
  onToggle,
  disabled,
}: {
  title: string;
  description?: string;
  htmlFor: string;
  field: FieldKey;
  enabled: boolean;
  onToggle: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-zinc-900">{title}</p>
        {description ? (
          <p className="mt-0.5 text-[11px] leading-4 text-zinc-500">
            {description}
          </p>
        ) : null}
      </div>
      <label
        htmlFor={htmlFor}
        className={cn(
          'inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full px-1 text-xs font-semibold text-amber-900',
          disabled && 'cursor-not-allowed opacity-60',
        )}
      >
        Alterar
        <Checkbox
          id={htmlFor}
          checked={enabled}
          disabled={disabled}
          onCheckedChange={(checked) => onToggle(checked === true)}
          data-bulk-field-toggle={field}
          className="size-5 rounded-md border-amber-300/80 data-[state=checked]:border-amber-500 data-[state=checked]:bg-amber-500 data-[state=checked]:text-white"
        />
      </label>
    </div>
  );
}

export function BulkEditEquipmentModelsDialog({
  open,
  onOpenChange,
  selectedModels,
  categories,
  onCompleted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedModels: WarehouseItemModel[];
  categories: WarehouseCategory[];
  onCompleted: (result: WarehouseEquipmentModelsBulkUpdateResponse) => void;
}) {
  const [enabled, setEnabled] = useState<Record<FieldKey, boolean>>(EMPTY_FIELDS);
  const [equipmentMode, setEquipmentMode] =
    useState<WarehouseEquipmentMode>('INDIVIDUAL');
  const [categoryId, setCategoryId] = useState('');
  const [brand, setBrand] = useState('');
  const [modelCode, setModelCode] = useState('');
  const [description, setDescription] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [powerWatts, setPowerWatts] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [lengthCm, setLengthCm] = useState('');
  const [widthCm, setWidthCm] = useState('');
  const [trackByAssetChoice, setTrackByAssetChoice] = useState(true);
  const [stockQuantityMode, setStockQuantityMode] =
    useState<StockQuantityMode>('KEEP_REGISTERED_COUNT');
  const [fixedStockQuantity, setFixedStockQuantity] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conversionPrompt, setConversionPrompt] =
    useState<ConversionPromptState | null>(null);

  useEffect(() => {
    if (!open) {
      setConversionPrompt(null);
      setSubmitting(false);
      setError(null);
      return;
    }
    setEnabled(EMPTY_FIELDS);
    setEquipmentMode('INDIVIDUAL');
    setCategoryId('');
    setBrand('');
    setModelCode('');
    setDescription('');
    setWeightKg('');
    setPowerWatts('');
    setHeightCm('');
    setLengthCm('');
    setWidthCm('');
    setTrackByAssetChoice(true);
    setStockQuantityMode('KEEP_REGISTERED_COUNT');
    setFixedStockQuantity('');
    setSubmitting(false);
    setError(null);
    setConversionPrompt(null);
  }, [open]);

  const activeCategories = categories.filter((category) => category.isActive);
  const hasAnyChange = Object.values(enabled).some(Boolean);
  const selectedCount = selectedModels.length;
  const isBusy = submitting || Boolean(conversionPrompt?.submitting);
  const visibleSelectedModels = selectedModels.slice(0, 50);

  function setFieldEnabled(field: FieldKey, checked: boolean) {
    setEnabled((current) => ({ ...current, [field]: checked }));
    setError(null);
  }

  function buildChanges(
    trimmedValues: {
      brand: string;
      modelCode: string;
      description: string;
    },
  ): WarehouseEquipmentModelsBulkUpdateRequest['changes'] | string {
    const changes: WarehouseEquipmentModelsBulkUpdateRequest['changes'] = {};

    if (enabled.equipmentMode) {
      changes.equipmentMode = equipmentMode;
    }
    if (enabled.categoryId) {
      if (!categoryId) {
        return 'Selecione a categoria que será aplicada aos modelos selecionados.';
      }
      changes.categoryId = categoryId;
    }
    if (enabled.brand) {
      changes.brand = trimmedValues.brand || null;
    }
    if (enabled.modelCode) {
      changes.modelCode = trimmedValues.modelCode || null;
    }
    if (enabled.description) {
      changes.description = trimmedValues.description || null;
    }
    if (enabled.weightKg) {
      const parsed = parseDecimalInput(weightKg);
      if (
        parsed.invalid ||
        (parsed.value !== null &&
          (parsed.value < 0 || parsed.value > 999_999))
      ) {
        return 'Informe um peso válido em kg (maior ou igual a zero) ou deixe em branco para limpar.';
      }
      changes.weightKg =
        parsed.value === null ? null : Math.round(parsed.value * 1000) / 1000;
    }
    if (enabled.powerWatts) {
      const raw = powerWatts.trim();
      if (!raw) {
        changes.powerWatts = null;
      } else {
        const parsed = Number(raw);
        if (
          !/^\d+$/.test(raw) ||
          !Number.isInteger(parsed) ||
          parsed < 0 ||
          parsed > 10_000_000
        ) {
          return 'Informe uma potência válida em watts (número inteiro maior ou igual a zero) ou deixe em branco para limpar.';
        }
        changes.powerWatts = parsed;
      }
    }
    const dimensions: Array<{
      key: 'heightCm' | 'lengthCm' | 'widthCm';
      label: string;
      raw: string;
    }> = [
      { key: 'heightCm', label: 'Altura', raw: heightCm },
      { key: 'lengthCm', label: 'Comprimento', raw: lengthCm },
      { key: 'widthCm', label: 'Largura', raw: widthCm },
    ];
    for (const dimension of dimensions) {
      if (!enabled[dimension.key]) continue;
      const parsed = parseDecimalInput(dimension.raw);
      if (
        parsed.invalid ||
        (parsed.value !== null &&
          (parsed.value <= 0 || parsed.value > 999_999.99))
      ) {
        return `${dimension.label} deve ser um valor positivo em centímetros (até 999999,99) ou ficar em branco para limpar.`;
      }
      changes[dimension.key] =
        parsed.value === null
          ? null
          : Math.round(parsed.value * 100) / 100;
    }
    if (enabled.trackByAsset) {
      changes.trackByAsset = trackByAssetChoice;
      if (!trackByAssetChoice) {
        changes.stockQuantityMode = stockQuantityMode;
        if (stockQuantityMode === 'SET_FIXED') {
          const raw = fixedStockQuantity.trim();
          const parsed = Number(raw);
          if (
            !/^\d+$/.test(raw) ||
            !Number.isInteger(parsed) ||
            parsed < 0 ||
            parsed > 1_000_000
          ) {
            return 'Informe a quantidade fixa em estoque como número inteiro maior ou igual a zero.';
          }
          changes.fixedStockQuantity = parsed;
        }
      }
    }
    return changes;
  }

  async function sendBulkRequest(
    request: WarehouseEquipmentModelsBulkUpdateRequest,
  ) {
    return bulkUpdateWarehouseItemModels(request);
  }

  function finishWithSuccess(result: WarehouseEquipmentModelsBulkUpdateResponse) {
    setConversionPrompt(null);
    setSubmitting(false);
    setError(null);
    onOpenChange(false);
    onCompleted(result);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy) return;
    if (!hasAnyChange) {
      setError('Marque ao menos um campo para alterar.');
      return;
    }
    const changesOrError = buildChanges({
      brand: brand.trim(),
      modelCode: modelCode.trim(),
      description: description.trim(),
    });
    if (typeof changesOrError === 'string') {
      setError(changesOrError);
      return;
    }

    const baseRequest: WarehouseEquipmentModelsBulkUpdateRequest = {
      modelIds: selectedModels.map((model) => model.id),
      changes: changesOrError,
      confirmConvertToQuantity: false,
      skipBlockedModels: false,
    };

    setSubmitting(true);
    setError(null);
    try {
      const result = await sendBulkRequest(baseRequest);
      finishWithSuccess(result);
    } catch (caught) {
      if (
        caught instanceof ApiError &&
        (caught.code === 'BULK_MODEL_CONVERSION_CONFIRMATION_REQUIRED' ||
          caught.code === 'BULK_MODEL_CONVERSION_BLOCKED')
      ) {
        const preview = readConversionPreview(caught);
        if (preview) {
          setConversionPrompt({
            preview,
            baseRequest,
            error: null,
            submitting: false,
          });
          return;
        }
      }
      setError(getErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmConversion() {
    const prompt = conversionPrompt;
    if (!prompt || prompt.submitting) return;
    const skipBlockedModels = prompt.preview.blockedModels.length > 0;
    const confirmRequest: WarehouseEquipmentModelsBulkUpdateRequest = {
      ...prompt.baseRequest,
      confirmConvertToQuantity: true,
      skipBlockedModels,
    };

    setConversionPrompt((current) =>
      current ? { ...current, submitting: true, error: null } : current,
    );
    try {
      const result = await sendBulkRequest(confirmRequest);
      finishWithSuccess(result);
    } catch (caught) {
      if (caught instanceof ApiError) {
        const preview = readConversionPreview(caught);
        if (
          preview &&
          (caught.code === 'BULK_MODEL_CONVERSION_CONFIRMATION_REQUIRED' ||
            caught.code === 'BULK_MODEL_CONVERSION_BLOCKED')
        ) {
          setConversionPrompt((current) =>
            current
              ? {
                  ...current,
                  preview,
                  submitting: false,
                  error:
                    preview.blockedModels.length === 0
                      ? 'Os dados mudaram durante a confirmação. Revise as informações e tente novamente.'
                      : caught.code === 'BULK_MODEL_CONVERSION_BLOCKED' &&
                          preview.blockedModels.length > 0 &&
                          preview.convertibleModels.length === 0 &&
                          preview.alreadyQuantityModelsCount === 0
                        ? 'Nenhum modelo selecionado pode ser alterado agora porque todos possuem impedimentos.'
                        : null,
                }
              : current,
          );
          return;
        }
      }
      setConversionPrompt((current) =>
        current
          ? {
              ...current,
              submitting: false,
              error: getErrorMessage(caught),
            }
          : current,
      );
    }
  }

  const prompt = conversionPrompt;
  const blockedCount = prompt?.preview.blockedModels.length ?? 0;
  const eligibleCount = Math.max(0, selectedCount - blockedCount);
  const allBlocked = Boolean(prompt) && eligibleCount === 0;
  const promptHasBlocked = blockedCount > 0;
  const convertibleCount = prompt?.preview.convertibleModels.length ?? 0;
  const promptStockMode = prompt?.baseRequest.changes.stockQuantityMode;
  const promptFixedStock =
    prompt?.baseRequest.changes.fixedStockQuantity ?? null;

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && isBusy) return;
          onOpenChange(nextOpen);
        }}
      >
        <DialogContent className="max-w-2xl" data-bulk-edit-dialog="true">
          <form
            onSubmit={handleSubmit}
            noValidate
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <DialogHeader>
              <DialogTitle>Editar modelos em lote</DialogTitle>
              <DialogDescription>
                Marque somente os campos que devem ser alterados. Os campos não
                marcados continuam exatamente como estão nos modelos
                selecionados.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="space-y-4">
              {error ? (
                <div
                  role="alert"
                  data-bulk-edit-error="true"
                  className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-800"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span className="min-w-0 break-words">{error}</span>
                </div>
              ) : null}

              <div
                data-bulk-selected-summary="true"
                className="rounded-2xl border border-amber-200/70 bg-[#fffdf8] p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[10px] font-semibold tracking-wide text-amber-900 uppercase">
                    Modelos selecionados
                  </p>
                  <Badge variant="outline" className="bg-white">
                    {selectedCount} modelo(s)
                  </Badge>
                </div>
                {selectedModels.length === 0 ? (
                  <p className="mt-2 text-xs text-zinc-500">
                    Nenhum modelo selecionado.
                  </p>
                ) : (
                  <div className="sv-subtle-scroll mt-2 max-h-32 space-y-1.5 overflow-y-auto pr-1">
                    {visibleSelectedModels.map((model) => (
                      <div
                        key={model.id}
                        className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-zinc-200/70 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <span className="min-w-0 flex-1 truncate font-semibold text-zinc-800">
                          {model.name}
                        </span>
                        <span className="shrink-0 text-[10px] font-medium text-zinc-500">
                          {model.equipmentMode === 'EM_CASE'
                            ? 'Em Case'
                            : model.trackByAsset
                              ? 'Código individual'
                              : 'Por quantidade'}
                        </span>
                      </div>
                    ))}
                    {selectedModels.length > visibleSelectedModels.length ? (
                      <p className="text-[11px] font-medium text-amber-900">
                        + {selectedModels.length - visibleSelectedModels.length}{' '}
                        modelo(s) selecionado(s)
                      </p>
                    ) : null}
                  </div>
                )}
              </div>

              <section className="space-y-2 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5 sm:p-4">
                <ModeToggleHeader
                  title="Enquadramento operacional"
                  description="Escolha o enquadramento que todos os modelos selecionados passarão a ter."
                  htmlFor="bulk-toggle-equipment-mode"
                  field="equipmentMode"
                  enabled={enabled.equipmentMode}
                  onToggle={(checked) =>
                    setFieldEnabled('equipmentMode', checked)
                  }
                  disabled={submitting}
                />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    aria-pressed={equipmentMode === 'INDIVIDUAL'}
                    data-bulk-equipment-mode="INDIVIDUAL"
                    disabled={!enabled.equipmentMode || submitting}
                    onClick={() => setEquipmentMode('INDIVIDUAL')}
                    className={cn(
                      'flex min-h-12 items-start gap-2.5 rounded-2xl border p-3 text-left transition-all disabled:cursor-not-allowed',
                      equipmentMode === 'INDIVIDUAL'
                        ? 'border-amber-400 bg-amber-50/70 text-zinc-900 ring-1 ring-amber-300/60'
                        : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                      !enabled.equipmentMode && 'opacity-60',
                    )}
                  >
                    <Cpu className="mt-0.5 size-4 shrink-0 text-amber-600" />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">
                        Equipamento Individual
                      </span>
                      <span className="block text-[11px] leading-4 text-zinc-500">
                        Reservável avulso na Logística e em Kits de equipamentos
                        (por código ou quantidade).
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={equipmentMode === 'EM_CASE'}
                    data-bulk-equipment-mode="EM_CASE"
                    disabled={!enabled.equipmentMode || submitting}
                    onClick={() => {
                      setEquipmentMode('EM_CASE');
                      setTrackByAssetChoice(true);
                      setStockQuantityMode('KEEP_REGISTERED_COUNT');
                    }}
                    className={cn(
                      'flex min-h-12 items-start gap-2.5 rounded-2xl border p-3 text-left transition-all disabled:cursor-not-allowed',
                      equipmentMode === 'EM_CASE'
                        ? 'border-amber-400 bg-amber-50/70 text-zinc-900 ring-1 ring-amber-300/60'
                        : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                      !enabled.equipmentMode && 'opacity-60',
                    )}
                  >
                    <Briefcase className="mt-0.5 size-4 shrink-0 text-amber-600" />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">
                        Equipamento em Case
                      </span>
                      <span className="block text-[11px] leading-4 text-zinc-500">
                        Unidades físicas com código no Armazém vinculadas a
                        Cases (não sai avulso).
                      </span>
                    </span>
                  </button>
                </div>
              </section>

              <section className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5 sm:col-span-2">
                  <ModeToggleHeader
                    title="Categoria"
                    htmlFor="bulk-toggle-category"
                    field="categoryId"
                    enabled={enabled.categoryId}
                    onToggle={(checked) => setFieldEnabled('categoryId', checked)}
                    disabled={submitting}
                  />
                  <Label htmlFor="bulk-category" className="text-xs text-zinc-600">
                    Nova categoria para todos os modelos selecionados
                  </Label>
                  <Select
                    id="bulk-category"
                    data-bulk-category-select="true"
                    value={categoryId}
                    disabled={!enabled.categoryId || submitting}
                    onChange={(event) => setCategoryId(event.target.value)}
                    className="bg-white"
                  >
                    <option value="">Selecione a categoria...</option>
                    {activeCategories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name} ({category.prefix})
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-2 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5">
                  <ModeToggleHeader
                    title="Marca"
                    htmlFor="bulk-toggle-brand"
                    field="brand"
                    enabled={enabled.brand}
                    onToggle={(checked) => setFieldEnabled('brand', checked)}
                    disabled={submitting}
                  />
                  <Label htmlFor="bulk-brand" className="text-xs text-zinc-600">
                    Marca dos modelos
                  </Label>
                  <Input
                    id="bulk-brand"
                    data-bulk-input="brand"
                    value={brand}
                    onChange={(event) => setBrand(event.target.value)}
                    maxLength={120}
                    disabled={!enabled.brand || submitting}
                    placeholder="Ex.: Moving Light"
                    className="bg-white"
                  />
                  <p className="text-[11px] leading-4 text-zinc-500">
                    Deixe em branco para limpar a marca dos modelos
                    selecionados.
                  </p>
                </div>

                <div className="space-y-2 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5">
                  <ModeToggleHeader
                    title="Código comercial"
                    htmlFor="bulk-toggle-model-code"
                    field="modelCode"
                    enabled={enabled.modelCode}
                    onToggle={(checked) => setFieldEnabled('modelCode', checked)}
                    disabled={submitting}
                  />
                  <Label
                    htmlFor="bulk-model-code"
                    className="text-xs text-zinc-600"
                  >
                    Código comercial do fabricante
                  </Label>
                  <Input
                    id="bulk-model-code"
                    data-bulk-input="modelCode"
                    value={modelCode}
                    onChange={(event) => setModelCode(event.target.value)}
                    maxLength={120}
                    disabled={!enabled.modelCode || submitting}
                    className="bg-white"
                  />
                  <p
                    data-bulk-model-code-clear-notice="true"
                    className="text-[11px] leading-4 text-amber-900"
                  >
                    Deixe em branco para limpar o código comercial dos modelos
                    selecionados.
                  </p>
                </div>

                <div className="space-y-2 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5 sm:col-span-2">
                  <ModeToggleHeader
                    title="Descrição"
                    htmlFor="bulk-toggle-description"
                    field="description"
                    enabled={enabled.description}
                    onToggle={(checked) =>
                      setFieldEnabled('description', checked)
                    }
                    disabled={submitting}
                  />
                  <Label
                    htmlFor="bulk-description"
                    className="text-xs text-zinc-600"
                  >
                    Descrição dos modelos
                  </Label>
                  <Textarea
                    id="bulk-description"
                    data-bulk-input="description"
                    rows={2}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    maxLength={3000}
                    disabled={!enabled.description || submitting}
                    className="bg-white"
                  />
                  <p className="text-[11px] leading-4 text-zinc-500">
                    Deixe em branco para limpar a descrição dos modelos
                    selecionados.
                  </p>
                </div>

                <div className="space-y-2 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5">
                  <ModeToggleHeader
                    title="Peso (kg)"
                    htmlFor="bulk-toggle-weight"
                    field="weightKg"
                    enabled={enabled.weightKg}
                    onToggle={(checked) => setFieldEnabled('weightKg', checked)}
                    disabled={submitting}
                  />
                  <Label
                    htmlFor="bulk-weight"
                    className="text-xs text-zinc-600"
                  >
                    Peso em quilogramas
                  </Label>
                  <Input
                    id="bulk-weight"
                    data-bulk-input="weightKg"
                    type="text"
                    inputMode="decimal"
                    value={weightKg}
                    onChange={(event) => setWeightKg(event.target.value)}
                    disabled={!enabled.weightKg || submitting}
                    placeholder="Ex.: 12,5"
                    className="bg-white"
                  />
                  <p className="text-[11px] leading-4 text-zinc-500">
                    Em branco limpa o peso.
                  </p>
                </div>

                <div className="space-y-2 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5">
                  <ModeToggleHeader
                    title="Potência (W)"
                    htmlFor="bulk-toggle-power"
                    field="powerWatts"
                    enabled={enabled.powerWatts}
                    onToggle={(checked) =>
                      setFieldEnabled('powerWatts', checked)
                    }
                    disabled={submitting}
                  />
                  <Label
                    htmlFor="bulk-power"
                    className="text-xs text-zinc-600"
                  >
                    Potência em watts
                  </Label>
                  <Input
                    id="bulk-power"
                    data-bulk-input="powerWatts"
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="1"
                    value={powerWatts}
                    onChange={(event) => setPowerWatts(event.target.value)}
                    disabled={!enabled.powerWatts || submitting}
                    placeholder="Ex.: 380"
                    className="bg-white"
                  />
                  <p className="text-[11px] leading-4 text-zinc-500">
                    Em branco limpa a potência.
                  </p>
                </div>

                <div className="space-y-3 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5 sm:col-span-2">
                  <p className="text-xs font-bold tracking-wider text-zinc-600 uppercase">
                    Dimensões (cm)
                  </p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {(
                      [
                        {
                          key: 'heightCm',
                          label: 'Altura (cm)',
                          inputId: 'bulk-height',
                          toggleId: 'bulk-toggle-height',
                          value: heightCm,
                          setter: setHeightCm,
                          placeholder: 'Ex.: 45,5',
                        },
                        {
                          key: 'lengthCm',
                          label: 'Comprimento (cm)',
                          inputId: 'bulk-length',
                          toggleId: 'bulk-toggle-length',
                          value: lengthCm,
                          setter: setLengthCm,
                          placeholder: 'Ex.: 60',
                        },
                        {
                          key: 'widthCm',
                          label: 'Largura (cm)',
                          inputId: 'bulk-width',
                          toggleId: 'bulk-toggle-width',
                          value: widthCm,
                          setter: setWidthCm,
                          placeholder: 'Ex.: 40,25',
                        },
                      ] as const
                    ).map((dimension) => (
                      <div key={dimension.key} className="space-y-2">
                        <ModeToggleHeader
                          title={dimension.label}
                          htmlFor={dimension.toggleId}
                          field={dimension.key}
                          enabled={enabled[dimension.key]}
                          onToggle={(checked) =>
                            setFieldEnabled(dimension.key, checked)
                          }
                          disabled={submitting}
                        />
                        <Input
                          id={dimension.inputId}
                          data-bulk-input={dimension.key}
                          type="text"
                          inputMode="decimal"
                          value={dimension.value}
                          onChange={(event) =>
                            dimension.setter(event.target.value)
                          }
                          disabled={!enabled[dimension.key] || submitting}
                          placeholder={dimension.placeholder}
                          className="bg-white"
                        />
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] leading-4 text-zinc-500">
                    Em branco limpa a dimensão correspondente.
                  </p>
                </div>
              </section>

              <section className="space-y-3 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5 sm:p-4">
                <ModeToggleHeader
                  title="Controle do equipamento"
                  description="Escolha se os modelos selecionados passam a ser controlados por código individual ou por quantidade."
                  htmlFor="bulk-toggle-tracking"
                  field="trackByAsset"
                  enabled={enabled.trackByAsset}
                  onToggle={(checked) => setFieldEnabled('trackByAsset', checked)}
                  disabled={submitting}
                />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    aria-pressed={trackByAssetChoice === true}
                    data-bulk-tracking-mode="ASSET"
                    disabled={!enabled.trackByAsset || submitting}
                    onClick={() => setTrackByAssetChoice(true)}
                    className={cn(
                      'flex min-h-12 items-start gap-2.5 rounded-2xl border p-3 text-left transition-all disabled:cursor-not-allowed',
                      trackByAssetChoice === true
                        ? 'border-amber-400 bg-amber-50/70 text-zinc-900 ring-1 ring-amber-300/60'
                        : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                      !enabled.trackByAsset && 'opacity-60',
                    )}
                  >
                    <Cpu className="mt-0.5 size-4 shrink-0 text-amber-600" />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">
                        Código individual
                      </span>
                      <span className="block text-[11px] leading-4 text-zinc-500">
                        Cada unidade tem código único e QR Code no Armazém.
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={trackByAssetChoice === false}
                    data-bulk-tracking-mode="QUANTITY"
                    disabled={!enabled.trackByAsset || submitting}
                    onClick={() => setTrackByAssetChoice(false)}
                    className={cn(
                      'flex min-h-12 items-start gap-2.5 rounded-2xl border p-3 text-left transition-all disabled:cursor-not-allowed',
                      trackByAssetChoice === false
                        ? 'border-amber-400 bg-amber-50/70 text-zinc-900 ring-1 ring-amber-300/60'
                        : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                      !enabled.trackByAsset && 'opacity-60',
                    )}
                  >
                    <Layers className="mt-0.5 size-4 shrink-0 text-amber-600" />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">
                        Por quantidade
                      </span>
                      <span className="block text-[11px] leading-4 text-zinc-500">
                        Saldo único em estoque (Nome × Quantidade) e um único
                        código/QR para todo o estoque.
                      </span>
                    </span>
                  </button>
                </div>

                {enabled.trackByAsset && trackByAssetChoice === true ? (
                  <p className="rounded-2xl border border-zinc-200 bg-white px-3 py-2.5 text-[11px] leading-4 text-zinc-600">
                    Modelos controlados por quantidade só podem voltar a ser
                    controlados por código individual quando não há saída ou
                    manutenção ativa por quantidade.
                  </p>
                ) : null}

                {enabled.trackByAsset && trackByAssetChoice === false ? (
                  <div className="space-y-3 rounded-2xl border border-amber-200/80 bg-[#fffdf8] p-3.5">
                    <p className="text-sm font-semibold text-zinc-900">
                      Quantidade em estoque dos modelos por quantidade
                    </p>
                    <div className="grid grid-cols-1 gap-2">
                      <button
                        type="button"
                        aria-pressed={
                          stockQuantityMode === 'KEEP_REGISTERED_COUNT'
                        }
                        data-bulk-stock-mode="KEEP_REGISTERED_COUNT"
                        disabled={submitting}
                        onClick={() =>
                          setStockQuantityMode('KEEP_REGISTERED_COUNT')
                        }
                        className={cn(
                          'flex min-h-12 items-start gap-2.5 rounded-2xl border p-3 text-left transition-all',
                          stockQuantityMode === 'KEEP_REGISTERED_COUNT'
                            ? 'border-amber-400 bg-amber-50/70 text-zinc-900 ring-1 ring-amber-300/60'
                            : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            'mt-1 flex size-4 shrink-0 items-center justify-center rounded-full border',
                            stockQuantityMode === 'KEEP_REGISTERED_COUNT'
                              ? 'border-amber-500 bg-amber-500'
                              : 'border-zinc-300 bg-white',
                          )}
                        >
                          {stockQuantityMode === 'KEEP_REGISTERED_COUNT' ? (
                            <span className="size-1.5 rounded-full bg-white" />
                          ) : null}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold sm:text-sm">
                            Manter a quantidade atual de equipamentos ativos de
                            cada modelo
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-4 text-zinc-500">
                            Recomendado. Cada modelo convertido usa a própria
                            contagem de equipamentos ativos como estoque.
                            Modelos que já são por quantidade mantêm o saldo
                            atual.
                          </span>
                          <span className="mt-1 inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                            Recomendado
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={stockQuantityMode === 'SET_FIXED'}
                        data-bulk-stock-mode="SET_FIXED"
                        disabled={submitting}
                        onClick={() => setStockQuantityMode('SET_FIXED')}
                        className={cn(
                          'flex min-h-12 items-start gap-2.5 rounded-2xl border p-3 text-left transition-all',
                          stockQuantityMode === 'SET_FIXED'
                            ? 'border-amber-400 bg-amber-50/70 text-zinc-900 ring-1 ring-amber-300/60'
                            : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            'mt-1 flex size-4 shrink-0 items-center justify-center rounded-full border',
                            stockQuantityMode === 'SET_FIXED'
                              ? 'border-amber-500 bg-amber-500'
                              : 'border-zinc-300 bg-white',
                          )}
                        >
                          {stockQuantityMode === 'SET_FIXED' ? (
                            <span className="size-1.5 rounded-full bg-white" />
                          ) : null}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold sm:text-sm">
                            Definir quantidade fixa em estoque para todos
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-4 text-zinc-500">
                            Todos os modelos selecionados que ficarem por
                            quantidade recebem o mesmo saldo em estoque.
                          </span>
                        </span>
                      </button>
                    </div>
                    {stockQuantityMode === 'SET_FIXED' ? (
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="bulk-fixed-stock"
                          className="text-xs text-zinc-700"
                        >
                          Quantidade fixa em estoque *
                        </Label>
                        <Input
                          id="bulk-fixed-stock"
                          data-bulk-fixed-stock="true"
                          type="number"
                          inputMode="numeric"
                          min="0"
                          step="1"
                          value={fixedStockQuantity}
                          onChange={(event) =>
                            setFixedStockQuantity(event.target.value)
                          }
                          disabled={submitting}
                          placeholder="Ex.: 10"
                          className="bg-white"
                        />
                      </div>
                    ) : null}
                    <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200/80 bg-rose-50/75 p-3 text-[11px] leading-4 text-rose-800">
                      <ShieldAlert className="mt-0.5 size-4 shrink-0 text-rose-600" />
                      <p>
                        Ao confirmar, os equipamentos individuais dos modelos
                        convertidos serão excluídos e cada modelo passará a ter
                        um único código e QR Code para todo o estoque. Antes de
                        qualquer alteração, o sistema mostra quantos modelos
                        serão convertidos e quais possuem impedimentos.
                      </p>
                    </div>
                  </div>
                ) : null}
              </section>
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 w-full sm:w-auto"
                data-bulk-edit-cancel="true"
                onClick={() => onOpenChange(false)}
                disabled={isBusy}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                className="min-h-11 w-full sm:w-auto"
                data-bulk-edit-submit="true"
                disabled={!hasAnyChange || isBusy}
                title={
                  !hasAnyChange
                    ? 'Marque ao menos um campo para alterar.'
                    : undefined
                }
              >
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                {submitting
                  ? 'Aplicando...'
                  : `Aplicar alterações (${selectedCount})`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(prompt)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !prompt?.submitting) setConversionPrompt(null);
        }}
      >
        <DialogContent
          className="max-w-xl"
          data-bulk-conversion-confirm="true"
          onInteractOutside={(event) => event.preventDefault()}
        >
          {prompt ? (
            <>
              <DialogHeader>
                <div className="flex items-start gap-3">
                  <div
                    className={cn(
                      'flex size-10 shrink-0 items-center justify-center rounded-2xl border shadow-xs',
                      allBlocked || promptHasBlocked
                        ? 'border-amber-200/80 bg-amber-50 text-amber-700'
                        : 'border-rose-200/80 bg-rose-50 text-rose-600',
                    )}
                  >
                    <AlertTriangle className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <DialogTitle>
                      {allBlocked
                        ? 'Nenhum modelo pode ser alterado'
                        : promptHasBlocked
                          ? 'Alguns modelos não podem ser alterados'
                          : 'Converter modelos para controle por quantidade?'}
                    </DialogTitle>
                    <DialogDescription className="leading-6">
                      Nada foi alterado ainda. Revise os modelos que serão
                      convertidos e os impedimentos antes de confirmar.
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <DialogBody className="space-y-4">
                {prompt.error ? (
                  <div
                    role="alert"
                    data-bulk-conversion-error="true"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
                  >
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    <span className="min-w-0 break-words">
                      {prompt.error}
                    </span>
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline" className="bg-white">
                    {selectedCount} modelo(s) selecionado(s)
                  </Badge>
                  {prompt.preview.alreadyQuantityModelsCount > 0 ? (
                    <Badge variant="outline" className="bg-white">
                      {prompt.preview.alreadyQuantityModelsCount} já por
                      quantidade
                    </Badge>
                  ) : null}
                </div>

                {prompt.preview.convertibleModels.length > 0 ? (
                  <div
                    data-bulk-convertible-list="true"
                    className="space-y-2 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold tracking-wide text-zinc-700 uppercase">
                        Serão convertidos para quantidade
                      </p>
                      <Badge variant="warning">
                        {prompt.preview.totalIndividualUnitsToDelete}{' '}
                        unidade(s) individual(is)
                      </Badge>
                    </div>
                    <ul className="sv-subtle-scroll max-h-48 space-y-1.5 overflow-y-auto pr-1">
                      {prompt.preview.convertibleModels.map((model) => (
                        <li
                          key={model.id}
                          data-bulk-convertible-model={model.id}
                          className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-white px-2.5 py-2 text-xs"
                        >
                          <span className="min-w-0 flex-1 truncate font-semibold text-zinc-800">
                            {model.name}
                          </span>
                          <span
                            data-bulk-convertible-line="true"
                            className="shrink-0 rounded-full border border-amber-200/80 bg-amber-50/80 px-2 py-0.5 text-[10px] font-semibold text-amber-950"
                          >
                            {model.registeredUnitsCount} individuais → estoque{' '}
                            {model.suggestedStockQuantity} + 1 código/QR único
                          </span>
                        </li>
                      ))}
                    </ul>
                    {promptStockMode === 'SET_FIXED' &&
                    promptFixedStock !== null ? (
                      <p
                        data-bulk-fixed-stock-note="true"
                        className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-2.5 py-2 text-[11px] leading-4 text-amber-950"
                      >
                        O estoque final será ajustado para{' '}
                        <strong>{promptFixedStock}</strong> em todos os modelos
                        que ficarem controlados por quantidade.
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {prompt.preview.blockedModels.length > 0 ? (
                  <div
                    data-bulk-blocked-list="true"
                    className="space-y-2 rounded-2xl border border-amber-300/80 bg-amber-50/70 p-3.5"
                  >
                    <p className="text-xs font-bold tracking-wide text-amber-950 uppercase">
                      Modelos com impedimentos ({prompt.preview.blockedModels.length})
                    </p>
                    <ul className="sv-subtle-scroll max-h-48 space-y-1.5 overflow-y-auto pr-1">
                      {prompt.preview.blockedModels.map((model) => (
                        <li
                          key={model.id}
                          data-bulk-blocked-model={model.id}
                          data-bulk-blocked-reason-code={model.reasonCode}
                          className="min-w-0 rounded-xl border border-amber-200/80 bg-white px-2.5 py-2 text-xs"
                        >
                          <p className="font-semibold break-words text-zinc-900">
                            {model.name}
                          </p>
                          <p className="mt-0.5 break-words text-[11px] leading-4 text-amber-950/90">
                            {model.reasonMessage}
                          </p>
                        </li>
                      ))}
                    </ul>
                    <p className="text-[11px] leading-4 text-amber-950/90">
                      {allBlocked
                        ? 'Nenhum modelo selecionado pode ser alterado nesta operação. Ajuste os impedimentos ou a seleção e tente novamente.'
                        : `Os ${blockedCount} modelo(s) com impedimentos não serão tocados. Os demais ${eligibleCount} serão atualizados.`}
                    </p>
                  </div>
                ) : null}

                {prompt.preview.convertibleModels.length > 0 ? (
                  <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200/80 bg-rose-50/75 p-3.5 text-xs leading-5 text-rose-800">
                    <ShieldAlert className="mt-0.5 size-4 shrink-0 text-rose-600" />
                    <p>
                      Esta ação não pode ser desfeita. Os equipamentos
                      individuais dos modelos convertidos serão excluídos e
                      cada modelo receberá um único código e QR Code para todo
                      o estoque. O histórico de conferências e ordens de
                      serviço já concluídas é preservado.
                    </p>
                  </div>
                ) : null}
              </DialogBody>
              <DialogFooter>
                {allBlocked ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 w-full sm:w-auto"
                    data-bulk-conversion-close="true"
                    onClick={() => setConversionPrompt(null)}
                  >
                    Fechar
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11 w-full sm:w-auto"
                      data-bulk-conversion-cancel="true"
                      onClick={() => setConversionPrompt(null)}
                      disabled={prompt.submitting}
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      className="min-h-11 w-full sm:w-auto"
                      data-bulk-conversion-submit="true"
                      onClick={() => void handleConfirmConversion()}
                      disabled={prompt.submitting}
                    >
                      {prompt.submitting ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : promptHasBlocked ? (
                        <AlertTriangle className="size-4" />
                      ) : (
                        <Trash2 className="size-4" />
                      )}
                      {prompt.submitting
                        ? 'Aplicando...'
                        : promptHasBlocked
                          ? `Ignorar bloqueados e aplicar nos ${eligibleCount} elegíveis`
                          : `Excluir individuais e converter (${convertibleCount})`}
                    </Button>
                  </>
                )}
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

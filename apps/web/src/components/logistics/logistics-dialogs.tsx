import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  LogisticsAllocation,
  LogisticsAllocationBase,
  LogisticsAvailableUnit,
  LogisticsCatalogModel,
  LogisticsDemand,
  LogisticsEventSummary,
  LogisticsKit,
} from '@portalone/shared';
import {
  AlertTriangle,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Cpu,
  Loader2,
  Minus,
  PackagePlus,
  Plus,
  Save,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { DateTimePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Textarea } from '@/components/ui/textarea';
import {
  AvailabilityBadge,
  CategoryPill,
  PhysicalWarehouseChip,
} from '@/components/warehouse/studio-primitives';
import { useFormValidation } from '@/hooks/use-form-validation';
import { collectFormIssues } from '@/lib/form-validation';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import {
  applyLogisticsKit,
  checkinLogisticsAllocation,
  createLogisticsAllocation,
  createLogisticsDemand,
  getLogisticsAvailableUnits,
  listLogisticsCatalogModels,
  listLogisticsKits,
  registerLogisticsDamage,
  updateLogisticsDemand,
  updateLogisticsWindow,
} from '@/lib/resources';
import { cn } from '@/lib/utils';
import {
  LogisticsAllocationStatusBadge,
  kitOption,
  logisticsAvailableUnitOption,
  logisticsCatalogModelOption,
  renderKitOption,
  renderLogisticsAvailableUnit,
  renderLogisticsCatalogModel,
} from './logistics-common';

function toDateTimeLocal(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromDateTimeLocal(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function DialogError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
      {message}
    </div>
  );
}

function clampQuantity(value: number, min: number, max: number): number {
  const safeMax = Math.max(min, Math.trunc(max));
  const parsed = Number.isFinite(value) ? Math.trunc(value) : min;
  return Math.min(safeMax, Math.max(min, parsed));
}

function catalogModelAvailableQuantity(model: LogisticsCatalogModel): number {
  return Math.max(
    0,
    model.availableToAdd ??
      Math.max(0, model.availableForEvent - model.requestedQuantity),
  );
}

function kitAvailableQuantity(kit: LogisticsKit): number {
  return Math.max(
    0,
    kit.availableKitsInWindow ??
      kit.availableForEvent ??
      kit.maxPhysicalKits,
  );
}

function demandMaximumQuantity(demand: LogisticsDemand): number {
  const additionalAvailable = Math.max(
    0,
    demand.availableToAdd ??
      Math.max(0, demand.availableForEvent - demand.quantity),
  );
  return Math.max(
    0,
    Math.min(999, demand.quantity + additionalAvailable),
  );
}

export function LogisticsDemandDialog({
  open,
  onOpenChange,
  eventId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const { showValidationAlert } = useValidationAlert();
  const [targetType, setTargetType] = useState<'ITEM_MODEL' | 'CASE_MODEL'>(
    'CASE_MODEL',
  );
  const [itemModelId, setItemModelId] = useState('');
  const [caseModelId, setCaseModelId] = useState('');
  const [selectedModel, setSelectedModel] =
    useState<LogisticsCatalogModel | null>(null);
  const [quantity, setQuantity] = useState('1');
  const [notes, setNotes] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTargetType('CASE_MODEL');
    setItemModelId('');
    setCaseModelId('');
    setSelectedModel(null);
    setQuantity('1');
    setNotes('');
    setAttempted(false);
    setError(null);
  }, [open]);

  const requestedQuantity = Number(quantity);
  const availableToAdd = selectedModel
    ? catalogModelAvailableQuantity(selectedModel)
    : 0;
  const selectedModelUnavailable = Boolean(selectedModel) && availableToAdd <= 0;
  const maxQuantity = selectedModel ? availableToAdd : 999;
  const liveShortage = selectedModel
    ? Math.max(
        0,
        (Number.isFinite(requestedQuantity) ? requestedQuantity : 0) -
          availableToAdd,
      )
    : 0;

  useEffect(() => {
    if (!open || !selectedModel) return;
    setQuantity((current) => {
      if (availableToAdd <= 0) return '0';
      const parsed = Number(current);
      if (!Number.isFinite(parsed)) return '1';
      return String(clampQuantity(parsed, 1, availableToAdd));
    });
  }, [open, selectedModel, availableToAdd]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'logistics-demand-quantity': 'Quantidade planejada',
        'logistics-demand-model': 'Modelo',
      },
    });
    const selectedModelId =
      targetType === 'ITEM_MODEL' ? itemModelId : caseModelId;
    if (!selectedModelId) {
      issues.push({
        fieldId: 'logistics-demand-model',
        message:
          targetType === 'ITEM_MODEL'
            ? 'Selecione o modelo de equipamento.'
            : 'Selecione o modelo de case.',
      });
    }
    const numericQuantity = Number(quantity);
    if (selectedModelUnavailable) {
      issues.push({
        fieldId: 'logistics-demand-quantity',
        message: 'Este item está sem disponibilidade no período selecionado.',
      });
    } else if (
      !Number.isInteger(numericQuantity) ||
      numericQuantity < 1 ||
      numericQuantity > 999
    ) {
      issues.push({
        fieldId: 'logistics-demand-quantity',
        message: 'Informe uma quantidade inteira entre 1 e 999.',
      });
    } else if (selectedModel && numericQuantity > availableToAdd) {
      issues.push({
        fieldId: 'logistics-demand-quantity',
        message: `A quantidade solicitada (${numericQuantity}) ultrapassa a disponibilidade do período (${availableToAdd} un.). Ajuste para no máximo ${availableToAdd} unidade(s).`,
      });
    }
    setAttempted(true);
    if (validation.showIssues(issues, { form, title: 'Revise a demanda' })) {
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await createLogisticsDemand(eventId, {
        targetType,
        itemModelId: targetType === 'ITEM_MODEL' ? itemModelId : null,
        caseModelId: targetType === 'CASE_MODEL' ? caseModelId : null,
        quantity: numericQuantity,
        notes: notes.trim() || null,
      });
      onSaved('Demanda adicionada à lista do evento.');
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível adicionar a demanda',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Estoque insuficiente na janela logística',
          messages: [message],
          tone: 'error',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <DialogHeader>
            <DialogTitle>Adicionar Case ou Equipamento</DialogTitle>
            <DialogDescription>
              Planeje a quantidade por modelo consultando a disponibilidade real
              no intervalo do evento. Equipamentos Em Case acompanham
              automaticamente seus Cases.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <DialogError message={error} />
            <div className="space-y-1.5">
              <Label>Tipo de modelo *</Label>
              <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                {[
                  {
                    value: 'CASE_MODEL' as const,
                    label: 'Modelo de Case',
                    icon: Briefcase,
                  },
                  {
                    value: 'ITEM_MODEL' as const,
                    label: 'Equipamento Avulso',
                    icon: Cpu,
                  },
                ].map((option) => {
                  const Icon = option.icon;
                  const active = targetType === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setTargetType(option.value);
                        setItemModelId('');
                        setCaseModelId('');
                        setSelectedModel(null);
                      }}
                      className={cn(
                        'inline-flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-center text-sm font-semibold whitespace-normal transition-colors',
                        active
                          ? 'border-amber-400 bg-amber-50 text-amber-950 shadow-2xs'
                          : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900',
                      )}
                    >
                      <Icon className="size-4 shrink-0 text-amber-600" />
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="logistics-demand-model">
                {targetType === 'ITEM_MODEL'
                  ? 'Modelo de equipamento *'
                  : 'Modelo de case *'}
              </Label>
              <SearchableSelect
                id="logistics-demand-model"
                value={
                  targetType === 'ITEM_MODEL'
                    ? itemModelId || null
                    : caseModelId || null
                }
                onChange={(value, option) => {
                  if (targetType === 'ITEM_MODEL') {
                    setItemModelId(value ?? '');
                  } else {
                    setCaseModelId(value ?? '');
                  }
                  setSelectedModel(
                    option
                      ? ((option.meta as LogisticsCatalogModel | undefined) ??
                          null)
                      : null,
                  );
                }}
                placeholder={
                  targetType === 'ITEM_MODEL'
                    ? 'Buscar modelo de equipamento...'
                    : 'Buscar modelo de case...'
                }
                searchPlaceholder={
                  targetType === 'ITEM_MODEL'
                    ? 'Digite nome, marca, código ou categoria...'
                    : 'Digite nome ou categoria do case...'
                }
                loadOptions={async (query) => {
                  const models = await listLogisticsCatalogModels(eventId, {
                    targetType,
                    q: query || undefined,
                    limit: 30,
                  });
                  return {
                    options: models.map(logisticsCatalogModelOption),
                    hasMore: models.length >= 30,
                  };
                }}
                renderOption={renderLogisticsCatalogModel}
                invalid={
                  attempted &&
                  (targetType === 'ITEM_MODEL' ? !itemModelId : !caseModelId)
                }
                required
              />
            </div>

            {selectedModel ? (
              <div className="grid grid-cols-2 gap-2 rounded-2xl border border-zinc-200/90 bg-[#faf9f6] p-3 text-xs sm:grid-cols-4">
                <div>
                  <p className="text-zinc-500">Estoque</p>
                  <p className="sv-stencil mt-0.5 text-sm font-bold text-zinc-900">
                    {selectedModel.operationalStock}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500">Reservado</p>
                  <p className="sv-stencil mt-0.5 text-sm font-bold text-zinc-900">
                    {selectedModel.reservedByOtherEvents}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500">Disponível</p>
                  <p className="sv-stencil mt-0.5 text-sm font-bold text-emerald-700">
                    {availableToAdd}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500">Faltando</p>
                  <p
                    className={cn(
                      'sv-stencil mt-0.5 text-sm font-bold',
                      liveShortage > 0 ? 'text-rose-700' : 'text-emerald-700',
                    )}
                  >
                    {liveShortage}
                  </p>
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="logistics-demand-quantity">Quantidade *</Label>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-11 shrink-0"
                  disabled={
                    submitting ||
                    selectedModelUnavailable ||
                    (selectedModel ? availableToAdd <= 1 : false) ||
                    (Number(quantity) || 1) <= 1
                  }
                  onClick={() => {
                    if (selectedModelUnavailable) return;
                    const current = Number(quantity) || 1;
                    setQuantity(
                      String(
                        selectedModel
                          ? clampQuantity(current - 1, 1, availableToAdd)
                          : Math.max(1, current - 1),
                      ),
                    );
                  }}
                  aria-label="Diminuir quantidade"
                >
                  <Minus className="size-4" />
                </Button>
                <Input
                  id="logistics-demand-quantity"
                  type="number"
                  min={selectedModelUnavailable ? 0 : 1}
                  max={maxQuantity}
                  step="1"
                  inputMode="numeric"
                  value={selectedModelUnavailable ? '0' : quantity}
                  disabled={submitting || selectedModelUnavailable}
                  onChange={(event) => {
                    const raw = event.target.value;
                    if (selectedModel) {
                      if (selectedModelUnavailable) {
                        setQuantity('0');
                        return;
                      }
                      if (raw.trim() === '') {
                        setQuantity('1');
                        return;
                      }
                      const parsed = Number(raw);
                      if (!Number.isFinite(parsed)) return;
                      setQuantity(
                        String(clampQuantity(parsed, 1, availableToAdd)),
                      );
                      return;
                    }
                    if (raw.trim() === '') {
                      setQuantity('1');
                      return;
                    }
                    const parsed = Number(raw);
                    if (!Number.isFinite(parsed)) return;
                    setQuantity(String(clampQuantity(parsed, 1, 999)));
                  }}
                  className="sv-stencil text-center font-bold"
                  required
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-11 shrink-0"
                  disabled={
                    submitting ||
                    selectedModelUnavailable ||
                    (selectedModel
                      ? (Number(quantity) || 0) >= availableToAdd
                      : (Number(quantity) || 1) >= 999)
                  }
                  onClick={() => {
                    if (selectedModelUnavailable) return;
                    const current = Number(quantity) || 1;
                    setQuantity(
                      String(
                        selectedModel
                          ? clampQuantity(current + 1, 1, availableToAdd)
                          : Math.min(999, current + 1),
                      ),
                    );
                  }}
                  aria-label="Aumentar quantidade"
                >
                  <Plus className="size-4" />
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="logistics-demand-notes">Observações</Label>
              <Textarea
                id="logistics-demand-notes"
                rows={3}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Posição de palco, prioridade ou observação operacional..."
                maxLength={2000}
              />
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
            <Button
              type="submit"
              disabled={submitting || selectedModelUnavailable}
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <PackagePlus className="size-4" />
              )}
              {submitting ? 'Adicionando...' : 'Adicionar à Lista'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function LogisticsKitApplyDialog({
  open,
  onOpenChange,
  eventId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const { showValidationAlert } = useValidationAlert();
  const [kitId, setKitId] = useState('');
  const [selectedKit, setSelectedKit] = useState<LogisticsKit | null>(null);
  const [multiplier, setMultiplier] = useState('1');
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setKitId('');
    setSelectedKit(null);
    setMultiplier('1');
    setAttempted(false);
    setError(null);
  }, [open]);

  const selectedKitAvailable = selectedKit
    ? Math.min(99, kitAvailableQuantity(selectedKit))
    : 99;
  const selectedKitUnavailable =
    Boolean(selectedKit) && selectedKitAvailable <= 0;

  useEffect(() => {
    if (!open || !selectedKit) return;
    setMultiplier((current) => {
      if (selectedKitAvailable <= 0) return '0';
      const parsed = Number(current);
      if (!Number.isFinite(parsed)) return '1';
      return String(clampQuantity(parsed, 1, selectedKitAvailable));
    });
  }, [open, selectedKit, selectedKitAvailable]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'logistics-kit-select': 'Kit de equipamentos',
        'logistics-kit-multiplier': 'Multiplicador',
      },
    });
    if (!kitId) {
      issues.push({
        fieldId: 'logistics-kit-select',
        message: 'Selecione um kit de equipamentos.',
      });
    }
    const numericMultiplier = Number(multiplier);
    if (selectedKitUnavailable) {
      issues.push({
        fieldId: 'logistics-kit-multiplier',
        message:
          'Este Kit de equipamentos está sem disponibilidade no período selecionado.',
      });
    } else if (
      !Number.isInteger(numericMultiplier) ||
      numericMultiplier < 1 ||
      numericMultiplier > 99
    ) {
      issues.push({
        fieldId: 'logistics-kit-multiplier',
        message: 'Informe um multiplicador inteiro entre 1 e 99.',
      });
    } else if (selectedKit && numericMultiplier > selectedKitAvailable) {
      issues.push({
        fieldId: 'logistics-kit-multiplier',
        message: `O multiplicador solicitado (${numericMultiplier}) ultrapassa a disponibilidade do Kit no período (${selectedKitAvailable}). Ajuste para no máximo ${selectedKitAvailable}.`,
      });
    }
    setAttempted(true);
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
      await applyLogisticsKit(eventId, {
        kitId,
        multiplier: numericMultiplier,
      });
      onSaved(
        `Kit de equipamentos aplicado ${numericMultiplier}x. As linhas foram explodidas como demandas independentes.`,
      );
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível aplicar o kit de equipamentos',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Não foi possível aplicar o kit de equipamentos',
          messages: [message],
          tone: 'error',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <DialogHeader>
            <DialogTitle>Aplicar Kit de equipamentos na Lista</DialogTitle>
            <DialogDescription>
              O Kit de equipamentos será explodido em demandas independentes.
              Editar ou remover uma linha depois não altera a composição base do
              Kit de equipamentos.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <DialogError message={error} />
            <div className="space-y-1.5">
              <Label htmlFor="logistics-kit-select">
                Kit de equipamentos *
              </Label>
              <SearchableSelect
                id="logistics-kit-select"
                value={kitId || null}
                onChange={(value, option) => {
                  setKitId(value ?? '');
                  setSelectedKit(
                    option
                      ? ((option.meta as LogisticsKit | undefined) ?? null)
                      : null,
                  );
                }}
                placeholder="Buscar kit de equipamentos por código ou nome..."
                searchPlaceholder="Digite o código (ex.: 1 ou 00004) ou nome do kit..."
                loadOptions={async (query) => {
                  const kits = await listLogisticsKits({
                    q: query || undefined,
                    eventId,
                    isActive: 'true',
                  });
                  return {
                    options: kits.map(kitOption),
                    hasMore: kits.length >= 50,
                  };
                }}
                renderOption={renderKitOption}
                invalid={attempted && !kitId}
                required
              />
            </div>

            {selectedKit ? (
              <div className="space-y-2.5 rounded-2xl border border-zinc-200/90 bg-[#faf9f6] p-3.5 text-xs">
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    <span className="sv-stencil shrink-0 rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-bold text-zinc-700">
                      {selectedKit.code}
                    </span>
                    <p className="min-w-0 font-semibold break-words text-zinc-900">
                      {selectedKit.name}
                    </p>
                    {selectedKit.categoryName ? (
                      <CategoryPill
                        name={selectedKit.categoryName}
                        color={selectedKit.categoryColor}
                      />
                    ) : null}
                  </div>
                  <AvailabilityBadge
                    available={
                      selectedKit.availableKitsInWindow ??
                      selectedKit.availableForEvent ??
                      selectedKit.maxPhysicalKits
                    }
                    label="disponíveis na janela"
                  />
                </div>
                {selectedKit.limitingItems &&
                selectedKit.limitingItems.length > 0 &&
                (selectedKit.availableKitsInWindow ??
                  selectedKit.availableForEvent ??
                  selectedKit.maxPhysicalKits) === 0 ? (
                  <p className="rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-[11px] break-words text-amber-950">
                    <strong>Limitado na janela por:</strong>{' '}
                    {selectedKit.limitingItems
                      .map(
                        (item) =>
                          `${item.modelName} (disp.: ${item.availableToAdd}, kit de equipamentos exige: ${item.requiredPerKit})`,
                      )
                      .join(' · ')}
                  </p>
                ) : null}
                <ul className="divide-y divide-zinc-200/70 rounded-xl border border-zinc-200/80 bg-white">
                  {selectedKit.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex min-w-0 items-center justify-between gap-2 px-3 py-2 text-zinc-700"
                    >
                      <span className="min-w-0 flex-1 break-words">
                        <strong className="sv-stencil text-zinc-900">
                          {item.quantity}x
                        </strong>{' '}
                        {item.itemModelName ?? item.caseModelName ?? 'Item'}
                      </span>
                      <span className="shrink-0 rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-600">
                        {item.caseModelId ? 'Case' : 'Equipamento'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="logistics-kit-multiplier">
                Multiplicador do Kit de equipamentos *
              </Label>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-11 shrink-0"
                  disabled={
                    submitting ||
                    selectedKitUnavailable ||
                    (selectedKit ? selectedKitAvailable <= 1 : false) ||
                    (Number(multiplier) || 1) <= 1
                  }
                  onClick={() => {
                    if (selectedKitUnavailable) return;
                    const current = Number(multiplier) || 1;
                    setMultiplier(
                      String(
                        selectedKit
                          ? clampQuantity(
                              current - 1,
                              1,
                              selectedKitAvailable,
                            )
                          : Math.max(1, current - 1),
                      ),
                    );
                  }}
                  aria-label="Diminuir multiplicador"
                >
                  <Minus className="size-4" />
                </Button>
                <Input
                  id="logistics-kit-multiplier"
                  type="number"
                  min={selectedKitUnavailable ? 0 : 1}
                  max={selectedKitAvailable}
                  step="1"
                  inputMode="numeric"
                  value={selectedKitUnavailable ? '0' : multiplier}
                  disabled={submitting || selectedKitUnavailable}
                  onChange={(event) => {
                    const raw = event.target.value;
                    if (selectedKit) {
                      if (selectedKitUnavailable) {
                        setMultiplier('0');
                        return;
                      }
                      if (raw.trim() === '') {
                        setMultiplier('1');
                        return;
                      }
                      const parsed = Number(raw);
                      if (!Number.isFinite(parsed)) return;
                      setMultiplier(
                        String(
                          clampQuantity(parsed, 1, selectedKitAvailable),
                        ),
                      );
                      return;
                    }
                    if (raw.trim() === '') {
                      setMultiplier('1');
                      return;
                    }
                    const parsed = Number(raw);
                    if (!Number.isFinite(parsed)) return;
                    setMultiplier(String(clampQuantity(parsed, 1, 99)));
                  }}
                  className="sv-stencil text-center font-bold"
                  required
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-11 shrink-0"
                  disabled={
                    submitting ||
                    selectedKitUnavailable ||
                    (selectedKit
                      ? (Number(multiplier) || 0) >= selectedKitAvailable
                      : (Number(multiplier) || 1) >= 99)
                  }
                  onClick={() => {
                    if (selectedKitUnavailable) return;
                    const current = Number(multiplier) || 1;
                    setMultiplier(
                      String(
                        selectedKit
                          ? clampQuantity(
                              current + 1,
                              1,
                              selectedKitAvailable,
                            )
                          : Math.min(99, current + 1),
                      ),
                    );
                  }}
                  aria-label="Aumentar multiplicador"
                >
                  <Plus className="size-4" />
                </Button>
              </div>
              <p className="text-[11px] text-zinc-500">
                Ex.: 2 gera o dobro de cada componente do Kit de equipamentos na
                lista do evento.
              </p>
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
            <Button
              type="submit"
              disabled={submitting || selectedKitUnavailable}
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <PackagePlus className="size-4" />
              )}
              {submitting ? 'Aplicando...' : 'Aplicar Kit de equipamentos'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function LogisticsAllocationDialog({
  open,
  onOpenChange,
  eventId,
  demand,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  demand: LogisticsDemand | null;
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const { showValidationAlert } = useValidationAlert();
  const [unit, setUnit] = useState<LogisticsAvailableUnit | null>(null);
  const [allowIncomplete, setAllowIncomplete] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setUnit(null);
    setAllowIncomplete(false);
    setAttempted(false);
    setError(null);
  }, [open, demand?.id]);

  const incomplete =
    unit?.entityType === 'CASE' && unit.integrityStatus === 'INCOMPLETO';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: { 'logistics-allocation-unit': 'Unidade disponível' },
    });
    if (!demand) {
      issues.push({ message: 'Demanda inválida.' });
    }
    if (!unit) {
      issues.push({
        fieldId: 'logistics-allocation-unit',
        message: 'Selecione uma unidade física disponível.',
      });
    }
    if (incomplete && !allowIncomplete) {
      issues.push({
        message:
          'Confirme explicitamente que deseja alocar um case incompleto.',
      });
    }
    setAttempted(true);
    if (validation.showIssues(issues, { form, title: 'Revise a alocação' })) {
      return;
    }
    if (!demand || !unit) return;

    setSubmitting(true);
    setError(null);
    try {
      await createLogisticsAllocation(demand.id, {
        assetId: unit.entityType === 'ASSET' ? unit.id : null,
        caseId: unit.entityType === 'CASE' ? unit.id : null,
        allowIncomplete: incomplete ? allowIncomplete : false,
      });
      onSaved(`${unit.code} alocado na demanda.`);
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível alocar a unidade',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Não foi possível alocar a unidade',
          messages: [message],
          tone: 'error',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <DialogHeader>
            <DialogTitle>Alocar Unidade Física</DialogTitle>
            <DialogDescription>
              {demand
                ? `${demand.itemModelName ?? demand.caseModelName} · ${
                    demand.allocatedCount
                  }/${demand.quantity} separado(s)`
                : 'Selecione uma unidade compatível com a demanda.'}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <DialogError message={error} />
            <div className="space-y-1.5">
              <Label htmlFor="logistics-allocation-unit">
                Unidade disponível no período *
              </Label>
              <SearchableSelect
                id="logistics-allocation-unit"
                value={unit?.id ?? null}
                onChange={(_, option) =>
                  setUnit(
                    option
                      ? ((option.meta as LogisticsAvailableUnit | undefined) ??
                          null)
                      : null,
                  )
                }
                placeholder={
                  demand?.targetType === 'CASE_MODEL'
                    ? 'Buscar case físico disponível...'
                    : 'Buscar equipamento disponível...'
                }
                searchPlaceholder="Digite código, apelido, modelo, série ou armazém..."
                loadOptions={async (query) => {
                  if (!demand) return { options: [] };
                  const response = await getLogisticsAvailableUnits(eventId, {
                    demandId: demand.id,
                    q: query || undefined,
                    limit: 30,
                  });
                  return {
                    options: response.items.map(logisticsAvailableUnitOption),
                    hasMore: response.items.length >= 30,
                  };
                }}
                renderOption={renderLogisticsAvailableUnit}
                emptyMessage="Nenhuma unidade disponível para a janela do evento. Verifique reservas sobrepostas e o status do Armazém."
                invalid={attempted && !unit}
                required
              />
            </div>

            {unit ? (
              <div className="space-y-2 rounded-2xl border border-zinc-200/90 bg-[#faf9f6] p-3.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="sv-stencil font-bold text-zinc-900">
                    {unit.code}
                  </span>
                  {unit.nickname ? (
                    <span className="font-medium text-zinc-700">
                      ({unit.nickname})
                    </span>
                  ) : null}
                  {unit.categoryName ? (
                    <CategoryPill
                      name={unit.categoryName}
                      color={unit.categoryColor}
                    />
                  ) : null}
                </div>
                <p className="text-zinc-600">
                  {unit.modelName}
                  {unit.serialNumber ? ` · Série ${unit.serialNumber}` : ''}
                  {unit.entityType === 'CASE' && unit.linkedAssetCount !== null
                    ? ` · ${unit.linkedAssetCount} equipamento(s) no snapshot`
                    : ''}
                </p>
                <PhysicalWarehouseChip
                  warehouse={unit.warehouse}
                  locationLabel={unit.locationLabel}
                />
              </div>
            ) : null}

            {incomplete ? (
              <div className="space-y-3 rounded-2xl border border-amber-300/80 bg-amber-50 p-3.5 text-sm text-amber-950">
                <div className="flex gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-semibold">Case incompleto</p>
                    <p className="mt-1 text-xs leading-5">
                      Este case possui pendência de equipamentos em relação à
                      composição esperada. O snapshot reservará os itens
                      atualmente presentes.
                    </p>
                  </div>
                </div>
                <label className="flex cursor-pointer items-start gap-2 text-xs font-medium">
                  <Checkbox
                    checked={allowIncomplete}
                    onCheckedChange={(checked) =>
                      setAllowIncomplete(checked === true)
                    }
                    aria-label="Confirmo alocar case incompleto"
                  />
                  <span>Confirmo que desejo alocar este case incompleto.</span>
                </label>
              </div>
            ) : null}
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
                <CheckCircle2 className="size-4" />
              )}
              {submitting ? 'Alocando...' : 'Confirmar Alocação'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function LogisticsWindowDialog({
  open,
  onOpenChange,
  event,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event: LogisticsEventSummary;
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const { showValidationAlert } = useValidationAlert();
  const [departure, setDeparture] = useState('');
  const [returnAt, setReturnAt] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDeparture(toDateTimeLocal(event.logisticsDepartureAt));
    setReturnAt(toDateTimeLocal(event.logisticsReturnAt));
    setError(null);
  }, [open, event.id, event.logisticsDepartureAt, event.logisticsReturnAt]);

  async function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    const form = formEvent.currentTarget;
    const issues = collectFormIssues(form);
    const departureIso = fromDateTimeLocal(departure);
    const returnIso = fromDateTimeLocal(returnAt);

    if ((departureIso === null) !== (returnIso === null)) {
      issues.push({
        fieldId: 'logistics-window-departure',
        message: 'Informe saída e retorno juntos, ou limpe os dois campos.',
      });
    } else if (
      departureIso &&
      returnIso &&
      new Date(returnIso) <= new Date(departureIso)
    ) {
      issues.push({
        fieldId: 'logistics-window-return',
        message: 'O retorno ao armazém deve ser posterior à saída.',
      });
    }

    if (
      validation.showIssues(issues, {
        form,
        title: 'Janela logística inválida',
      })
    ) {
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await updateLogisticsWindow(event.id, {
        logisticsDepartureAt: departureIso,
        logisticsReturnAt: returnIso,
      });
      onSaved(
        departureIso && returnIso
          ? 'Janela logística atualizada.'
          : 'Janela logística limpa.',
      );
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível salvar a janela logística',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Não foi possível alterar a janela logística',
          messages: [message],
          tone: 'error',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <DialogHeader>
            <DialogTitle>Janela Logística [Saída, Retorno)</DialogTitle>
            <DialogDescription>
              Defina quando os equipamentos saem e retornam ao Armazém. O cálculo
              de disponibilidade e o anti-overbooking usam este período.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <DialogError message={error} />
            <div className="space-y-1.5">
              <Label htmlFor="logistics-window-departure">
                Saída do armazém
              </Label>
              <DateTimePicker
                id="logistics-window-departure"
                value={departure}
                onChange={setDeparture}
                placeholder="Selecione a saída"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="logistics-window-return">Retorno ao armazém</Label>
              <DateTimePicker
                id="logistics-window-return"
                value={returnAt}
                onChange={setReturnAt}
                placeholder="Selecione o retorno"
              />
            </div>
            <p className="rounded-2xl border border-zinc-200/90 bg-[#faf9f6] p-3 text-xs leading-5 text-zinc-600">
              Limpar a janela é bloqueado enquanto houver alocações ativas.
              Alterar a janela revalida todas as reservas ativas do evento no
              PostgreSQL (<code>tstzrange</code>) na mesma transação.
            </p>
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
              {submitting ? 'Salvando...' : 'Salvar Janela'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function LogisticsDemandEditDialog({
  open,
  onOpenChange,
  demand,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  demand: LogisticsDemand | null;
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const { showValidationAlert } = useValidationAlert();
  const [quantity, setQuantity] = useState('1');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const maxQuantity = demand ? demandMaximumQuantity(demand) : 0;

  useEffect(() => {
    if (!open || !demand) return;
    setQuantity(
      String(
        demandMaximumQuantity(demand) > 0
          ? clampQuantity(demand.quantity, 0, demandMaximumQuantity(demand))
          : 0,
      ),
    );
    setNotes(demand.notes ?? '');
    setError(null);
  }, [open, demand]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!demand) return;
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: { 'logistics-demand-edit-quantity': 'Quantidade' },
    });
    const numericQuantity = Number(quantity);
    if (
      !Number.isInteger(numericQuantity) ||
      numericQuantity < 0 ||
      numericQuantity > 999
    ) {
      issues.push({
        fieldId: 'logistics-demand-edit-quantity',
        message: 'Informe uma quantidade inteira entre 0 e 999.',
      });
    } else if (numericQuantity > maxQuantity) {
      issues.push({
        fieldId: 'logistics-demand-edit-quantity',
        message: `A quantidade solicitada (${numericQuantity}) ultrapassa o disponível para esta linha (${maxQuantity} un.). Ajuste para no máximo ${maxQuantity}.`,
      });
    }
    if (validation.showIssues(issues, { form, title: 'Revise a demanda' })) {
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await updateLogisticsDemand(demand.id, {
        quantity: numericQuantity,
        notes: notes.trim() || null,
      });
      onSaved('Demanda atualizada.');
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível atualizar a demanda',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Estoque insuficiente na janela logística',
          messages: [message],
          tone: 'error',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <DialogHeader>
            <DialogTitle>Editar Demanda</DialogTitle>
            <DialogDescription>
              {demand?.itemModelName ?? demand?.caseModelName}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <DialogError message={error} />
            <div className="space-y-1.5">
              <Label htmlFor="logistics-demand-edit-quantity">
                Quantidade planejada *
              </Label>
              <Input
                id="logistics-demand-edit-quantity"
                type="number"
                min={0}
                max={maxQuantity}
                step="1"
                value={quantity}
                onChange={(event) => {
                  const raw = event.target.value;
                  if (raw.trim() === '') {
                    setQuantity('0');
                    return;
                  }
                  const parsed = Number(raw);
                  if (!Number.isFinite(parsed)) return;
                  setQuantity(String(clampQuantity(parsed, 0, maxQuantity)));
                }}
                className="sv-stencil font-bold"
                required
              />
              <p className="text-[11px] text-zinc-500">
                Disponível para esta linha: {maxQuantity} unidade(s). Reduções são
                sempre permitidas.
              </p>
              {demand && demand.allocatedCount > 0 ? (
                <p className="text-[11px] text-zinc-500">
                  Já separadas pelo Armazém: {demand.allocatedCount}. Você pode
                  reduzir ou zerar livremente: a diferença será enviada como
                  item retirado na próxima lista.
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="logistics-demand-edit-notes">Observações</Label>
              <Textarea
                id="logistics-demand-edit-notes"
                rows={3}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={2000}
              />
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
              {submitting ? 'Salvando...' : 'Salvar Demanda'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function LogisticsDamageDialog({
  open,
  onOpenChange,
  allocation,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  allocation: LogisticsAllocationBase | null;
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const { showValidationAlert } = useValidationAlert();
  const [damageNotes, setDamageNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDamageNotes('');
    setError(null);
  }, [open, allocation?.id]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!allocation) return;
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: { 'logistics-damage-notes': 'Descrição da avaria' },
    });
    if (damageNotes.trim().length < 2) {
      issues.push({
        fieldId: 'logistics-damage-notes',
        message: 'Descreva a avaria identificada.',
      });
    }
    if (
      validation.showIssues(issues, {
        form,
        title: 'Avaria sem descrição',
      })
    ) {
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await registerLogisticsDamage(allocation.id, {
        damageNotes: damageNotes.trim(),
      });
      onSaved(`Avaria registrada em ${allocation.entityCode}.`);
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível registrar a avaria',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Não foi possível registrar a avaria',
          messages: [message],
          tone: 'error',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <DialogHeader>
            <DialogTitle>Registrar Avaria</DialogTitle>
            <DialogDescription>
              {allocation
                ? `${allocation.entityCode} · ${allocation.modelName}`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <DialogError message={error} />
            <div className="flex gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <p>
                A unidade será devolvida como avariada e o registro físico no
                Armazém será marcado como <strong>AVARIADO</strong>.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="logistics-damage-notes">
                Descrição da avaria *
              </Label>
              <Textarea
                id="logistics-damage-notes"
                rows={4}
                value={damageNotes}
                onChange={(event) => setDamageNotes(event.target.value)}
                placeholder="Descreva o dano identificado na conferência..."
                maxLength={2000}
                required
              />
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
            <Button type="submit" variant="destructive" disabled={submitting}>
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <AlertTriangle className="size-4" />
              )}
              {submitting ? 'Registrando...' : 'Registrar Avaria'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function LogisticsCheckinDialog({
  open,
  onOpenChange,
  allocation,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  allocation: LogisticsAllocation | null;
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const { showValidationAlert } = useValidationAlert();
  const [damaged, setDamaged] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDamaged({});
    setNotes({});
    setError(null);
  }, [open, allocation]);

  const damagedChildren = useMemo(
    () =>
      allocation
        ? allocation.children
            .filter((child) => damaged[child.id])
            .map((child) => ({
              allocationId: child.id,
              damageNotes: (notes[child.id] ?? '').trim(),
            }))
        : [],
    [allocation, damaged, notes],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!allocation) return;
    const form = event.currentTarget;
    const issues = collectFormIssues(form);

    if (allocation.entityType === 'CASE') {
      for (const child of allocation.children) {
        if (damaged[child.id] && (notes[child.id] ?? '').trim().length < 2) {
          issues.push({
            fieldId: `logistics-checkin-damage-${child.id}`,
            message: `Descreva a avaria de ${child.entityCode}.`,
          });
        }
      }
    }

    if (
      validation.showIssues(issues, {
        form,
        title: 'Revise a conferência de retorno',
      })
    ) {
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await checkinLogisticsAllocation(allocation.id, {
        damagedChildren,
      });

      onSaved(
        damagedChildren.length > 0
          ? 'Check-in concluído com avaria registrada.'
          : 'Check-in concluído.',
      );
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível concluir o check-in',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Não foi possível concluir o check-in',
          messages: [message],
          tone: 'error',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <DialogHeader>
            <DialogTitle>Check-in / Conferência de Retorno</DialogTitle>
            <DialogDescription>
              {allocation
                ? `${allocation.entityCode}${
                    allocation.caseNickname
                      ? ` (${allocation.caseNickname})`
                      : ''
                  } · ${allocation.modelName}`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <DialogError message={error} />
            <div className="flex gap-2 rounded-2xl border border-zinc-200/90 bg-[#faf9f6] p-3 text-xs text-zinc-600">
              <CalendarClock className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <p>
                Retirado em{' '}
                <strong>{formatDateTime(allocation?.checkedOutAt ?? null)}</strong>
                . Confira os equipamentos internos antes de confirmar o retorno
                ao Armazém.
              </p>
            </div>

            {allocation?.entityType === 'CASE' ? (
              <div className="space-y-4">
                <div className="space-y-2.5">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-600">
                    Equipamentos no Case ({allocation.children.length})
                  </p>
                  {allocation.children.length === 0 ? (
                    <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      Este case foi alocado sem equipamentos no snapshot.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {allocation.children.map((child) => (
                        <div
                          key={child.id}
                          className="rounded-2xl border border-zinc-200/90 bg-white p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="sv-stencil text-xs font-bold text-zinc-900">
                                {child.entityCode}
                              </p>
                              <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                                {child.modelName}
                              </p>
                            </div>
                            <LogisticsAllocationStatusBadge
                              status={child.status}
                            />
                          </div>
                          {child.status === 'RETIRADO' ? (
                            <div className="mt-3 space-y-2">
                              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700">
                                <Checkbox
                                  checked={Boolean(damaged[child.id])}
                                  onCheckedChange={(checked) =>
                                    setDamaged((current) => ({
                                      ...current,
                                      [child.id]: checked === true,
                                    }))
                                  }
                                  aria-label={`Marcar ${child.entityCode} como avariado`}
                                />
                                <span>Voltou avariado</span>
                              </label>
                              {damaged[child.id] ? (
                                <Textarea
                                  id={`logistics-checkin-damage-${child.id}`}
                                  rows={2}
                                  value={notes[child.id] ?? ''}
                                  onChange={(event) =>
                                    setNotes((current) => ({
                                      ...current,
                                      [child.id]: event.target.value,
                                    }))
                                  }
                                  placeholder="Descreva a avaria do item..."
                                  aria-label={`Descrição da avaria de ${child.entityCode}`}
                                  required
                                />
                              ) : null}
                            </div>
                          ) : child.status === 'AVARIADO' ? (
                            <p className="mt-2 text-[11px] text-rose-700">
                              Avaria já registrada:{' '}
                              {child.damageNotes ?? 'sem descrição'}
                            </p>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <p className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
                Confirma a devolução limpa deste equipamento ao Armazém?
              </p>
            )}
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
                <CheckCircle2 className="size-4" />
              )}
              {submitting ? 'Concluindo...' : 'Confirmar Check-in'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

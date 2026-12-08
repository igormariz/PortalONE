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
  CalendarClock,
  CheckCircle2,
  Loader2,
  PackagePlus,
  Save,
} from 'lucide-react';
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
import { DateTimePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Textarea } from '@/components/ui/textarea';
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
    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
      {message}
    </div>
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
  const [targetType, setTargetType] = useState<'ITEM_MODEL' | 'CASE_MODEL'>(
    'ITEM_MODEL',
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
    setTargetType('ITEM_MODEL');
    setItemModelId('');
    setCaseModelId('');
    setSelectedModel(null);
    setQuantity('1');
    setNotes('');
    setAttempted(false);
    setError(null);
  }, [open]);

  const requestedQuantity = Number(quantity);
  const liveShortage = selectedModel
    ? Math.max(
        0,
        (Number.isFinite(requestedQuantity) ? requestedQuantity : 0) -
          selectedModel.availableForEvent,
      )
    : 0;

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
            ? 'Selecione o modelo de item.'
            : 'Selecione o modelo de case.',
      });
    }
    const numericQuantity = Number(quantity);
    if (
      !Number.isInteger(numericQuantity) ||
      numericQuantity < 1 ||
      numericQuantity > 999
    ) {
      issues.push({
        fieldId: 'logistics-demand-quantity',
        message: 'Informe uma quantidade inteira entre 1 e 999.',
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
      onSaved('Demanda adicionada ao evento.');
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível adicionar a demanda',
      });
      if (!shown) setError(getErrorMessage(caught));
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
            <DialogTitle>Adicionar equipamento ou case</DialogTitle>
            <DialogDescription>
              Planeje a quantidade por modelo. Se já existir uma demanda solta do
              mesmo modelo, as quantidades serão somadas.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <DialogError message={error} />
            <div className="space-y-1.5">
              <Label>Tipo de equipamento *</Label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { value: 'ITEM_MODEL' as const, label: 'Patrimônio avulso' },
                  { value: 'CASE_MODEL' as const, label: 'Case físico' },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={targetType === option.value}
                    onClick={() => {
                      setTargetType(option.value);
                      setItemModelId('');
                      setCaseModelId('');
                      setSelectedModel(null);
                    }}
                    className={
                      targetType === option.value
                        ? 'min-h-11 rounded-lg border border-primary bg-primary px-3 text-sm font-medium text-primary-foreground'
                        : 'min-h-11 rounded-lg border border-border bg-card px-3 text-sm font-medium text-muted-foreground hover:bg-muted'
                    }
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="logistics-demand-model">
                {targetType === 'ITEM_MODEL'
                  ? 'Modelo de item *'
                  : 'Modelo de case *'}
              </Label>
              <SearchableSelect
                id="logistics-demand-model"
                value={
                  targetType === 'ITEM_MODEL' ? itemModelId || null : caseModelId || null
                }
                onChange={(value, option) => {
                  if (targetType === 'ITEM_MODEL') {
                    setItemModelId(value ?? '');
                  } else {
                    setCaseModelId(value ?? '');
                  }
                  setSelectedModel(
                    option
                      ? ((option.meta as LogisticsCatalogModel | undefined) ?? null)
                      : null,
                  );
                }}
                placeholder={
                  targetType === 'ITEM_MODEL'
                    ? 'Buscar modelo de item...'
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
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-border/70 bg-muted/10 p-3 text-xs sm:grid-cols-4">
                <div>
                  <p className="text-muted-foreground">Estoque</p>
                  <p className="font-medium">{selectedModel.operationalStock}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Reservado</p>
                  <p className="font-medium">{selectedModel.reservedByOtherEvents}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Disponível</p>
                  <p className="font-medium">{selectedModel.availableForEvent}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Faltando</p>
                  <p
                    className={
                      liveShortage > 0
                        ? 'font-medium text-red-700'
                        : 'font-medium text-emerald-700'
                    }
                  >
                    {liveShortage}
                  </p>
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="logistics-demand-quantity">Quantidade *</Label>
              <Input
                id="logistics-demand-quantity"
                type="number"
                min="1"
                max="999"
                step="1"
                inputMode="numeric"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="logistics-demand-notes">Observações</Label>
              <Textarea
                id="logistics-demand-notes"
                rows={3}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Necessidade específica, acessórios, prioridade..."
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
                <PackagePlus className="size-4" />
              )}
              {submitting ? 'Adicionando...' : 'Adicionar demanda'}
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'logistics-kit-select': 'Kit',
        'logistics-kit-multiplier': 'Multiplicador',
      },
    });
    if (!kitId) {
      issues.push({
        fieldId: 'logistics-kit-select',
        message: 'Selecione um kit.',
      });
    }
    const numericMultiplier = Number(multiplier);
    if (
      !Number.isInteger(numericMultiplier) ||
      numericMultiplier < 1 ||
      numericMultiplier > 99
    ) {
      issues.push({
        fieldId: 'logistics-kit-multiplier',
        message: 'Informe um multiplicador inteiro entre 1 e 99.',
      });
    }
    setAttempted(true);
    if (validation.showIssues(issues, { form, title: 'Revise o kit' })) {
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
        `Kit aplicado ${numericMultiplier}x. As linhas foram criadas como demandas independentes.`,
      );
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível aplicar o kit',
      });
      if (!shown) setError(getErrorMessage(caught));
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
            <DialogTitle>Aplicar kit</DialogTitle>
            <DialogDescription>
              O kit será explodido em demandas independentes. Editar ou remover
              uma linha depois não altera a composição base do kit.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <DialogError message={error} />
            <div className="space-y-1.5">
              <Label htmlFor="logistics-kit-select">Kit *</Label>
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
                placeholder="Buscar kit por nome..."
                searchPlaceholder="Digite o nome do kit..."
                loadOptions={async (query) => {
                  const kits = await listLogisticsKits({
                    q: query || undefined,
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
              <div className="rounded-xl border border-border/70 bg-muted/10 p-3 text-xs">
                <p className="font-medium">{selectedKit.name}</p>
                <ul className="mt-2 space-y-1 text-muted-foreground">
                  {selectedKit.items.map((item) => (
                    <li key={item.id}>
                      {item.quantity}x{' '}
                      {item.itemModelName ?? item.caseModelName ?? 'Item'}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="logistics-kit-multiplier">
                Multiplicador do kit *
              </Label>
              <Input
                id="logistics-kit-multiplier"
                type="number"
                min="1"
                max="99"
                step="1"
                inputMode="numeric"
                value={multiplier}
                onChange={(event) => setMultiplier(event.target.value)}
                required
              />
              <p className="text-[11px] text-muted-foreground">
                Ex.: 2 gera o dobro de cada item do kit.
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
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <PackagePlus className="size-4" />
              )}
              {submitting ? 'Aplicando...' : 'Aplicar kit'}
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
        message: 'Selecione uma unidade disponível.',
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
      if (!shown) setError(getErrorMessage(caught));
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
            <DialogTitle>Alocar unidade</DialogTitle>
            <DialogDescription>
              {demand
                ? `${demand.itemModelName ?? demand.caseModelName} · ${
                    demand.allocatedCount
                  }/${demand.quantity} alocado(s)`
                : 'Selecione uma unidade compatível com a demanda.'}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <DialogError message={error} />
            <div className="space-y-1.5">
              <Label htmlFor="logistics-allocation-unit">
                Unidade disponível *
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
                    : 'Buscar patrimônio disponível...'
                }
                searchPlaceholder="Digite código, modelo, série ou localização..."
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
              <div className="rounded-xl border border-border/70 bg-muted/10 p-3 text-xs">
                <p className="font-medium">
                  {unit.code} · {unit.modelName}
                </p>
                <p className="mt-1 text-muted-foreground">
                  {unit.categoryName ?? 'Categoria não informada'}
                  {unit.serialNumber ? ` · Série ${unit.serialNumber}` : ''}
                  {unit.entityType === 'CASE' && unit.linkedAssetCount !== null
                    ? ` · ${unit.linkedAssetCount} patrimônio(s) no snapshot`
                    : ''}
                </p>
                {unit.warehouse ? (
                  <p className="mt-1 text-muted-foreground">
                    Armazém: {unit.warehouse.name} · {unit.warehouse.city}/
                    {unit.warehouse.state}
                  </p>
                ) : null}
              </div>
            ) : null}

            {incomplete ? (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <div className="flex gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <p className="font-medium">Case incompleto</p>
                    <p className="mt-1 text-xs leading-5">
                      Este case não possui todos os patrimônios esperados. A
                      reserva do snapshot será feita apenas com os itens presentes.
                    </p>
                  </div>
                </div>
                <label className="flex cursor-pointer items-start gap-2 text-xs">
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
            <Button
              type="submit"
              disabled={
                submitting || !unit || (incomplete && !allowIncomplete)
              }
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              {submitting ? 'Alocando...' : 'Confirmar alocação'}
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
      if (!shown) setError(getErrorMessage(caught));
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
            <DialogTitle>Janela logística</DialogTitle>
            <DialogDescription>
              Defina quando o equipamento sai e retorna ao armazém. A reserva
              física usa este período com intervalo semiaberto.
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
            <p className="rounded-lg border border-border/70 bg-muted/20 p-3 text-xs leading-5 text-muted-foreground">
              Limpar a janela é bloqueado enquanto houver alocações ativas.
              Alterar a janela atualiza todas as reservas ativas do evento na mesma
              transação.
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
              {submitting ? 'Salvando...' : 'Salvar janela'}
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
  const [quantity, setQuantity] = useState('1');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !demand) return;
    setQuantity(String(demand.quantity));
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
      numericQuantity < 1 ||
      numericQuantity > 999
    ) {
      issues.push({
        fieldId: 'logistics-demand-edit-quantity',
        message: 'Informe uma quantidade inteira entre 1 e 999.',
      });
    }
    if (numericQuantity < demand.allocatedCount) {
      issues.push({
        fieldId: 'logistics-demand-edit-quantity',
        message: `A demanda já possui ${demand.allocatedCount} unidade(s) alocada(s).`,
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
      if (!shown) setError(getErrorMessage(caught));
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
            <DialogTitle>Editar demanda</DialogTitle>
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
                min={Math.max(1, demand?.allocatedCount ?? 1)}
                max="999"
                step="1"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                required
              />
              {demand && demand.allocatedCount > 0 ? (
                <p className="text-[11px] text-muted-foreground">
                  Já alocadas: {demand.allocatedCount}. A quantidade não pode ficar
                  abaixo desse valor.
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
              {submitting ? 'Salvando...' : 'Salvar demanda'}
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
      if (!shown) setError(getErrorMessage(caught));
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
            <DialogTitle>Registrar avaria</DialogTitle>
            <DialogDescription>
              {allocation
                ? `${allocation.entityCode} · ${allocation.modelName}`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <DialogError message={error} />
            <div className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <p>
                A unidade será devolvida como avariada e o equipamento do Armazém
                será marcado como <strong>AVARIADO</strong>.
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
              {submitting ? 'Registrando...' : 'Registrar avaria'}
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
  const [damaged, setDamaged] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDamaged({});
    setNotes({});
    setError(null);
  }, [open, allocation?.id]);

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
      if (!shown) setError(getErrorMessage(caught));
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
            <DialogTitle>Check-in / conferência de retorno</DialogTitle>
            <DialogDescription>
              {allocation
                ? `${allocation.entityCode} · ${allocation.modelName}`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <DialogError message={error} />
            <div className="flex gap-2 rounded-xl border border-border/70 bg-muted/10 p-3 text-xs text-muted-foreground">
              <CalendarClock className="mt-0.5 size-4 shrink-0" />
              <p>
                Retirado em{' '}
                {formatDateTime(allocation?.checkedOutAt ?? null)}. Confira os
                itens abaixo antes de confirmar o retorno.
              </p>
            </div>

            {allocation?.entityType === 'CASE' ? (
              allocation.children.length === 0 ? (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  O case foi alocado sem patrimônios no snapshot.
                </p>
              ) : (
                <div className="space-y-3">
                  {allocation.children.map((child) => (
                    <div
                      key={child.id}
                      className="rounded-xl border border-border/70 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-semibold">
                            {child.entityCode}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                            {child.modelName}
                          </p>
                        </div>
                        <LogisticsAllocationStatusBadge status={child.status} />
                      </div>
                      {child.status === 'RETIRADO' ? (
                        <div className="mt-3 space-y-2">
                          <label className="flex cursor-pointer items-center gap-2 text-xs">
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
                        <p className="mt-2 text-[11px] text-red-700">
                          Avaria já registrada: {child.damageNotes ?? 'sem descrição'}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )
            ) : (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                Confirma a devolução limpa deste patrimônio ao armazém?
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
              {submitting ? 'Concluindo...' : 'Confirmar check-in'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}


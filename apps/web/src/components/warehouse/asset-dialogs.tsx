import { useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  WarehouseAssetDetail,
  WarehouseItemModel,
  WarehouseLocation,
  WarehouseStatus,
} from '@portalone/shared';
import {
  ExternalLink,
  History,
  Loader2,
  Lock,
  Save,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCanDeleteRecords } from '@/auth/use-permission';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { DatePicker } from '@/components/ui/date-picker';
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
import { useFormValidation } from '@/hooks/use-form-validation';
import { collectFormIssues } from '@/lib/form-validation';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import {
  changeWarehouseAssetStatus,
  createWarehouseAssetsBatch,
  deleteWarehouseAsset,
  getWarehouseAsset,
  listWarehouseItemModels,
  listWarehouses,
  updateWarehouseAsset,
} from '@/lib/resources';
import { cn } from '@/lib/utils';
import { CategoryPill, PhysicalWarehouseChip } from './studio-primitives';
import {
  STATUS_LABELS,
  WarehouseModelImage,
  WarehouseStatusBadge,
} from './warehouse-common';
import { WarehouseQrCode } from './warehouse-qr-code';
import {
  itemModelOption,
  renderItemModelOption,
  renderWarehouseLocationOption,
  warehouseLocationOption,
} from './warehouse-search-options';

const STATUS_OPTIONS: WarehouseStatus[] = [
  'DISPONIVEL',
  'MANUTENCAO',
  'AVARIADO',
  'BAIXADO',
];

export type LockedItemModelSummary = Pick<
  WarehouseItemModel,
  | 'id'
  | 'name'
  | 'brand'
  | 'modelCode'
  | 'categoryName'
  | 'categoryPrefix'
  | 'categoryColor'
  | 'equipmentMode'
  | 'thumbPath'
>;

export function WarehouseAssetCreateDialog({
  open,
  onOpenChange,
  lockedItemModel = null,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouses?: WarehouseLocation[];
  lockedItemModel?: LockedItemModelSummary | null;
  onSaved: (message: string) => void;
}) {
  const validation = useFormValidation();
  const { showValidationAlert } = useValidationAlert();
  const [itemModelId, setItemModelId] = useState(lockedItemModel?.id ?? '');
  const [warehouseId, setWarehouseId] = useState('');
  const [selectedWarehouseOption, setSelectedWarehouseOption] =
    useState<SearchableSelectOption | null>(null);
  const [quantity, setQuantity] = useState('1');
  const [manualCode, setManualCode] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [acquiredAt, setAcquiredAt] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setItemModelId(lockedItemModel?.id ?? '');
    setWarehouseId('');
    setSelectedWarehouseOption(null);
    setQuantity('1');
    setManualCode('');
    setSerialNumber('');
    setAcquiredAt('');
    setLocationLabel('');
    setNotes('');
    setAttempted(false);
    setError(null);
  }, [open, lockedItemModel?.id]);

  const effectiveItemModelId = lockedItemModel?.id ?? itemModelId;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'warehouse-asset-model-select': 'Modelo de equipamento',
        'warehouse-asset-quantity': 'Quantidade',
        'warehouse-asset-code': 'Código',
      },
    });
    if (!effectiveItemModelId) {
      issues.push({
        fieldId: 'warehouse-asset-model-select',
        message: 'Selecione o modelo de equipamento.',
      });
    }
    const numericQuantity = Number(quantity);
    if (
      !Number.isInteger(numericQuantity) ||
      numericQuantity < 1 ||
      numericQuantity > 200
    ) {
      issues.push({
        fieldId: 'warehouse-asset-quantity',
        message: 'Informe uma quantidade inteira entre 1 e 200.',
      });
    }
    const trimmedCode = manualCode.trim();
    if (numericQuantity === 1 && trimmedCode && !/^\d+$/.test(trimmedCode)) {
      issues.push({
        fieldId: 'warehouse-asset-code',
        message: 'O código deve conter apenas números (ex.: 00001).',
      });
    }
    setAttempted(true);
    if (
      validation.showIssues(issues, {
        form,
        title: 'Revise o novo equipamento',
      })
    ) {
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const assets = await createWarehouseAssetsBatch({
        itemModelId: effectiveItemModelId,
        quantity: numericQuantity,
        ...(numericQuantity === 1 && trimmedCode ? { code: trimmedCode } : {}),
        warehouseId: warehouseId || null,
        acquiredAt: acquiredAt || null,
        serialNumbers:
          numericQuantity === 1 && serialNumber.trim()
            ? [serialNumber.trim()]
            : undefined,
        locationLabel: locationLabel.trim() || null,
        notes: notes.trim() || null,
      });
      onSaved(
        assets.length === 1
          ? `Equipamento ${assets[0]?.assetCode ?? ''} criado.`
          : `${assets.length} equipamentos criados em lote.`,
      );
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível criar o equipamento',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Não foi possível criar o equipamento',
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
            <DialogTitle>Novo equipamento / lote</DialogTitle>
            <DialogDescription>
              Gera etiquetas com código numérico sequencial único do Armazém
              para modelos de equipamento (Individual ou Em Case).
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}
            {lockedItemModel ? (
              <div
                data-locked-item-model={lockedItemModel.id}
                className="flex items-center gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/50 p-3.5"
              >
                <WarehouseModelImage
                  path={lockedItemModel.thumbPath}
                  alt={lockedItemModel.name}
                  className="size-12 rounded-xl"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-800">
                      <Lock className="size-3" />
                      Modelo selecionado
                    </span>
                    <CategoryPill
                      name={lockedItemModel.categoryName}
                      prefix={lockedItemModel.categoryPrefix}
                      color={lockedItemModel.categoryColor}
                    />
                    <Badge
                      variant={
                        lockedItemModel.equipmentMode === 'EM_CASE'
                          ? 'warning'
                          : 'secondary'
                      }
                      className="text-[10px]"
                    >
                      {lockedItemModel.equipmentMode === 'EM_CASE'
                        ? 'Em Case'
                        : 'Individual'}
                    </Badge>
                  </div>
                  <p className="truncate text-sm font-bold text-zinc-900">
                    {lockedItemModel.name}
                  </p>
                  <p className="sv-stencil text-[11px] text-zinc-500">
                    Numeração automática: 00001+ (sequência única do Armazém)
                    {lockedItemModel.brand ? ` · ${lockedItemModel.brand}` : ''}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-asset-model-select">
                  Modelo de equipamento *
                </Label>
                <SearchableSelect
                  id="warehouse-asset-model-select"
                  value={itemModelId || null}
                  onChange={(value) => setItemModelId(value ?? '')}
                  placeholder="Buscar equipamento por nome, marca ou código (ex.: 1 ou 00001)..."
                  searchPlaceholder="Digite nome, marca, código (ex.: 1 ou 00001) ou categoria..."
                  loadOptions={async (query) => {
                    const models = await listWarehouseItemModels({
                      q: query || undefined,
                      isActive: 'true',
                      itemKind: 'EQUIPAMENTO',
                      trackByAsset: true,
                      limit: 30,
                    });
                    return {
                      options: models.map(itemModelOption),
                      hasMore: models.length >= 30,
                    };
                  }}
                  renderOption={renderItemModelOption}
                  emptyMessage="Nenhum equipamento com código individual encontrado."
                  aria-label="Modelo de equipamento"
                  invalid={attempted && !itemModelId}
                  required
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="warehouse-asset-warehouse-select">
                Armazém físico
              </Label>
              <SearchableSelect
                id="warehouse-asset-warehouse-select"
                value={warehouseId || null}
                selectedOption={selectedWarehouseOption}
                onChange={(value, option) => {
                  setWarehouseId(value ?? '');
                  setSelectedWarehouseOption(option);
                }}
                loadOptions={async (query) => {
                  const items = await listWarehouses({
                    q: query || undefined,
                    isActive: 'true',
                    limit: 30,
                  });
                  return {
                    options: items.map(warehouseLocationOption),
                    hasMore: items.length >= 30,
                  };
                }}
                renderOption={renderWarehouseLocationOption}
                placeholder="Sem armazém definido"
                searchPlaceholder="Buscar armazém por nome ou cidade..."
                allowClear
                clearAriaLabel="Limpar armazém selecionado"
                emptyMessage="Nenhum armazém ativo cadastrado."
                aria-label="Armazém do equipamento"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-asset-quantity">Quantidade *</Label>
                <Input
                  id="warehouse-asset-quantity"
                  type="number"
                  min="1"
                  max="200"
                  step="1"
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  required
                />
                <p className="text-[11px] text-muted-foreground">
                  Até 200 unidades em uma operação.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-asset-acquired">
                  Data de aquisição
                </Label>
                <DatePicker
                  id="warehouse-asset-acquired"
                  value={acquiredAt}
                  onChange={setAcquiredAt}
                  placeholder="Selecione a data"
                />
              </div>
            </div>

            {Number(quantity) === 1 ? (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="warehouse-asset-code">
                    Código (opcional)
                  </Label>
                  <Input
                    id="warehouse-asset-code"
                    value={manualCode}
                    onChange={(event) => setManualCode(event.target.value)}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="Ex.: 00001 ou 1"
                    maxLength={20}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Somente números. Deixe em branco para gerar automaticamente
                    pela sequência única do Armazém.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="warehouse-asset-serial">
                    Número de série
                  </Label>
                  <Input
                    id="warehouse-asset-serial"
                    value={serialNumber}
                    onChange={(event) => setSerialNumber(event.target.value)}
                    maxLength={200}
                  />
                </div>
              </>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="warehouse-asset-location">
                Localização interna
              </Label>
              <Input
                id="warehouse-asset-location"
                value={locationLabel}
                onChange={(event) => setLocationLabel(event.target.value)}
                placeholder="Ex.: Prateleira A3 / Corredor 2"
                maxLength={200}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="warehouse-asset-notes">Observações</Label>
              <Textarea
                id="warehouse-asset-notes"
                rows={2}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={3000}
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
              {submitting ? 'Criando...' : 'Criar equipamento'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function WarehouseAssetDetailDialog({
  assetId,
  open,
  onOpenChange,
  canManage,
  onSaved,
  onDeleted,
  onOpenCase,
  initialFocusSection = null,
  hideOpenModelLink = false,
}: {
  assetId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouses?: WarehouseLocation[];
  canManage: boolean;
  onSaved: (message: string) => void;
  onDeleted?: (message: string) => void;
  onOpenCase?: (caseId: string) => void;
  initialFocusSection?: 'qr' | null;
  hideOpenModelLink?: boolean;
}) {
  const canDeleteRecords = useCanDeleteRecords();
  const validation = useFormValidation();
  const { showValidationAlert } = useValidationAlert();
  const qrSectionRef = useRef<HTMLDivElement | null>(null);
  const [asset, setAsset] = useState<WarehouseAssetDetail | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warehouseId, setWarehouseId] = useState('');
  const [selectedWarehouseOption, setSelectedWarehouseOption] =
    useState<SearchableSelectOption | null>(null);
  const [code, setCode] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [acquiredAt, setAcquiredAt] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [nextStatus, setNextStatus] = useState<WarehouseStatus>('DISPONIVEL');
  const [reason, setReason] = useState('');
  const [statusBusy, setStatusBusy] = useState(false);

  async function load() {
    if (!assetId) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await getWarehouseAsset(assetId);
      setAsset(detail);
      setWarehouseId(detail.warehouseId ?? '');
      setSelectedWarehouseOption(
        detail.warehouse
          ? {
              value: detail.warehouse.id,
              label: detail.warehouse.isActive
                ? detail.warehouse.name
                : `${detail.warehouse.name} (arquivado)`,
              meta: detail.warehouse,
            }
          : null,
      );
      setCode(detail.assetCode);
      setSerialNumber(detail.serialNumber ?? '');
      setAcquiredAt(detail.acquiredAt ?? '');
      setLocationLabel(detail.locationLabel ?? '');
      setNotes(detail.notes ?? '');
      setNextStatus(detail.status);
      setReason('');
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open && assetId) void load();
    if (!open) {
      setAsset(null);
      setDeleteOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, assetId]);

  useEffect(() => {
    if (!open || !asset || initialFocusSection !== 'qr') return;
    const timer = window.setTimeout(() => {
      qrSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 100);
    return () => window.clearTimeout(timer);
  }, [open, asset, initialFocusSection]);

  const terminal = asset?.status === 'BAIXADO';

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!asset || !canManage || terminal) return;
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: { 'warehouse-asset-code-edit': 'Código' },
    });
    if (
      validation.showIssues(issues, {
        form,
        title: 'Revise os dados do equipamento',
      })
    ) {
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const updated = await updateWarehouseAsset(asset.id, {
        code: code.trim(),
        warehouseId: warehouseId || null,
        serialNumber: serialNumber.trim() || null,
        acquiredAt: acquiredAt || null,
        locationLabel: locationLabel.trim() || null,
        notes: notes.trim() || null,
      });
      setAsset(updated);
      setCode(updated.assetCode);
      onSaved('Equipamento atualizado.');
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível salvar o equipamento',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Não foi possível salvar o equipamento',
          messages: [message],
          tone: 'error',
        });
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!asset || !canManage) return;
    const form = event.currentTarget;
    const issues = [];
    if (nextStatus === asset.status) {
      issues.push({
        message: 'Selecione um novo status diferente do status atual.',
      });
    }
    if (
      (nextStatus === 'MANUTENCAO' ||
        nextStatus === 'AVARIADO' ||
        nextStatus === 'BAIXADO') &&
      !reason.trim()
    ) {
      issues.push({
        fieldId: 'warehouse-asset-reason',
        message: 'Informe o motivo da alteração de status.',
      });
    }
    if (
      validation.showIssues(issues, {
        form,
        title: 'Revise a alteração de status',
      })
    ) {
      return;
    }

    setStatusBusy(true);
    setError(null);
    try {
      const updated = await changeWarehouseAssetStatus(asset.id, {
        status: nextStatus,
        reason: reason.trim() || null,
      });
      setAsset(updated);
      setReason('');
      onSaved(`Status alterado para ${STATUS_LABELS[nextStatus]}.`);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível alterar o status',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Não foi possível alterar o status do equipamento',
          messages: [message],
          tone: 'error',
        });
      }
    } finally {
      setStatusBusy(false);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <span className="sv-stencil">
              {asset?.assetCode ?? 'Equipamento'}
            </span>
            {asset ? <WarehouseStatusBadge status={asset.status} /> : null}
            {asset ? (
              <Badge
                variant={
                  asset.itemModelEquipmentMode === 'EM_CASE'
                    ? 'warning'
                    : 'outline'
                }
                className="text-[10px]"
              >
                {asset.itemModelEquipmentMode === 'EM_CASE'
                  ? 'Em Case'
                  : 'Individual'}
              </Badge>
            ) : null}
            {asset ? (
              <CategoryPill
                name={asset.categoryName}
                prefix={asset.categoryPrefix}
                color={asset.categoryColor}
              />
            ) : null}
          </DialogTitle>
          <DialogDescription>
            {asset
              ? `${asset.itemModelName} · ${
                  asset.caseCode ? `Vinculado ao case ${asset.caseCode}` : 'Avulso no armazém'
                }`
              : 'Carregando equipamento...'}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {loading ? (
            <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Carregando...
            </div>
          ) : error && !asset ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          ) : asset ? (
            <>
              {error ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              ) : null}

              <div className="flex flex-wrap items-start gap-3 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5">
                <WarehouseModelImage
                  path={asset.thumbPath}
                  alt={asset.itemModelName}
                  className="size-16 rounded-xl"
                />
                <div className="min-w-0 flex-1 space-y-1.5 text-xs text-zinc-600">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-zinc-900">
                      {asset.itemModelName}
                    </p>
                    {!hideOpenModelLink ? (
                      <Link
                        to={`/armazem/modelos/${asset.itemModelId}`}
                        onClick={() => onOpenChange(false)}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 transition-colors hover:bg-amber-50"
                      >
                        <ExternalLink className="size-3" />
                        Abrir modelo
                      </Link>
                    ) : null}
                  </div>
                  <PhysicalWarehouseChip
                    warehouse={asset.warehouse}
                    locationLabel={asset.locationLabel}
                  />
                  {asset.warehouse && asset.warehouse.contacts.length > 0 ? (
                    <p className="text-[11px] text-zinc-500">
                      Contatos do armazém:{' '}
                      {asset.warehouse.contacts
                        .map((contact) => contact.name)
                        .join(', ')}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                    <span>Criado em {formatDateTime(asset.createdAt)}</span>
                    {asset.caseId && asset.caseCode ? (
                      onOpenCase ? (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenChange(false);
                            onOpenCase(asset.caseId!);
                          }}
                          className="sv-stencil rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          Case {asset.caseCode}
                        </button>
                      ) : (
                        <span className="sv-stencil font-semibold text-amber-800">
                          Case {asset.caseCode}
                        </span>
                      )
                    ) : null}
                  </div>
                </div>
              </div>

              <div
                ref={qrSectionRef}
                id="warehouse-asset-qr-section"
                className={cn(
                  initialFocusSection === 'qr' &&
                    'rounded-2xl ring-2 ring-amber-400/60 ring-offset-2',
                )}
              >
                <WarehouseQrCode
                  code={asset.assetCode}
                  modelName={asset.itemModelName}
                />
              </div>

              <form
                onSubmit={handleSave}
                noValidate
                className="space-y-3 rounded-2xl border border-border/70 p-3.5"
              >
                <p className="text-sm font-semibold">Dados cadastrais</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="warehouse-asset-code-edit">Código *</Label>
                    <Input
                      id="warehouse-asset-code-edit"
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                      disabled={!canManage || terminal}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder="Ex.: 00001 ou 1"
                      maxLength={20}
                      required
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Somente números, único entre Cases, Equipamentos e Kits.
                    </p>
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="warehouse-asset-warehouse-edit">
                      Armazém físico
                    </Label>
                    <SearchableSelect
                      id="warehouse-asset-warehouse-edit"
                      value={warehouseId || null}
                      selectedOption={selectedWarehouseOption}
                      onChange={(value, option) => {
                        setWarehouseId(value ?? '');
                        setSelectedWarehouseOption(option);
                      }}
                      loadOptions={async (query) => {
                        const items = await listWarehouses({
                          q: query || undefined,
                          isActive: 'true',
                          limit: 30,
                        });
                        const options = items.map(warehouseLocationOption);
                        if (
                          asset.warehouse &&
                          !asset.warehouse.isActive &&
                          !options.some((o) => o.value === asset.warehouse!.id)
                        ) {
                          options.unshift({
                            ...warehouseLocationOption(asset.warehouse),
                            label: `${asset.warehouse.name} (arquivado)`,
                          });
                        }
                        return {
                          options,
                          hasMore: items.length >= 30,
                        };
                      }}
                      renderOption={renderWarehouseLocationOption}
                      placeholder="Sem armazém definido"
                      searchPlaceholder="Buscar armazém por nome ou cidade..."
                      allowClear
                      clearAriaLabel="Limpar armazém selecionado"
                      emptyMessage="Nenhum armazém ativo cadastrado."
                      aria-label="Armazém do equipamento"
                      disabled={!canManage || terminal}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="warehouse-asset-serial-edit">
                      Número de série
                    </Label>
                    <Input
                      id="warehouse-asset-serial-edit"
                      value={serialNumber}
                      onChange={(event) => setSerialNumber(event.target.value)}
                      disabled={!canManage || terminal}
                      maxLength={200}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="warehouse-asset-acquired-edit">
                      Data de aquisição
                    </Label>
                    <DatePicker
                      id="warehouse-asset-acquired-edit"
                      value={acquiredAt}
                      onChange={setAcquiredAt}
                      disabled={!canManage || terminal}
                      placeholder="Selecione a data"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="warehouse-asset-location-edit">
                      Localização interna
                    </Label>
                    <Input
                      id="warehouse-asset-location-edit"
                      value={locationLabel}
                      onChange={(event) => setLocationLabel(event.target.value)}
                      disabled={!canManage || terminal}
                      placeholder="Prateleira, corredor ou setor..."
                      maxLength={200}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="warehouse-asset-notes-edit">
                      Observações
                    </Label>
                    <Textarea
                      id="warehouse-asset-notes-edit"
                      rows={2}
                      value={notes}
                      onChange={(event) => setNotes(event.target.value)}
                      disabled={!canManage || terminal}
                      maxLength={3000}
                    />
                  </div>
                </div>
                {canManage && !terminal ? (
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" disabled={saving}>
                      {saving ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Save className="size-4" />
                      )}
                      Salvar dados
                    </Button>
                  </div>
                ) : null}
              </form>

              <form
                onSubmit={handleStatus}
                noValidate
                className="space-y-3 rounded-2xl border border-border/70 p-3.5"
              >
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldAlert className="size-4 text-amber-600" />
                  Alterar status operacional
                </p>
                {terminal ? (
                  <p className="text-xs text-muted-foreground">
                    Equipamento baixado. O histórico permanece imutável para
                    auditoria.
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {STATUS_OPTIONS.map((statusOption) => {
                        const active = nextStatus === statusOption;
                        return (
                          <button
                            key={statusOption}
                            type="button"
                            disabled={!canManage || statusBusy}
                            aria-pressed={active}
                            onClick={() => setNextStatus(statusOption)}
                            className={cn(
                              'min-h-10 rounded-xl border px-3 py-2 text-xs font-semibold transition-all',
                              active
                                ? 'border-amber-400 bg-amber-50 text-amber-950 ring-1 ring-amber-300/60'
                                : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                            )}
                          >
                            {STATUS_LABELS[statusOption]}
                          </button>
                        );
                      })}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                      <div className="space-y-1.5">
                        <Label htmlFor="warehouse-asset-reason">
                          Motivo {nextStatus !== 'DISPONIVEL' ? '*' : ''}
                        </Label>
                        <Input
                          id="warehouse-asset-reason"
                          value={reason}
                          onChange={(event) => setReason(event.target.value)}
                          disabled={!canManage || statusBusy}
                          placeholder="Descreva o motivo da manutenção, avaria ou baixa..."
                          maxLength={2000}
                        />
                      </div>
                      {canManage ? (
                        <Button type="submit" size="sm" disabled={statusBusy}>
                          {statusBusy ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : null}
                          Aplicar status
                        </Button>
                      ) : null}
                    </div>
                  </>
                )}
              </form>

              <section className="space-y-2 rounded-2xl border border-border/70 p-3.5">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <History className="size-4 text-zinc-500" />
                  Histórico imutável
                </p>
                {asset.history.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Nenhum histórico registrado.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {asset.history.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-xl border border-border/60 bg-[#faf9f6] p-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className="sv-stencil">
                            #{entry.seq}
                          </Badge>
                          <span className="font-semibold">{entry.action}</span>
                          {entry.relatedEventCode ? (
                            <Badge variant="muted" className="sv-stencil">
                              {entry.relatedEventCode}
                            </Badge>
                          ) : null}
                          {entry.fromStatus || entry.toStatus ? (
                            <span className="text-muted-foreground">
                              {entry.fromStatus ?? '—'} →{' '}
                              {entry.toStatus ?? '—'}
                            </span>
                          ) : null}
                          <span className="ml-auto text-muted-foreground">
                            {formatDateTime(entry.createdAt)}
                          </span>
                        </div>
                        {entry.notes ? (
                          <p className="mt-1 text-muted-foreground">
                            {entry.notes}
                          </p>
                        ) : null}
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {entry.actor?.name ?? 'Sistema'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : null}
        </DialogBody>
        <DialogFooter>
          {canDeleteRecords && asset ? (
            <Button
              type="button"
              variant="outline"
              className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 sm:mr-auto"
              data-delete-record-button="true"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="size-4" />
              Excluir equipamento
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <ConfirmDeleteDialog
      open={deleteOpen && Boolean(asset)}
      onOpenChange={setDeleteOpen}
      entityLabel="equipamento"
      itemName={asset?.itemModelName ?? 'Equipamento'}
      itemCode={asset?.assetCode ?? null}
      itemDetails={
        asset?.serialNumber ? `S/N ${asset.serialNumber}` : undefined
      }
      onConfirm={async () => {
        if (!asset) return;
        const code = asset.assetCode;
        await deleteWarehouseAsset(asset.id);
        onOpenChange(false);
        (onDeleted ?? onSaved)(`Equipamento ${code} excluído permanentemente.`);
      }}
    />
    </>
  );
}

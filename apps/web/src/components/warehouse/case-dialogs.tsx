import { useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  WarehouseCaseDetail,
  WarehouseCaseModel,
  WarehouseStatus,
} from '@portalone/shared';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Cpu,
  History,
  Link2,
  Loader2,
  Save,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useCanDeleteRecords } from '@/auth/use-permission';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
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
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Textarea } from '@/components/ui/textarea';
import { useFormValidation } from '@/hooks/use-form-validation';
import { collectFormIssues } from '@/lib/form-validation';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  changeWarehouseCaseStatus,
  createWarehouseCasesBatch,
  deleteWarehouseCase,
  deleteWarehouseCaseQuantityItem,
  getWarehouseCase,
  linkWarehouseCaseAssets,
  listWarehouseCaseAvailableAssets,
  listWarehouseCaseModels,
  listWarehouseItemModels,
  setWarehouseCaseQuantityItem,
  unlinkWarehouseCaseAsset,
  updateWarehouseCase,
} from '@/lib/resources';
import { cn } from '@/lib/utils';
import {
  CategoryPill,
  PhysicalWarehouseChip,
} from './studio-primitives';
import {
  ActiveWarehouseUnitNotice,
  STATUS_LABELS,
  WarehouseIntegrityBadge,
  WarehouseModelImage,
  WarehouseStatusBadge,
  caseItemSummary,
} from './warehouse-common';
import { WarehouseQrCode } from './warehouse-qr-code';
import {
  assetOption,
  caseModelOption,
  itemModelOption,
  renderAssetOption,
  renderCaseModelOption,
  renderItemModelOption,
} from './warehouse-search-options';
import { useWarehouseActiveUnit } from './warehouse-unit-gate';

const STATUS_OPTIONS: WarehouseStatus[] = [
  'DISPONIVEL',
  'MANUTENCAO',
  'AVARIADO',
  'BAIXADO',
];

export function WarehouseCaseCreateDialog({
  open,
  onOpenChange,
  onSaved,
  lockedCaseModel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (message: string) => void;
  lockedCaseModel?: WarehouseCaseModel | null;
}) {
  const activeUnit = useWarehouseActiveUnit();
  const validation = useFormValidation();
  const { showValidationAlert } = useValidationAlert();
  const [caseModelId, setCaseModelId] = useState('');
  const [selectedCaseModel, setSelectedCaseModel] =
    useState<WarehouseCaseModel | null>(null);
  const [nickname, setNickname] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [manualCode, setManualCode] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCaseModelId(lockedCaseModel?.id ?? '');
    setSelectedCaseModel(lockedCaseModel ?? null);
    setNickname('');
    setQuantity('1');
    setManualCode('');
    setLocationLabel('');
    setNotes('');
    setAttempted(false);
    setError(null);
  }, [open, lockedCaseModel]);

  const equipmentLines = selectedCaseModel?.items ?? [];
  const numericRequestedQuantity = Number(quantity);
  const maxCreatableCases = selectedCaseModel?.maxCreatableCases ?? null;
  const exceedsCapacity =
    maxCreatableCases !== null &&
    Number.isInteger(numericRequestedQuantity) &&
    numericRequestedQuantity > maxCreatableCases;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'warehouse-case-model-select': 'Modelo de case',
        'warehouse-case-quantity': 'Quantidade',
        'warehouse-case-code': 'Código',
      },
    });
    if (!caseModelId) {
      issues.push({
        fieldId: 'warehouse-case-model-select',
        message: 'Selecione o modelo de case.',
      });
    }
    const numericQuantity = Number(quantity);
    if (
      !Number.isInteger(numericQuantity) ||
      numericQuantity < 1 ||
      numericQuantity > 50
    ) {
      issues.push({
        fieldId: 'warehouse-case-quantity',
        message: 'Informe uma quantidade inteira entre 1 e 50.',
      });
    }
    const trimmedCode = manualCode.trim();
    if (numericQuantity === 1 && trimmedCode && !/^\d+$/.test(trimmedCode)) {
      issues.push({
        fieldId: 'warehouse-case-code',
        message: 'O código deve conter apenas números (ex.: 00001).',
      });
    }
    setAttempted(true);
    if (
      validation.showIssues(issues, {
        form,
        title: 'Revise o novo case',
      })
    ) {
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await createWarehouseCasesBatch({
        caseModelId,
        quantity: numericQuantity,
        ...(numericQuantity === 1 && trimmedCode ? { code: trimmedCode } : {}),
        warehouseId: activeUnit.id,
        nickname: nickname.trim() || null,
        locationLabel: locationLabel.trim() || null,
        notes: notes.trim() || null,
      });
      onSaved(
        created.length === 1
          ? `Case ${created[0]?.caseCode ?? ''} criado.`
          : `${created.length} cases criados em lote.`,
      );
      onOpenChange(false);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível criar o case',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Capacidade insuficiente para criar case(s)',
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
            <DialogTitle>Novo case físico / lote</DialogTitle>
            <DialogDescription>
              Cases físicos recebem código numérico único do Armazém e vinculam
              automaticamente equipamentos livres já cadastrados conforme a
              receita do modelo.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}

            {lockedCaseModel ? (
              <div className="flex items-center gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/50 p-3">
                <WarehouseModelImage
                  path={lockedCaseModel.thumbPath}
                  alt={lockedCaseModel.name}
                  className="size-12 rounded-xl"
                  icon="case"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                    Modelo de case
                  </p>
                  <p className="truncate text-sm font-bold text-zinc-900">
                    {lockedCaseModel.name}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <CategoryPill
                      name={lockedCaseModel.categoryName}
                      prefix={lockedCaseModel.categoryPrefix}
                      color={lockedCaseModel.categoryColor}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-case-model-select">
                  Modelo de case *
                </Label>
                <SearchableSelect
                  id="warehouse-case-model-select"
                  value={caseModelId || null}
                  onChange={(value, option) => {
                    setCaseModelId(value ?? '');
                    setSelectedCaseModel(
                      option
                        ? ((option.meta as WarehouseCaseModel | undefined) ??
                            null)
                        : null,
                    );
                  }}
                  placeholder="Buscar modelo de case por nome ou categoria..."
                  searchPlaceholder="Digite nome ou categoria do case..."
                  loadOptions={async (query) => {
                    const models = await listWarehouseCaseModels({
                      q: query || undefined,
                      isActive: 'true',
                      limit: 30,
                    });
                    return {
                      options: models.map(caseModelOption),
                      hasMore: models.length >= 30,
                    };
                  }}
                  renderOption={renderCaseModelOption}
                  aria-label="Modelo de case"
                  invalid={attempted && !caseModelId}
                  required
                />
              </div>
            )}

            {selectedCaseModel ? (
              <div className="space-y-2 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-zinc-900">
                    Receita do modelo
                  </p>
                </div>
                {selectedCaseModel.items.length === 0 ? (
                  <p className="text-zinc-500">
                    Sem receita definida: o case nascerá incompleto.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {equipmentLines.length > 0 ? (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 font-medium text-zinc-700">
                            <Cpu className="size-3.5 text-amber-600" />
                            Equipamentos livres:
                          </span>
                          {equipmentLines.map((item) => {
                            const freeUnits = Math.min(
                              item.remainingEquipmentCapacity,
                              item.unlinkedAvailableAssets,
                            );
                            return (
                              <span
                                key={item.id}
                                className="rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-800"
                              >
                                <strong className="sv-stencil">
                                  {freeUnits}x
                                </strong>{' '}
                                {item.itemModelName} ({item.expectedQuantity}{' '}
                                por case)
                              </span>
                            );
                          })}
                        </div>
                        <div
                          className={cn(
                            'flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-medium',
                            maxCreatableCases === 0 || exceedsCapacity
                              ? 'border-amber-300 bg-amber-50/90 text-amber-950'
                              : 'border-emerald-200 bg-emerald-50/75 text-emerald-950',
                          )}
                        >
                          {maxCreatableCases === 0 || exceedsCapacity ? (
                            <AlertTriangle className="size-3.5 shrink-0 text-amber-600" />
                          ) : (
                            <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
                          )}
                          <span>
                            Máximo que podem ser criados agora:{' '}
                            <strong className="sv-stencil">
                              {maxCreatableCases ?? 0} case(s)
                            </strong>
                            {maxCreatableCases === 0
                              ? ' — cadastre mais equipamentos Em Case no armazém primeiro.'
                              : ' (vinculando equipamentos físicos reais disponíveis).'}
                          </span>
                        </div>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label>Unidade do case</Label>
              <ActiveWarehouseUnitNotice hint="O case será cadastrado nesta unidade ativa do Armazém." />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-case-quantity">Quantidade *</Label>
                <Input
                  id="warehouse-case-quantity"
                  type="number"
                  min="1"
                  max="50"
                  step="1"
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-case-nickname">
                  Apelido operacional
                </Label>
                <Input
                  id="warehouse-case-nickname"
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                  placeholder="Ex.: PA Principal Lado A"
                  maxLength={160}
                />
              </div>
            </div>

            {Number(quantity) === 1 ? (
              <div className="space-y-1.5">
                <Label htmlFor="warehouse-case-code">Código (opcional)</Label>
                <Input
                  id="warehouse-case-code"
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
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="warehouse-case-location">
                Localização interna
              </Label>
              <Input
                id="warehouse-case-location"
                value={locationLabel}
                onChange={(event) => setLocationLabel(event.target.value)}
                placeholder="Ex.: Corredor B / Doca 1"
                maxLength={200}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="warehouse-case-notes">Observações</Label>
              <Textarea
                id="warehouse-case-notes"
                rows={2}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={3000}
              />
            </div>

            <div className="rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3 text-xs leading-5 text-zinc-600">
              Os cases são montados exclusivamente com{' '}
              <strong className="text-zinc-900">
                equipamentos livres já cadastrados no armazém
              </strong>{' '}
              (nunca gera unidades extras além do estoque real).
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
              {submitting ? 'Criando...' : 'Criar case'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function WarehouseCaseDetailDialog({
  caseId,
  open,
  onOpenChange,
  canManage,
  onSaved,
  onDeleted,
  initialFocusSection = null,
}: {
  caseId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canManage: boolean;
  onSaved: (message: string) => void;
  onDeleted?: (message: string) => void;
  initialFocusSection?: 'qr' | null;
}) {
  const activeUnit = useWarehouseActiveUnit();
  const canDeleteRecords = useCanDeleteRecords();
  const validation = useFormValidation();
  const { showValidationAlert } = useValidationAlert();
  const qrSectionRef = useRef<HTMLDivElement | null>(null);
  const [caseItem, setCaseItem] = useState<WarehouseCaseDetail | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [nickname, setNickname] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [nextStatus, setNextStatus] = useState<WarehouseStatus>('DISPONIVEL');
  const [reason, setReason] = useState('');
  const [statusBusy, setStatusBusy] = useState(false);
  const [assetToLink, setAssetToLink] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);
  const [unlinkingId, setUnlinkingId] = useState<string | null>(null);
  const [quantityDrafts, setQuantityDrafts] = useState<Record<string, string>>(
    {},
  );
  const [quantityAddModelId, setQuantityAddModelId] = useState('');
  const [quantityAddValue, setQuantityAddValue] = useState('1');
  const [quantityBusyId, setQuantityBusyId] = useState<string | null>(null);

  function syncDraftsFromDetail(detail: WarehouseCaseDetail) {
    setCaseItem(detail);
    setCode(detail.caseCode);
    setNickname(detail.nickname ?? '');
    setLocationLabel(detail.locationLabel ?? '');
    setNotes(detail.notes ?? '');
    setNextStatus(detail.status);
    setReason('');
    setAssetToLink('');
    setQuantityDrafts(
      Object.fromEntries(
        detail.quantityItems.map((item) => [
          item.equipmentModelId,
          String(item.quantity),
        ]),
      ),
    );
    setQuantityAddModelId('');
    setQuantityAddValue('1');
  }

  function notifyIntegrityIfNeeded(
    detail: WarehouseCaseDetail,
    title = 'Integridade do case atualizada',
  ) {
    const messages: string[] = [];
    for (const missing of detail.missingItems) {
      messages.push(
        `Case ${detail.caseCode} ficou incompleto: faltam ${missing.missingQuantity} un. de ${missing.itemModelName} (${missing.currentQuantity}/${missing.expectedQuantity}).`,
      );
    }
    for (const extra of detail.extraItems) {
      messages.push(
        extra.expectedQuantity > 0
          ? `Case ${detail.caseCode}: ${extra.currentQuantity} un. de ${extra.itemModelName} acima da receita.`
          : `Case ${detail.caseCode}: ${extra.currentQuantity} un. de ${extra.itemModelName} fora da receita (removido da receita do case).`,
      );
    }
    if (messages.length > 0) {
      showValidationAlert({ title, messages, tone: 'warning' });
    }
  }

  async function load() {
    if (!caseId) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await getWarehouseCase(caseId);
      syncDraftsFromDetail(detail);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open && caseId) void load();
    if (!open) {
      setCaseItem(null);
      setDeleteOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, caseId]);

  useRealtimeSubscription({
    domains: ['warehouse', 'warehouse_inventory', 'logistics_events', 'events'],
    debounceMs: 300,
    onEvent: () => {
      if (open && caseId) void load();
    },
  });

  useEffect(() => {
    if (!open || !caseItem || initialFocusSection !== 'qr') return;
    const timer = window.setTimeout(() => {
      qrSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [open, caseItem, initialFocusSection]);

  const terminal = caseItem?.status === 'BAIXADO';

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!caseItem || !canManage || terminal) return;
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: { 'warehouse-case-code-edit': 'Código' },
    });
    if (
      validation.showIssues(issues, {
        form,
        title: 'Revise os dados do case',
      })
    ) {
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const updated = await updateWarehouseCase(caseItem.id, {
        code: code.trim(),
        warehouseId: activeUnit.id,
        nickname: nickname.trim() || null,
        locationLabel: locationLabel.trim() || null,
        notes: notes.trim() || null,
      });
      syncDraftsFromDetail(updated);
      onSaved('Dados do case atualizados.');
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível salvar o case',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Não foi possível salvar o case',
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
    if (!caseItem || !canManage) return;
    const form = event.currentTarget;
    const issues = [];
    if (nextStatus === caseItem.status) {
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
        fieldId: 'warehouse-case-reason',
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
      const updated = await changeWarehouseCaseStatus(caseItem.id, {
        status: nextStatus,
        reason: reason.trim() || null,
      });
      syncDraftsFromDetail(updated);
      onSaved(`Status do case alterado para ${STATUS_LABELS[nextStatus]}.`);
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível alterar o status do case',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Não foi possível alterar o status do case',
          messages: [message],
          tone: 'error',
        });
      }
    } finally {
      setStatusBusy(false);
    }
  }

  async function handleLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!caseItem || !canManage) return;
    const form = event.currentTarget;
    if (!assetToLink) {
      validation.showIssues(
        [
          {
            fieldId: 'warehouse-case-available-asset',
            message: 'Selecione um equipamento disponível compatível com o case.',
          },
        ],
        { form, title: 'Selecione um equipamento' },
      );
      return;
    }
    setLinkBusy(true);
    setError(null);
    try {
      const updated = await linkWarehouseCaseAssets(caseItem.id, {
        assetIds: [assetToLink],
      });
      syncDraftsFromDetail(updated);
      onSaved('Equipamento vinculado ao case.');
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível vincular o equipamento',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Não foi possível vincular o equipamento',
          messages: [message],
          tone: 'error',
        });
      }
    } finally {
      setLinkBusy(false);
    }
  }

  async function handleUnlink(assetId: string) {
    if (!caseItem || !canManage) return;
    setUnlinkingId(assetId);
    setError(null);
    try {
      const updated = await unlinkWarehouseCaseAsset(caseItem.id, assetId);
      syncDraftsFromDetail(updated);
      notifyIntegrityIfNeeded(
        updated,
        'Equipamento removido do case — confira a receita',
      );
      onSaved('Equipamento desvinculado do case.');
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        title: 'Não foi possível desvincular o equipamento',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Não foi possível desvincular o equipamento',
          messages: [message],
          tone: 'error',
        });
      }
    } finally {
      setUnlinkingId(null);
    }
  }

  async function handleSaveQuantity(equipmentModelId: string) {
    if (!caseItem || !canManage) return;
    const raw = (quantityDrafts[equipmentModelId] ?? '').trim();
    const parsed = Number(raw);
    if (!/^\d+$/.test(raw) || !Number.isInteger(parsed) || parsed < 1) {
      showValidationAlert({
        title: 'Quantidade inválida',
        messages: ['Informe uma quantidade inteira maior ou igual a 1.'],
        tone: 'warning',
      });
      return;
    }
    setQuantityBusyId(equipmentModelId);
    setError(null);
    try {
      const updated = await setWarehouseCaseQuantityItem(caseItem.id, {
        equipmentModelId,
        quantity: parsed,
      });
      syncDraftsFromDetail(updated);
      notifyIntegrityIfNeeded(
        updated,
        'Quantidade atualizada no case — confira a receita',
      );
      onSaved('Quantidade de equipamento atualizada no case.');
    } catch (caught) {
      const message = getErrorMessage(caught);
      setError(message);
      showValidationAlert({
        title: 'Não foi possível atualizar a quantidade',
        messages: [message],
        tone: 'error',
      });
    } finally {
      setQuantityBusyId(null);
    }
  }

  async function handleRemoveQuantity(equipmentModelId: string) {
    if (!caseItem || !canManage) return;
    setQuantityBusyId(equipmentModelId);
    setError(null);
    try {
      const updated = await deleteWarehouseCaseQuantityItem(
        caseItem.id,
        equipmentModelId,
      );
      syncDraftsFromDetail(updated);
      notifyIntegrityIfNeeded(
        updated,
        'Quantidade removida do case — confira a receita',
      );
      onSaved('Equipamento por quantidade removido do case.');
    } catch (caught) {
      const message = getErrorMessage(caught);
      setError(message);
      showValidationAlert({
        title: 'Não foi possível remover a quantidade',
        messages: [message],
        tone: 'error',
      });
    } finally {
      setQuantityBusyId(null);
    }
  }

  async function handleAddQuantity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!caseItem || !canManage) return;
    if (!quantityAddModelId) {
      showValidationAlert({
        title: 'Selecione um modelo',
        messages: ['Selecione um modelo controlado por quantidade para vincular ao case.'],
        tone: 'warning',
      });
      return;
    }
    const raw = quantityAddValue.trim();
    const parsed = Number(raw);
    if (!/^\d+$/.test(raw) || !Number.isInteger(parsed) || parsed < 1) {
      showValidationAlert({
        title: 'Quantidade inválida',
        messages: ['Informe uma quantidade inteira maior ou igual a 1.'],
        tone: 'warning',
      });
      return;
    }
    const existing = caseItem.quantityItems.find(
      (item) => item.equipmentModelId === quantityAddModelId,
    );
    const nextQuantity = (existing?.quantity ?? 0) + parsed;
    setQuantityBusyId('add');
    setError(null);
    try {
      const updated = await setWarehouseCaseQuantityItem(caseItem.id, {
        equipmentModelId: quantityAddModelId,
        quantity: nextQuantity,
      });
      syncDraftsFromDetail(updated);
      notifyIntegrityIfNeeded(
        updated,
        'Quantidade adicionada ao case — confira a receita',
      );
      onSaved('Quantidade de equipamento vinculada ao case.');
    } catch (caught) {
      const message = getErrorMessage(caught);
      setError(message);
      showValidationAlert({
        title: 'Não foi possível adicionar a quantidade',
        messages: [message],
        tone: 'error',
      });
    } finally {
      setQuantityBusyId(null);
    }
  }

  const equipmentLines = caseItem?.expectedComposition ?? [];
  const trackedRecipeLines = equipmentLines.filter((line) => line.trackByAsset);
  const quantityRecipeLines = equipmentLines.filter(
    (line) => !line.trackByAsset,
  );

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <span className="sv-stencil">{caseItem?.caseCode ?? 'Case'}</span>
            {caseItem ? <WarehouseStatusBadge status={caseItem.status} /> : null}
            {caseItem ? (
              <WarehouseIntegrityBadge status={caseItem.integrityStatus} />
            ) : null}
            {caseItem ? (
              <CategoryPill
                name={caseItem.categoryName}
                prefix={caseItem.categoryPrefix}
                color={caseItem.categoryColor}
              />
            ) : null}
          </DialogTitle>
          <DialogDescription>
            {caseItem
              ? `${caseItem.caseModelName}${
                  caseItem.nickname ? ` · "${caseItem.nickname}"` : ''
                } · ${caseItemSummary(caseItem)}`
              : 'Carregando case...'}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {loading ? (
            <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Carregando...
            </div>
          ) : error && !caseItem ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          ) : caseItem ? (
            <>
              {error ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              ) : null}

              <div className="flex flex-wrap items-start gap-3 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5">
                <WarehouseModelImage
                  path={caseItem.thumbPath}
                  alt={caseItem.caseModelName}
                  className="size-16 rounded-xl"
                  icon="case"
                />
                <div className="min-w-0 flex-1 space-y-1.5 text-xs text-zinc-600">
                  <p className="text-sm font-semibold text-zinc-900">
                    {caseItem.caseModelName}
                    {caseItem.nickname ? (
                      <span className="ml-2 font-normal text-zinc-500">
                        ({caseItem.nickname})
                      </span>
                    ) : null}
                  </p>
                  <PhysicalWarehouseChip
                    warehouse={caseItem.warehouse}
                    locationLabel={caseItem.locationLabel}
                  />
                  {caseItem.missingItems.length > 0 ||
                  caseItem.extraItems.length > 0 ? (
                    <div className="mt-1 space-y-1 rounded-xl border-l-2 border-amber-500 bg-amber-50/80 px-3 py-1.5 text-[11px] text-amber-900">
                      <p className="font-semibold">
                        Pendências na receita (
                        {caseItem.integrityStatus === 'AVARIADO'
                          ? 'avariado'
                          : 'incompleto'}
                        ):
                      </p>
                      {caseItem.missingItems.map((item) => (
                        <p key={`missing-${item.itemModelId}`}>
                          Faltam {item.missingQuantity}x {item.itemModelName} (
                          {item.currentQuantity}/{item.expectedQuantity})
                        </p>
                      ))}
                      {caseItem.extraItems.map((item) => (
                        <p
                          key={`extra-${item.itemModelId}`}
                          className="text-rose-800"
                        >
                          {item.expectedQuantity > 0
                            ? `${item.currentQuantity} un. de ${item.itemModelName} acima da receita`
                            : `Fora da receita: ${item.currentQuantity} un. de ${item.itemModelName} (removido da receita do case)`}
                        </p>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>

              <div ref={qrSectionRef} className="scroll-mt-24">
                <WarehouseQrCode
                  code={caseItem.caseCode}
                  modelName={caseItem.caseModelName}
                />
              </div>

              {/* 1. Equipamentos com código individual no Case */}
              <section className="space-y-3 rounded-2xl border border-border/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                      <Cpu className="size-4 text-amber-600" />
                      Equipamentos vinculados no case
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Unidades individuais com código único vinculadas a este
                      case físico.
                    </p>
                  </div>
                  <span className="sv-stencil rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-700">
                    {caseItem.linkedAssets.length} vinculado(s)
                  </span>
                </div>

                {trackedRecipeLines.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Nenhum equipamento individual exigido pela receita deste
                    modelo.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {trackedRecipeLines.map((line) => (
                      <div
                        key={line.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-[#faf9f6] px-3 py-2 text-xs"
                      >
                        <span className="min-w-0 truncate font-medium text-zinc-900">
                          {line.itemModelName}
                        </span>
                        <Badge
                          variant={
                            line.availableQuantity === line.expectedQuantity
                              ? 'success'
                              : 'warning'
                          }
                          className="sv-stencil"
                        >
                          {line.availableQuantity}/{line.expectedQuantity} ativo(s)
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}

                {caseItem.linkedAssets.length > 0 ? (
                  <div className="space-y-1.5 border-t border-border/60 pt-2.5">
                    {caseItem.linkedAssets.map((asset) => (
                      <div
                        key={asset.id}
                        className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200/80 bg-white px-3 py-2 text-xs"
                      >
                        <Badge variant="outline" className="sv-stencil">
                          {asset.assetCode}
                        </Badge>
                        <span className="min-w-0 flex-1 truncate font-medium">
                          {asset.itemModelName}
                        </span>
                        {caseItem.extraItems.some(
                          (extra) =>
                            extra.itemModelId === asset.itemModelId &&
                            extra.itemModelKind === 'EQUIPAMENTO',
                        ) ? (
                          <Badge variant="warning" className="text-[9px]">
                            Fora da receita
                          </Badge>
                        ) : null}
                        {asset.serialNumber ? (
                          <span className="sv-stencil text-[11px] text-zinc-400">
                            S/N {asset.serialNumber}
                          </span>
                        ) : null}
                        <WarehouseStatusBadge status={asset.status} />
                        {canManage && !terminal ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => void handleUnlink(asset.id)}
                            disabled={unlinkingId === asset.id}
                            aria-label={`Desvincular ${asset.assetCode}`}
                          >
                            {unlinkingId === asset.id ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              <Trash2 className="size-4 text-rose-600" />
                            )}
                          </Button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}

                {canManage && !terminal ? (
                  <form
                    onSubmit={handleLink}
                    noValidate
                    className="space-y-2 border-t border-border/60 pt-2.5"
                  >
                    <Label htmlFor="warehouse-case-available-asset">
                      Vincular equipamento individual livre
                    </Label>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <SearchableSelect
                        id="warehouse-case-available-asset"
                        value={assetToLink || null}
                        onChange={(value) => setAssetToLink(value ?? '')}
                        placeholder="Buscar equipamento por código (ex.: 1 ou 00001), modelo ou local..."
                        searchPlaceholder="Digite código (ex.: 1 ou 00001), modelo ou local..."
                        loadOptions={async (query) => {
                          const result = await listWarehouseCaseAvailableAssets(
                            caseItem.id,
                            {
                              q: query || undefined,
                              limit: 30,
                            },
                          );
                          return {
                            options: result.assets.map(assetOption),
                            hasMore: result.assets.length >= 30,
                          };
                        }}
                        renderOption={renderAssetOption}
                        emptyMessage="Nenhum equipamento livre compatível disponível."
                        aria-label="Equipamento disponível"
                        className="min-w-0 flex-1"
                        allowClear
                        clearAriaLabel="Limpar equipamento selecionado"
                      />
                      <Button
                        type="submit"
                        variant="outline"
                        disabled={linkBusy}
                      >
                        {linkBusy ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Link2 className="size-4" />
                        )}
                        Vincular
                      </Button>
                    </div>
                  </form>
                ) : null}
              </section>

              {/* 1b. Equipamentos controlados por quantidade no Case */}
              <section
                className="space-y-3 rounded-2xl border border-border/70 p-3.5"
                data-case-quantity-section="true"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                      <Boxes className="size-4 text-amber-600" />
                      Equipamentos controlados por quantidade
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Modelos por quantidade vinculados diretamente a este case
                      físico. O saldo avulso disponível é limitado ao estoque
                      fora de Cases, manutenção e saídas.
                    </p>
                  </div>
                  <span className="sv-stencil rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-700">
                    {caseItem.quantityItems.reduce(
                      (total, item) => total + item.quantity,
                      0,
                    )}{' '}
                    un.
                  </span>
                </div>

                {quantityRecipeLines.length > 0 ? (
                  <div className="space-y-1.5">
                    {quantityRecipeLines.map((line) => (
                      <div
                        key={line.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-[#faf9f6] px-3 py-2 text-xs"
                      >
                        <span className="min-w-0 truncate font-medium text-zinc-900">
                          {line.itemModelName}
                        </span>
                        <Badge
                          variant={
                            line.availableQuantity === line.expectedQuantity
                              ? 'success'
                              : 'warning'
                          }
                          className="sv-stencil"
                        >
                          {line.linkedQuantity}/{line.expectedQuantity} na receita
                        </Badge>
                      </div>
                    ))}
                  </div>
                ) : null}

                {caseItem.quantityItems.length > 0 ? (
                  <div className="space-y-2 border-t border-border/60 pt-2.5">
                    {caseItem.quantityItems.map((item) => (
                      <div
                        key={item.equipmentModelId}
                        data-case-quantity-item={item.equipmentModelId}
                        className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200/80 bg-white px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-zinc-900">
                            {item.equipmentModelName}
                          </p>
                          <p className="text-[11px] text-zinc-500">
                            {item.modelCode
                              ? `Cód. ${item.modelCode} · `
                              : ''}
                            Estoque total: {item.bulkStockQuantity} un. · saldo
                            avulso livre: {item.availableStandaloneStock} un.
                          </p>
                        </div>
                        {canManage && !terminal ? (
                          <>
                            <Input
                              type="number"
                              min="1"
                              step="1"
                              inputMode="numeric"
                              value={
                                quantityDrafts[item.equipmentModelId] ??
                                String(item.quantity)
                              }
                              onChange={(event) =>
                                setQuantityDrafts((current) => ({
                                  ...current,
                                  [item.equipmentModelId]: event.target.value,
                                }))
                              }
                              disabled={quantityBusyId === item.equipmentModelId}
                              aria-label={`Quantidade de ${item.equipmentModelName} no case`}
                              className="w-20"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="rounded-full"
                              disabled={quantityBusyId === item.equipmentModelId}
                              onClick={() =>
                                void handleSaveQuantity(item.equipmentModelId)
                              }
                            >
                              {quantityBusyId === item.equipmentModelId ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Save className="size-3.5" />
                              )}
                              Salvar
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              className="rounded-full"
                              disabled={quantityBusyId === item.equipmentModelId}
                              onClick={() =>
                                void handleRemoveQuantity(item.equipmentModelId)
                              }
                              aria-label={`Remover ${item.equipmentModelName} do case`}
                            >
                              <Trash2 className="size-4 text-rose-600" />
                            </Button>
                          </>
                        ) : (
                          <Badge variant="outline" className="sv-stencil">
                            {item.quantity} un.
                          </Badge>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Nenhum equipamento por quantidade vinculado a este case.
                  </p>
                )}

                {canManage && !terminal ? (
                  <form
                    onSubmit={handleAddQuantity}
                    noValidate
                    className="space-y-2 border-t border-border/60 pt-2.5"
                  >
                    <Label htmlFor="warehouse-case-quantity-model">
                      Adicionar modelo controlado por quantidade
                    </Label>
                    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_auto]">
                      <SearchableSelect
                        id="warehouse-case-quantity-model"
                        value={quantityAddModelId || null}
                        onChange={(value) =>
                          setQuantityAddModelId(value ?? '')
                        }
                        placeholder="Buscar modelo por nome, código ou categoria..."
                        searchPlaceholder="Digite nome, marca, código ou categoria..."
                        loadOptions={async (query) => {
                          const models = await listWarehouseItemModels({
                            q: query || undefined,
                            isActive: 'true',
                            itemKind: 'EQUIPAMENTO',
                            trackByAsset: false,
                            limit: 50,
                          });
                          return {
                            options: models.map(itemModelOption),
                            hasMore: models.length >= 50,
                          };
                        }}
                        renderOption={renderItemModelOption}
                        emptyMessage="Nenhum modelo por quantidade ativo encontrado."
                        aria-label="Modelo controlado por quantidade"
                        className="min-w-0"
                        allowClear
                        clearAriaLabel="Limpar modelo selecionado"
                      />
                      <Input
                        id="warehouse-case-quantity-add"
                        type="number"
                        min="1"
                        step="1"
                        inputMode="numeric"
                        value={quantityAddValue}
                        onChange={(event) =>
                          setQuantityAddValue(event.target.value)
                        }
                        disabled={quantityBusyId === 'add'}
                        aria-label="Quantidade a adicionar"
                      />
                      <Button
                        type="submit"
                        variant="outline"
                        disabled={quantityBusyId === 'add'}
                      >
                        {quantityBusyId === 'add' ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Boxes className="size-4" />
                        )}
                        Adicionar
                      </Button>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      A quantidade informada é somada ao vínculo atual do modelo
                      neste case e não pode ultrapassar o saldo avulso livre.
                    </p>
                  </form>
                ) : null}
              </section>

              {/* 2. Dados cadastrais & Unidade ativa */}
              <form
                onSubmit={handleSave}
                noValidate
                className="space-y-3 rounded-2xl border border-border/70 p-3.5"
              >
                <p className="text-sm font-semibold">Dados cadastrais</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="warehouse-case-code-edit">Código *</Label>
                    <Input
                      id="warehouse-case-code-edit"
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
                    <Label>Unidade do case</Label>
                    <ActiveWarehouseUnitNotice hint="O case e os equipamentos vinculados permanecem na unidade ativa do Armazém." />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="warehouse-case-nickname-edit">
                      Apelido operacional
                    </Label>
                    <Input
                      id="warehouse-case-nickname-edit"
                      value={nickname}
                      onChange={(event) => setNickname(event.target.value)}
                      disabled={!canManage || terminal}
                      placeholder="Ex.: PA Principal Lado A"
                      maxLength={160}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="warehouse-case-location-edit">
                      Localização interna
                    </Label>
                    <Input
                      id="warehouse-case-location-edit"
                      value={locationLabel}
                      onChange={(event) => setLocationLabel(event.target.value)}
                      disabled={!canManage || terminal}
                      maxLength={200}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="warehouse-case-notes-edit">
                      Observações
                    </Label>
                    <Textarea
                      id="warehouse-case-notes-edit"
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

              {/* 4. Status operacional */}
              <form
                onSubmit={handleStatus}
                noValidate
                className="space-y-3 rounded-2xl border border-border/70 p-3.5"
              >
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldAlert className="size-4 text-amber-600" />
                  Alterar status operacional do case
                </p>
                {terminal ? (
                  <p className="text-xs text-muted-foreground">
                    Case baixado. Histórico disponível para consulta.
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
                        <Label htmlFor="warehouse-case-reason">
                          Motivo {nextStatus !== 'DISPONIVEL' ? '*' : ''}
                        </Label>
                        <Input
                          id="warehouse-case-reason"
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

              {/* 5. Histórico */}
              <section className="space-y-2 rounded-2xl border border-border/70 p-3.5">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <History className="size-4 text-zinc-500" />
                  Histórico imutável
                </p>
                {caseItem.history.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Nenhum histórico registrado.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {caseItem.history.map((entry) => (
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
          {canDeleteRecords && caseItem ? (
            <Button
              type="button"
              variant="outline"
              className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 sm:mr-auto"
              data-delete-record-button="true"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="size-4" />
              Excluir case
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
      open={deleteOpen && Boolean(caseItem)}
      onOpenChange={setDeleteOpen}
      entityLabel="case físico"
      itemName={caseItem?.caseModelName ?? 'Case'}
      itemCode={caseItem?.caseCode ?? null}
      itemDetails={
        caseItem?.nickname ? `Apelido: ${caseItem.nickname}` : undefined
      }
      onConfirm={async () => {
        if (!caseItem) return;
        const code = caseItem.caseCode;
        await deleteWarehouseCase(caseItem.id);
        onOpenChange(false);
        (onDeleted ?? onSaved)(`Case ${code} excluído permanentemente.`);
      }}
    />
    </>
  );
}

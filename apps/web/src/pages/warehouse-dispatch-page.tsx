import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  EquipmentList,
  LogisticsAllocation,
  LogisticsAllocationBase,
  LogisticsDemand,
  WarehouseDispatchEventDetailResponse,
} from '@portalone/shared';
import {
  AlertTriangle,
  ArrowLeft,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Cpu,
  ExternalLink,
  FileText,
  Layers,
  Loader2,
  Lock,
  PackageCheck,
  Plug,
  Plus,
  RefreshCw,
  ScanLine,
  Sparkles,
  Truck,
  Undo2,
  Wrench,
  X,
} from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import {
  LogisticsAllocationStatusBadge,
  LogisticsEventStatusBadge,
  WarehouseDispatchStatusBadge,
} from '@/components/logistics/logistics-common';
import { EventStatusBadges } from '@/components/events/event-status-badges';
import { EventEquipmentListPrintView } from '@/components/events/event-equipment-list-print-view';
import { WarehouseEquipmentListsOperations } from '@/components/warehouse/equipment-lists-operations';
import {
  LogisticsAllocationDialog,
  LogisticsCheckinDialog,
  LogisticsDamageDialog,
} from '@/components/logistics/logistics-dialogs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { BulkQuantityPanel } from '@/components/warehouse/bulk-quantity-panel';
import {
  AvailabilityBadge,
  CategoryPill,
  EventCallSheetHeader,
  PhysicalWarehouseChip,
  RomaneioPackingSheet,
  StudioAccordion,
  StudioEmptyState,
  StudioKpiCard,
  StudioSlidingTabs,
} from '@/components/warehouse/studio-primitives';
import {
  WarehouseIntegrityBadge,
  WarehouseModelImage,
} from '@/components/warehouse/warehouse-common';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import {
  autoAllocateWarehouseDispatchEvent,
  checkinAllLogistics,
  checkoutAllLogistics,
  checkoutLogisticsAllocation,
  deleteLogisticsAllocation,
  getWarehouseDispatchEvent,
  startWarehouseEquipmentListSeparation,
  updateWarehouseEquipmentListItem,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

type DispatchTab = 'separacao' | 'romaneio';

function isTerminal(status: string): boolean {
  return status === 'FINALIZADO' || status === 'CANCELADO';
}

function AllocationUnitCard({
  allocation,
  canManage,
  terminal,
  busy,
  locked = false,
  lockTitle,
  onDeallocate,
  onCheckout,
  onCheckin,
  onDamage,
}: {
  allocation: LogisticsAllocation;
  canManage: boolean;
  terminal: boolean;
  busy: string | null;
  locked?: boolean;
  lockTitle?: string;
  onDeallocate: (allocation: LogisticsAllocation) => void;
  onCheckout: (allocation: LogisticsAllocation) => void;
  onCheckin: (allocation: LogisticsAllocation) => void;
  onDamage: (
    allocation: LogisticsAllocation,
    child?: LogisticsAllocationBase,
  ) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const isCase = allocation.entityType === 'CASE';
  const rootBusy = busy?.startsWith(allocation.id);

  const actionButtons =
    canManage && !terminal ? (
      <div className="flex flex-wrap items-center gap-1.5">
        {allocation.status === 'ALOCADO' ? (
          <>
            <Button
              type="button"
              size="sm"
              className="rounded-full"
              onClick={() => onCheckout(allocation)}
              disabled={Boolean(busy) || locked}
              title={locked ? lockTitle : undefined}
            >
              {rootBusy ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Truck className="size-3.5" />
              )}
              Check-out
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-full text-zinc-600"
              onClick={() => onDeallocate(allocation)}
              disabled={Boolean(busy) || locked}
              title={locked ? lockTitle : undefined}
            >
              <Undo2 className="size-3.5" />
              Desalocar
            </Button>
          </>
        ) : null}
        {allocation.status === 'RETIRADO' ? (
          <>
            <Button
              type="button"
              size="sm"
              className="rounded-full bg-emerald-600 text-white hover:bg-emerald-700"
              onClick={() => onCheckin(allocation)}
              disabled={Boolean(busy) || locked}
              title={locked ? lockTitle : undefined}
            >
              {rootBusy ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="size-3.5" />
              )}
              Check-in
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full border-rose-200 text-rose-700 hover:bg-rose-50"
              onClick={() => onDamage(allocation)}
              disabled={Boolean(busy) || locked}
              title={locked ? lockTitle : undefined}
            >
              <Wrench className="size-3.5" />
              Avaria
            </Button>
          </>
        ) : null}
      </div>
    ) : null;

  const headerInfo = (
    <div className="flex min-w-0 items-start gap-3">
      <WarehouseModelImage
        path={allocation.thumbPath}
        alt={allocation.modelName}
        className="size-10 rounded-xl"
        icon={isCase ? 'case' : 'item'}
      />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="sv-stencil rounded-md border border-amber-300/70 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-950">
            {allocation.entityCode}
          </span>
          <LogisticsAllocationStatusBadge status={allocation.status} />
          {isCase && allocation.integrityStatus ? (
            <WarehouseIntegrityBadge status={allocation.integrityStatus} />
          ) : null}
          {isCase ? (
            <span className="text-[11px] text-zinc-500">
              {allocation.children.length} equipamento(s)
              {allocation.caseAccessories.length > 0
                ? ` · ${allocation.caseAccessories.reduce(
                    (acc, item) => acc + item.currentQuantity,
                    0,
                  )} acessório(s)`
                : ''}
            </span>
          ) : null}
        </div>
        <p className="truncate text-xs font-semibold text-zinc-900 sm:text-sm">
          {allocation.modelName}
          {allocation.caseNickname ? (
            <span className="ml-1.5 font-normal text-amber-800">
              “{allocation.caseNickname}”
            </span>
          ) : null}
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500">
          <PhysicalWarehouseChip warehouse={allocation.warehouse} />
          {allocation.checkedOutAt ? (
            <span>Saída: {formatDateTime(allocation.checkedOutAt)}</span>
          ) : null}
          {allocation.checkedInAt ? (
            <span>Retorno: {formatDateTime(allocation.checkedInAt)}</span>
          ) : null}
        </div>
        {allocation.damageNotes ? (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-800">
            Avaria: {allocation.damageNotes}
          </p>
        ) : null}
      </div>
    </div>
  );

  if (!isCase) {
    return (
      <div
        data-allocation-id={allocation.id}
        className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 bg-white p-3"
      >
        <div className="min-w-0 flex-1">{headerInfo}</div>
        {actionButtons}
      </div>
    );
  }

  return (
    <div data-allocation-id={allocation.id}>
      <StudioAccordion
        open={expanded}
        onToggle={() => setExpanded((prev) => !prev)}
        header={headerInfo}
        actions={actionButtons}
      >
        <div className="space-y-3">
          <div>
            <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              <Cpu className="size-3.5 text-amber-600" />
              Snapshot de equipamentos no case ({allocation.children.length})
            </p>
            {allocation.children.length === 0 ? (
              <p className="mt-1.5 text-xs text-zinc-500">
                Nenhum equipamento individual vinculado neste snapshot.
              </p>
            ) : (
              <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {allocation.children.map((child) => (
                  <div
                    key={child.id}
                    className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="sv-stencil font-bold text-zinc-900">
                        {child.entityCode}
                      </p>
                      <p className="truncate text-[11px] text-zinc-500">
                        {child.modelName}
                        {child.damageNotes ? ` · ${child.damageNotes}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <LogisticsAllocationStatusBadge status={child.status} />
                      {child.status === 'RETIRADO' && canManage && !terminal ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-[11px] text-rose-700 hover:bg-rose-50"
                          onClick={() => onDamage(allocation, child)}
                          disabled={Boolean(busy) || locked}
                          title={locked ? lockTitle : undefined}
                        >
                          <Wrench className="size-3" />
                          Avaria
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {allocation.caseAccessories.length > 0 ? (
            <div className="border-t border-zinc-200/80 pt-2.5">
              <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-800">
                <Plug className="size-3.5 text-amber-600" />
                Acessórios internos do case (por quantidade)
              </p>
              <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {allocation.caseAccessories.map((acc) => {
                  const ok = acc.currentQuantity >= acc.expectedQuantity;
                  return (
                    <div
                      key={acc.itemModelId}
                      className="flex items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/40 px-3 py-1.5 text-xs"
                    >
                      <span className="truncate font-medium text-zinc-800">
                        {acc.itemModelName}
                      </span>
                      <Badge
                        variant={ok ? 'success' : 'warning'}
                        className="sv-stencil"
                      >
                        {acc.currentQuantity}/{acc.expectedQuantity}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </StudioAccordion>
    </div>
  );
}

export function WarehouseDispatchPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const [searchParams] = useSearchParams();
  const focusListId = searchParams.get('listId');
  const { hasPermission } = useAuth();
  const canManage = hasPermission('equipment:manage');
  const canViewEvents =
    hasPermission('events:read') || hasPermission('events:manage');

  const [activeTab, setActiveTab] = useState<DispatchTab>('separacao');
  const [detail, setDetail] =
    useState<WarehouseDispatchEventDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [bulkMode, setBulkMode] = useState<'CHECKOUT' | 'CHECKIN'>('CHECKOUT');
  const [printList, setPrintList] = useState<EquipmentList | null>(null);

  const [allocationDemand, setAllocationDemand] =
    useState<LogisticsDemand | null>(null);
  const [checkinAllocation, setCheckinAllocation] =
    useState<LogisticsAllocation | null>(null);
  const [damageTarget, setDamageTarget] = useState<{
    allocation: LogisticsAllocation;
    childAllocation?: LogisticsAllocationBase;
  } | null>(null);

  const load = useCallback(async () => {
    if (!eventId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await getWarehouseDispatchEvent(eventId);
      setDetail(res);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  const event = detail?.event ?? null;
  const terminal = event ? isTerminal(event.eventStatus) : false;
  const windowDefined = Boolean(
    event?.logisticsDepartureAt && event?.logisticsReturnAt,
  );
  const equipmentLists = detail?.equipmentLists ?? [];
  const editingList =
    equipmentLists.find((list) => list.status === 'EDITING') ?? null;
  const startedLists = equipmentLists.filter(
    (list) =>
      list.status === 'IN_SEPARATION' ||
      (list.status === 'SENT' && list.separationStartedAt !== null),
  );
  const pendingStartList =
    equipmentLists.find(
      (list) => list.status === 'SENT' && list.separationStartedAt === null,
    ) ?? null;
  const eventSeparationLocked =
    Boolean(editingList) && startedLists.length === 0;
  const separationPendingStart =
    !editingList && startedLists.length === 0 && Boolean(pendingStartList);
  const eventWriteLocked = eventSeparationLocked || separationPendingStart;
  const editingLockMessage = editingList
    ? `${editingList.listLabel} em edição pela Logística — separação bloqueada até o reenvio`
    : undefined;
  const pendingStartLockMessage = pendingStartList
    ? 'Clique em Iniciar separação antes de separar os itens desta lista.'
    : undefined;
  const separationWriteLockMessage =
    editingLockMessage ?? pendingStartLockMessage;
  const scannerBlocked = Boolean(editingList) || separationPendingStart;
  const lockedTargetKeys = useMemo(() => {
    const keys = new Set<string>();
    const add = (
      targetType: string,
      equipmentId: string | null,
      caseModelId: string | null,
    ) => {
      const id = targetType === 'CASE_MODEL' ? caseModelId : equipmentId;
      if (id) keys.add(`${targetType}:${id}`);
    };
    for (const item of editingList?.items ?? []) {
      add(item.targetType, item.equipmentId, item.caseModelId);
    }
    for (const item of detail?.pendingDelta?.addedItems ?? []) {
      add(item.targetType, item.equipmentId, item.caseModelId);
    }
    for (const item of detail?.pendingDelta?.removedItems ?? []) {
      add(item.targetType, item.equipmentId, item.caseModelId);
    }
    return keys;
  }, [editingList, detail?.pendingDelta]);

  const trackedDemands = useMemo(
    () => (detail?.demands ?? []).filter((demand) => demand.trackByAsset),
    [detail],
  );
  const bulkDemands = useMemo(
    () => (detail?.demands ?? []).filter((demand) => !demand.trackByAsset),
    [detail],
  );

  const groups = useMemo(() => {
    const list: Array<{
      key: string;
      kitName: string | null;
      demands: LogisticsDemand[];
    }> = [];
    const byGroup = new Map<
      string,
      { key: string; kitName: string | null; demands: LogisticsDemand[] }
    >();

    for (const demand of trackedDemands) {
      const key = demand.bundleGroupId ?? 'loose';
      const existing = byGroup.get(key);
      if (existing) {
        existing.demands.push(demand);
      } else {
        const entry = {
          key,
          kitName: demand.sourceBundleName,
          demands: [demand],
        };
        byGroup.set(key, entry);
        list.push(entry);
      }
    }
    return list;
  }, [trackedDemands]);

  const activeAllocations = useMemo(
    () =>
      (detail?.allocations ?? []).filter((item) => item.status !== 'CANCELADO'),
    [detail],
  );
  const allocatedRoots = activeAllocations.filter(
    (item) => item.status === 'ALOCADO',
  );
  const checkedOutRoots = activeAllocations.filter(
    (item) => item.status === 'RETIRADO',
  );
  const hasPendingSeparation = trackedDemands.some(
    (demand) => demand.allocatedCount < demand.quantity,
  );

  async function runAction(
    key: string,
    action: () => Promise<void>,
    successMessage?: string,
  ) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await action();
      if (successMessage) setNotice(successMessage);
      await load();
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  async function handleAutoAllocate(demandId?: string) {
    if (!eventId) return;
    await runAction(
      demandId ? `auto:${demandId}` : 'auto-all',
      async () => {
        const count = await autoAllocateWarehouseDispatchEvent(eventId, {
          demandId,
        });
        setNotice(
          count > 0
            ? `${count} unidade(s) física(s) alocada(s) automaticamente.`
            : 'Nenhuma unidade completa disponível para auto-alocação neste período.',
        );
      },
    );
  }

  async function handleDeallocate(allocation: LogisticsAllocation) {
    await runAction(
      `${allocation.id}:deallocate`,
      () => deleteLogisticsAllocation(allocation.id),
      `${allocation.entityCode} desalocado e liberado ao estoque.`,
    );
  }

  async function handleCheckout(allocation: LogisticsAllocation) {
    await runAction(
      `${allocation.id}:checkout`,
      () => checkoutLogisticsAllocation(allocation.id),
      `Check-out de ${allocation.entityCode} concluído.`,
    );
  }

  async function handleCheckoutAll() {
    if (!eventId) return;
    await runAction(
      'checkout-all',
      () => checkoutAllLogistics(eventId),
      'Check-out em lote concluído.',
    );
  }

  async function handleCheckinAll() {
    if (!eventId) return;
    await runAction(
      'checkin-all',
      () => checkinAllLogistics(eventId),
      'Check-in em lote concluído.',
    );
  }

  function handleSaved(message: string) {
    setNotice(message);
    void load();
  }

  async function handleUpdateEquipmentListItem(
    listId: string,
    itemId: string,
    input: { isChecked?: boolean; processedQuantity?: number },
  ) {
    await runAction(
      `equipment-item:${itemId}`,
      async () => {
        await updateWarehouseEquipmentListItem(listId, itemId, input);
      },
      undefined,
    );
  }

  async function handleStartSeparation(list: EquipmentList) {
    await runAction(
      `list-start:${list.id}`,
      async () => {
        await startWarehouseEquipmentListSeparation(list.id);
      },
      `Separação da ${list.listLabel} iniciada no Armazém.`,
    );
  }

  function handlePrintList(list: EquipmentList) {
    setPrintList(list);
    window.setTimeout(() => window.print(), 150);
  }

  if (loading && !detail) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="text-center">
          <Loader2 className="mx-auto size-7 animate-spin text-amber-600" />
          <p className="mt-2 text-sm text-zinc-500">
            Carregando painel de expedição...
          </p>
        </div>
      </div>
    );
  }

  if (!detail || !event) {
    return (
      <div className="space-y-4">
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link to="/armazem?tab=expedicao">
            <ArrowLeft className="size-4" />
            Voltar para Expedição
          </Link>
        </Button>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error ?? 'Evento não encontrado.'}
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-w-0 space-y-5 pb-8"
      data-warehouse-separation-locked={eventWriteLocked ? 'true' : 'false'}
      data-warehouse-separation-pending-start={
        separationPendingStart ? 'true' : 'false'
      }
    >
      <EventCallSheetHeader
        backTo="/armazem?tab=expedicao"
        backLabel="Fila de Expedição"
        eventCode={event.eventCode}
        eventName={event.eventName}
        clientName={event.clientDisplayName}
        venueName={event.venueName}
        venueCityUf={event.venueCityUf}
        departureAt={event.logisticsDepartureAt}
        eventStartAt={event.eventStartAt}
        eventEndAt={event.eventEndAt}
        returnAt={event.logisticsReturnAt}
        badges={
          <>
            <WarehouseDispatchStatusBadge status={event.dispatchStatus} />
            <LogisticsEventStatusBadge status={event.eventStatus} />
            <EventStatusBadges summary={event.statusSummary} compact />
            {detail.listRevisedAfterSend ? (
              <Badge variant="warning">Lista revisada pela Logística</Badge>
            ) : null}
          </>
        }
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => void load()}
              disabled={loading}
            >
              <RefreshCw
                className={cn('size-4', loading && 'animate-spin')}
              />
              Atualizar
            </Button>
            {scannerBlocked ? (
              <Button
                type="button"
                size="sm"
                className="rounded-full"
                disabled
                title={
                  editingLockMessage ?? pendingStartLockMessage
                }
              >
                <ScanLine className="size-4" />
                Abrir Conferência (QR / Leitor)
              </Button>
            ) : (
              <Button asChild size="sm" className="rounded-full">
                <Link to={`/armazem/expedicao/${event.eventId}/conferencia`}>
                  <ScanLine className="size-4" />
                  Abrir Conferência (QR / Leitor)
                </Link>
              </Button>
            )}
            {canViewEvents ? (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="rounded-full"
              >
                <Link to={`/eventos/${event.eventId}`}>
                  <ExternalLink className="size-4" />
                  Ver Evento
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      {eventSeparationLocked && editingList ? (
        <div
          data-warehouse-edit-lock-banner="true"
          className="flex items-start gap-3 rounded-3xl border border-red-300 bg-red-50/90 p-4 text-sm text-red-950 shadow-xs"
        >
          <Lock className="mt-0.5 size-5 shrink-0 text-red-700" />
          <div className="min-w-0">
            <p className="font-bold">
              {`${editingList.listLabel} em edição pela Logística — separação bloqueada até o reenvio`}
            </p>
            <p className="mt-0.5 text-xs leading-5 text-red-900/90">
              Edição aberta por{' '}
              <strong>{editingList.editingStartedBy?.name ?? 'Logística'}</strong>
              {editingList.editingStartedAt
                ? ` em ${formatDateTime(editingList.editingStartedAt)}`
                : ''}
              . A separação física, alocação de unidades, leitura por
              código/QR, conferência por quantidade e expedição ficam
              bloqueadas até o reenvio da lista.
            </p>
          </div>
        </div>
      ) : editingList ? (
        <div
          data-warehouse-edit-lock-info="true"
          className="flex items-start gap-3 rounded-3xl border border-red-300 bg-red-50/90 p-4 text-sm text-red-950 shadow-xs"
        >
          <Lock className="mt-0.5 size-5 shrink-0 text-red-700" />
          <div className="min-w-0">
            <p className="font-bold">
              {`${editingList.listLabel} em edição pela Logística — aguardando reenvio`}
            </p>
            <p className="mt-0.5 text-xs leading-5 text-red-900/90">
              Os itens da {editingList.listLabel} estão bloqueados no Armazém
              até o reenvio. A lista ativa anterior continua disponível para
              separação.
            </p>
          </div>
        </div>
      ) : null}

      {detail.listRevisedAfterSend ? (
        <div className="sv-warm-amber-glow flex items-start gap-3 rounded-2xl p-4 text-sm text-amber-950">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">
              Lista revisada pela Logística após o envio
            </p>
            <p className="mt-0.5 text-xs leading-5 text-amber-900/85">
              Confira as quantidades solicitadas mais recentes antes de concluir
              o check-out das unidades.
            </p>
          </div>
        </div>
      ) : null}

      {notice ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded-md p-1 text-emerald-700 hover:bg-emerald-100"
            aria-label="Fechar aviso"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="rounded-md p-1 text-rose-700 hover:bg-rose-100"
            aria-label="Fechar erro"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StudioKpiCard
          label="Demandados"
          value={event.demandedUnits}
          caption="Planejados pela Logística"
          spotlight
        />
        <StudioKpiCard
          label="Separados"
          value={event.allocatedUnits}
          caption="Alocados no galpão"
          tone="emerald"
        />
        <StudioKpiCard
          label="Em Campo"
          value={event.checkedOutUnits}
          caption="Saída confirmada"
          tone="amber"
        />
        <StudioKpiCard
          label="Devolvidos"
          value={event.returnedUnits}
          caption="Retorno conferido"
          tone="blue"
        />
        <StudioKpiCard
          label="Avariados"
          value={event.damagedUnits}
          caption="Com registro técnico"
          tone="rose"
        />
      </section>

      <div className="sv-no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <StudioSlidingTabs<DispatchTab>
          ariaLabel="Visões da Expedição"
          activeTab={activeTab}
          onChange={setActiveTab}
          tabs={[
            {
              id: 'separacao',
              label: '1. Separação & Expedição Física',
              count: detail.demands.length,
              icon: <ClipboardList className="size-4" />,
            },
            {
              id: 'romaneio',
              label: '2. Romaneio / Packing List',
              count: activeAllocations.length,
              icon: <FileText className="size-4" />,
            },
          ]}
        />

        {canManage && !terminal && activeTab === 'separacao' ? (
          <div className="flex flex-wrap items-center gap-2">
            {windowDefined && hasPendingSeparation ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full border-amber-300 bg-amber-50/70 text-amber-950 hover:bg-amber-100"
                disabled={
                  Boolean(busy) || eventWriteLocked || Boolean(editingList)
                }
                title={
                  eventWriteLocked
                    ? separationWriteLockMessage
                    : editingList
                      ? `${editingList.listLabel} em edição pela Logística — aguarde o reenvio`
                      : undefined
                }
                onClick={() => void handleAutoAllocate()}
              >
                {busy === 'auto-all' ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Sparkles className="size-4 text-amber-600" />
                )}
                Auto-alocar Disponíveis
              </Button>
            ) : null}

            <Button
              type="button"
              size="sm"
              className="rounded-full"
              onClick={() => void handleCheckoutAll()}
              disabled={
                allocatedRoots.length === 0 ||
                Boolean(busy) ||
                eventWriteLocked
              }
              title={
                eventWriteLocked ? separationWriteLockMessage : undefined
              }
            >
              {busy === 'checkout-all' ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Truck className="size-4" />
              )}
              Check-out em lote ({allocatedRoots.length})
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => void handleCheckinAll()}
              disabled={
                checkedOutRoots.length === 0 ||
                Boolean(busy) ||
                eventWriteLocked
              }
              title={
                eventWriteLocked ? separationWriteLockMessage : undefined
              }
            >
              {busy === 'checkin-all' ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4 text-emerald-600" />
              )}
              Check-in em lote ({checkedOutRoots.length})
            </Button>
          </div>
        ) : null}
      </div>

      {activeTab === 'romaneio' ? (
        <RomaneioPackingSheet
          eventCode={event.eventCode}
          eventName={event.eventName}
          clientName={event.clientDisplayName}
          venueName={event.venueName}
          venueCityUf={event.venueCityUf}
          departureAt={event.logisticsDepartureAt}
          returnAt={event.logisticsReturnAt}
          demands={detail.demands}
          allocations={detail.allocations}
        />
      ) : (
        <div className="space-y-5">
          <WarehouseEquipmentListsOperations
            lists={detail.equipmentLists ?? []}
            canManage={canManage}
            terminal={terminal}
            busy={busy}
            eventLocked={eventWriteLocked}
            lockMessage={separationWriteLockMessage}
            focusListId={focusListId}
            onStartSeparation={handleStartSeparation}
            onUpdateItem={handleUpdateEquipmentListItem}
            onPrint={handlePrintList}
          />

          {!windowDefined ? (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
              A janela logística (saída e retorno) ainda não foi definida pela
              Logística. A alocação física com proteção anti-overbooking exige
              janela definida.
            </div>
          ) : null}

          {groups.length === 0 && bulkDemands.length === 0 ? (
            <StudioEmptyState
              icon={<PackageCheck className="size-5" />}
              title="Lista sem demandas de equipamentos"
              description="A Logística ainda não incluiu itens nesta lista."
            />
          ) : (
            groups.map((group) => (
              <section
                key={group.key}
                data-kit-group={
                  group.key !== 'loose' ? group.key : undefined
                }
                className="sv-surface space-y-4 rounded-3xl p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-8 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700">
                      {group.kitName ? (
                        <Layers className="size-4" />
                      ) : (
                        <Boxes className="size-4" />
                      )}
                    </span>
                    <div>
                      <h2 className="text-sm font-bold text-zinc-900">
                        {group.kitName
                          ? `Kit de equipamentos: ${group.kitName}`
                          : 'Cases e Equipamentos Avulsos'}
                      </h2>
                      <p className="text-[11px] text-zinc-500">
                        {group.demands.length} linha(s) para separação física
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  {group.demands.map((demand) => {
                    const demandAllocations = activeAllocations.filter(
                      (alloc) => alloc.demandId === demand.id,
                    );
                    const pct = Math.min(
                      100,
                      Math.round(
                        (demand.allocatedCount / demand.quantity) * 100,
                      ),
                    );
                    const demandTargetKey = `${demand.targetType}:${
                      demand.itemModelId ?? demand.caseModelId ?? ''
                    }`;
                    const demandLockedByEdit =
                      eventWriteLocked ||
                      (editingList !== null &&
                        lockedTargetKeys.has(demandTargetKey));
                    const demandLockTitle = eventWriteLocked
                      ? separationWriteLockMessage
                      : editingList && demandLockedByEdit
                        ? `${editingList.listLabel} em edição pela Logística — aguarde o reenvio`
                        : undefined;
                    const canAllocate =
                      canManage &&
                      !terminal &&
                      windowDefined &&
                      demand.allocatedCount < demand.quantity;

                    return (
                      <div
                        key={demand.id}
                        data-demand-id={demand.id}
                        data-demand-locked={
                          demandLockedByEdit ? 'true' : 'false'
                        }
                        className="space-y-3 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5 sm:p-4"
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="flex min-w-0 items-start gap-3">
                            <WarehouseModelImage
                              path={
                                demand.itemModelThumbPath ??
                                demand.caseModelThumbPath
                              }
                              alt={
                                demand.itemModelName ??
                                demand.caseModelName ??
                                'Modelo'
                              }
                              className="size-12 rounded-xl"
                              icon={
                                demand.targetType === 'CASE_MODEL'
                                  ? 'case'
                                  : 'item'
                              }
                            />
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge variant="outline">
                                  {demand.targetType === 'CASE_MODEL'
                                    ? 'Case físico'
                                    : 'Equipamento individual'}
                                </Badge>
                                <CategoryPill
                                  name={demand.categoryName}
                                  color={demand.categoryColor}
                                />
                              </div>
                              <h3 className="truncate text-sm font-bold text-zinc-900 sm:text-base">
                                {demand.itemModelName ?? demand.caseModelName}
                              </h3>
                              {demand.notes ? (
                                <p className="text-xs text-zinc-500">
                                  Obs.: {demand.notes}
                                </p>
                              ) : null}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                            <AvailabilityBadge
                              available={demand.availableForEvent}
                              total={demand.operationalStock}
                              label="livres"
                            />
                            <span
                              className={cn(
                                'sv-stencil rounded-full border px-2.5 py-0.5 text-xs font-bold',
                                demand.allocatedCount >= demand.quantity
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : 'border-amber-200 bg-amber-50 text-amber-900',
                              )}
                            >
                              {demand.allocatedCount}/{demand.quantity}{' '}
                              separado(s) ({pct}%)
                            </span>
                            {canManage &&
                            !terminal &&
                            windowDefined &&
                            (canAllocate || demandLockedByEdit) ? (
                              <>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="rounded-full"
                                  disabled={
                                    Boolean(busy) ||
                                    demandLockedByEdit ||
                                    demand.allocatedCount >= demand.quantity
                                  }
                                  title={demandLockTitle}
                                  onClick={() =>
                                    void handleAutoAllocate(demand.id)
                                  }
                                >
                                  {busy === `auto:${demand.id}` ? (
                                    <Loader2 className="size-3.5 animate-spin" />
                                  ) : (
                                    <Sparkles className="size-3.5 text-amber-600" />
                                  )}
                                  Auto
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  className="rounded-full"
                                  disabled={
                                    Boolean(busy) ||
                                    demandLockedByEdit ||
                                    demand.allocatedCount >= demand.quantity
                                  }
                                  title={demandLockTitle}
                                  onClick={() => setAllocationDemand(demand)}
                                >
                                  <Plus className="size-3.5" />
                                  Escolher físico
                                </Button>
                              </>
                            ) : null}
                          </div>
                        </div>

                        {demandAllocations.length > 0 ? (
                          <div className="space-y-2 border-t border-zinc-200/70 pt-3">
                            {demandAllocations.map((allocation) => (
                              <AllocationUnitCard
                                key={allocation.id}
                                allocation={allocation}
                                canManage={canManage}
                                terminal={terminal}
                                busy={busy}
                                locked={demandLockedByEdit}
                                lockTitle={demandLockTitle}
                                onDeallocate={(item) =>
                                  void handleDeallocate(item)
                                }
                                onCheckout={(item) => void handleCheckout(item)}
                                onCheckin={setCheckinAllocation}
                                onDamage={(item, child) =>
                                  setDamageTarget({
                                    allocation: item,
                                    childAllocation: child,
                                  })
                                }
                              />
                            ))}
                          </div>
                        ) : (
                          <p className="rounded-xl border border-dashed border-zinc-200 bg-white px-3 py-2.5 text-xs text-zinc-500">
                            Nenhuma unidade física separada para esta linha.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))
          )}

          {/* Itens por Quantidade (Nome × Quantidade) */}
          <section className="sv-surface space-y-3 rounded-3xl p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="sv-eyebrow">CONFERÊNCIA POR QUANTIDADE</p>
                <h2 className="text-base font-bold text-zinc-900">
                  Equipamentos por Quantidade (Nome × Quantidade)
                </h2>
              </div>
              <StudioSlidingTabs<'CHECKOUT' | 'CHECKIN'>
                ariaLabel="Modo de conferência por quantidade"
                activeTab={bulkMode}
                onChange={setBulkMode}
                tabs={[
                  { id: 'CHECKOUT', label: 'Saída (Check-out)' },
                  { id: 'CHECKIN', label: 'Retorno (Check-in)' },
                ]}
              />
            </div>

            <BulkQuantityPanel
              demands={detail.demands}
              mode={bulkMode}
              canManage={canManage}
              locked={eventWriteLocked}
              lockedDemandIds={detail.demands
                .filter((demand) => {
                  if (eventWriteLocked) return true;
                  if (!editingList) return false;
                  return lockedTargetKeys.has(
                    `${demand.targetType}:${
                      demand.itemModelId ?? demand.caseModelId ?? ''
                    }`,
                  );
                })
                .map((demand) => demand.id)}
              lockMessage={
                separationWriteLockMessage ??
                (editingList
                  ? `${editingList.listLabel} em edição pela Logística — aguarde o reenvio`
                  : undefined)
              }
              onSaved={handleSaved}
            />
          </section>
        </div>
      )}

      <LogisticsAllocationDialog
        open={Boolean(allocationDemand)}
        onOpenChange={(open) => {
          if (!open) setAllocationDemand(null);
        }}
        eventId={event.eventId}
        demand={allocationDemand}
        onSaved={(message) => {
          setAllocationDemand(null);
          handleSaved(message);
        }}
      />

      <LogisticsCheckinDialog
        open={Boolean(checkinAllocation)}
        onOpenChange={(open) => {
          if (!open) setCheckinAllocation(null);
        }}
        allocation={checkinAllocation}
        onSaved={(message) => {
          setCheckinAllocation(null);
          handleSaved(message);
        }}
      />

      <LogisticsDamageDialog
        open={Boolean(damageTarget)}
        onOpenChange={(open) => {
          if (!open) setDamageTarget(null);
        }}
        allocation={
          damageTarget?.childAllocation ?? damageTarget?.allocation ?? null
        }
        onSaved={(message) => {
          setDamageTarget(null);
          handleSaved(message);
        }}
      />

      {printList ? (
        <EventEquipmentListPrintView
          eventCode={event.eventCode}
          eventName={event.eventName}
          clientName={event.clientDisplayName}
          venueName={event.venueName}
          venueCityUf={event.venueCityUf}
          eventStartAt={event.eventStartAt}
          eventEndAt={event.eventEndAt}
          departureAt={event.logisticsDepartureAt}
          returnAt={event.logisticsReturnAt}
          list={printList}
        />
      ) : null}
    </div>
  );
}

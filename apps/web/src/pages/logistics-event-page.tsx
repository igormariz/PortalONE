import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  LogisticsAllocation,
  LogisticsAllocationBase,
  LogisticsDemand,
  LogisticsEventDetailResponse,
  LogisticsEventSummary,
} from '@portalone/shared';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  ExternalLink,
  Layers,
  Loader2,
  PackageCheck,
  Plus,
  RefreshCw,
  Trash2,
  Truck,
  Undo2,
  Wrench,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/page-header';
import {
  LogisticsAllocationStatusBadge,
  LogisticsEventStatusBadge,
} from '@/components/logistics/logistics-common';
import {
  LogisticsAllocationDialog,
  LogisticsBundleDialog,
  LogisticsCheckinDialog,
  LogisticsDamageDialog,
  LogisticsDemandDialog,
  LogisticsDemandEditDialog,
  LogisticsWindowDialog,
} from '@/components/logistics/logistics-dialogs';
import {
  WarehouseIntegrityBadge,
  WarehouseKpi,
  WarehouseModelImage,
} from '@/components/warehouse/warehouse-common';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import {
  checkoutAllLogistics,
  checkoutLogisticsAllocation,
  checkinAllLogistics,
  deleteLogisticsAllocation,
  deleteLogisticsBundleGroup,
  deleteLogisticsDemand,
  getLogisticsEvent,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

type TabId = 'demands' | 'expedition';

function isTerminal(event: LogisticsEventSummary): boolean {
  return event.status === 'FINALIZADO' || event.status === 'CANCELADO';
}

function AllocationChildren({
  allocation,
  canManage,
  onDamage,
}: {
  allocation: LogisticsAllocation;
  canManage: boolean;
  onDamage: (
    allocation: LogisticsAllocation,
    child: LogisticsAllocationBase,
  ) => void;
}) {
  if (allocation.children.length === 0) {
    return (
      <p className="mt-2 rounded-lg border border-dashed border-border/70 p-2 text-[11px] text-muted-foreground">
        Sem patrimônios no snapshot deste case.
      </p>
    );
  }

  return (
    <div className="mt-3 space-y-2 border-t border-border/60 pt-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        Snapshot do case
      </p>
      {allocation.children.map((child) => (
        <div
          key={child.id}
          className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/10 px-2.5 py-2"
        >
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-semibold">
              {child.entityCode}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {child.modelName}
              {child.damageNotes ? ` · ${child.damageNotes}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <LogisticsAllocationStatusBadge status={child.status} />
            {child.status === 'RETIRADO' && canManage ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-8 px-2 text-red-700"
                onClick={() => onDamage(allocation, child)}
                aria-label={`Registrar avaria em ${child.entityCode}`}
              >
                <Wrench className="size-3.5" />
                Avaria
              </Button>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}

function AllocationCard({
  allocation,
  canManage,
  canCheckout,
  busy,
  onDeallocate,
  onCheckout,
  onCheckin,
  onDamage,
  compact = false,
}: {
  allocation: LogisticsAllocation;
  canManage: boolean;
  canCheckout: boolean;
  busy: string | null;
  onDeallocate: (allocation: LogisticsAllocation) => void;
  onCheckout: (allocation: LogisticsAllocation) => void;
  onCheckin: (allocation: LogisticsAllocation) => void;
  onDamage: (
    allocation: LogisticsAllocation,
    child?: LogisticsAllocationBase,
  ) => void;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const isCase = allocation.entityType === 'CASE';
  const rootBusy = busy?.startsWith(allocation.id);

  return (
    <div
      data-allocation-id={allocation.id}
      className={cn(
        'min-w-0 rounded-xl border border-border/70 bg-card p-3',
        compact && 'bg-muted/10',
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <WarehouseModelImage
          path={allocation.thumbPath}
          alt={allocation.modelName}
          className="size-10 rounded-md"
          icon={isCase ? 'case' : 'item'}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs font-semibold">
              {allocation.entityCode}
            </span>
            <LogisticsAllocationStatusBadge status={allocation.status} />
            {isCase && allocation.integrityStatus ? (
              <WarehouseIntegrityBadge status={allocation.integrityStatus} />
            ) : null}
          </div>
          <p className="mt-1 truncate text-xs text-muted-foreground">
            {allocation.modelName}
            {allocation.categoryName ? ` · ${allocation.categoryName}` : ''}
          </p>
          {allocation.damageNotes ? (
            <p className="mt-1 text-[11px] text-red-700">
              Avaria: {allocation.damageNotes}
            </p>
          ) : null}
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-muted-foreground">
            {allocation.checkedOutAt ? (
              <span>Saída: {formatDateTime(allocation.checkedOutAt)}</span>
            ) : null}
            {allocation.checkedInAt ? (
              <span>Retorno: {formatDateTime(allocation.checkedInAt)}</span>
            ) : null}
          </div>
        </div>
        {isCase ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            onClick={() => setExpanded((current) => !current)}
            aria-label={
              expanded
                ? `Recolher patrimônios de ${allocation.entityCode}`
                : `Expandir patrimônios de ${allocation.entityCode}`
            }
            aria-expanded={expanded}
          >
            {expanded ? (
              <ChevronUp className="size-4" />
            ) : (
              <ChevronDown className="size-4" />
            )}
          </Button>
        ) : null}
      </div>

      {isCase && expanded ? (
        <AllocationChildren
          allocation={allocation}
          canManage={canManage}
          onDamage={onDamage}
        />
      ) : null}

      {canManage ? (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-border/60 pt-3">
          {allocation.status === 'ALOCADO' ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onDeallocate(allocation)}
                disabled={Boolean(busy)}
              >
                {rootBusy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Undo2 className="size-4" />
                )}
                Desalocar
              </Button>
              {canCheckout ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onCheckout(allocation)}
                  disabled={Boolean(busy)}
                >
                  {rootBusy ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Truck className="size-4" />
                  )}
                  Check-out
                </Button>
              ) : null}
            </>
          ) : null}
          {allocation.status === 'RETIRADO' ? (
            <>
              <Button
                type="button"
                size="sm"
                onClick={() => onCheckin(allocation)}
                disabled={Boolean(busy)}
              >
                {rootBusy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="size-4" />
                )}
                Check-in
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-red-700"
                onClick={() => onDamage(allocation)}
                disabled={Boolean(busy)}
              >
                <Wrench className="size-4" />
                Registrar avaria
              </Button>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function DemandGroupCard({
  demands,
  allocations,
  canManage,
  canCheckout,
  windowDefined,
  terminal,
  busy,
  onAddAllocation,
  onEditDemand,
  onDeleteDemand,
  onDeleteGroup,
  onDeallocate,
  onCheckout,
  onCheckin,
  onDamage,
}: {
  demands: LogisticsDemand[];
  allocations: LogisticsAllocation[];
  canManage: boolean;
  canCheckout: boolean;
  windowDefined: boolean;
  terminal: boolean;
  busy: string | null;
  onAddAllocation: (demand: LogisticsDemand) => void;
  onEditDemand: (demand: LogisticsDemand) => void;
  onDeleteDemand: (demand: LogisticsDemand) => void;
  onDeleteGroup: (bundleGroupId: string) => void;
  onDeallocate: (allocation: LogisticsAllocation) => void;
  onCheckout: (allocation: LogisticsAllocation) => void;
  onCheckin: (allocation: LogisticsAllocation) => void;
  onDamage: (
    allocation: LogisticsAllocation,
    child?: LogisticsAllocationBase,
  ) => void;
}) {
  const bundleGroupId = demands[0]?.bundleGroupId ?? null;
  const bundleName = demands[0]?.sourceBundleName ?? null;
  const groupHasAllocations = demands.some(
    (demand) => demand.allocatedCount > 0,
  );

  return (
    <Card
      data-bundle-group={bundleGroupId ?? undefined}
      className="min-w-0 gap-0 overflow-hidden p-0"
    >
      {bundleGroupId && bundleName ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-muted/20 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Layers className="size-4 shrink-0 text-primary" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{bundleName}</p>
              <p className="text-[11px] text-muted-foreground">
                Grupo de conjunto · {demands.length} linha(s) independentes
              </p>
            </div>
          </div>
          {canManage ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-red-700"
              onClick={() => onDeleteGroup(bundleGroupId)}
              disabled={Boolean(busy) || groupHasAllocations}
              title={
                groupHasAllocations
                  ? 'Desaloque as unidades antes de remover o grupo.'
                  : undefined
              }
            >
              <Trash2 className="size-4" />
              Remover grupo
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="divide-y divide-border/60">
        {demands.map((demand) => {
          const demandAllocations = allocations.filter(
            (allocation) => allocation.demandId === demand.id,
          );
          const canAllocate =
            canManage &&
            !terminal &&
            windowDefined &&
            demand.allocatedCount < demand.quantity;

          return (
            <div key={demand.id} data-demand-id={demand.id} className="min-w-0 p-4">
              <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline">
                      {demand.targetType === 'ITEM_MODEL'
                        ? 'Patrimônio'
                        : 'Case'}
                    </Badge>
                    <p className="min-w-0 truncate text-sm font-medium">
                      {demand.itemModelName ?? demand.caseModelName}
                    </p>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Quantidade planejada: {demand.quantity} · Alocados:{' '}
                    {demand.allocatedCount}
                    {demand.categoryName ? ` · ${demand.categoryName}` : ''}
                  </p>
                  {demand.notes ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {demand.notes}
                    </p>
                  ) : null}
                </div>
                {canManage ? (
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onEditDemand(demand)}
                      disabled={Boolean(busy)}
                    >
                      <Edit3 className="size-4" />
                      Editar
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-red-700"
                      onClick={() => onDeleteDemand(demand)}
                      disabled={Boolean(busy)}
                    >
                      <Trash2 className="size-4" />
                      Remover
                    </Button>
                  </div>
                ) : null}
              </div>

              <div className="mt-3 max-w-md">
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{
                      width: `${
                        demand.quantity > 0
                          ? Math.min(
                              100,
                              Math.round(
                                (demand.allocatedCount / demand.quantity) * 100,
                              ),
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {demand.allocatedCount}/{demand.quantity} unidade(s) alocada(s)
                </p>
              </div>

              <div className="mt-3 space-y-2">
                {demandAllocations.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border/70 p-3 text-[11px] text-muted-foreground">
                    Nenhuma unidade alocada nesta demanda.
                  </p>
                ) : (
                  demandAllocations.map((allocation) => (
                    <AllocationCard
                      key={allocation.id}
                      allocation={allocation}
                      canManage={canManage}
                      canCheckout={canCheckout}
                      busy={busy}
                      onDeallocate={onDeallocate}
                      onCheckout={onCheckout}
                      onCheckin={onCheckin}
                      onDamage={onDamage}
                      compact
                    />
                  ))
                )}
              </div>

              {canManage ? (
                <div className="mt-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onAddAllocation(demand)}
                    disabled={!canAllocate || Boolean(busy)}
                    title={
                      !windowDefined
                        ? 'Defina a janela logística antes de alocar unidades.'
                        : demand.allocatedCount >= demand.quantity
                          ? 'A demanda já está totalmente atendida.'
                          : terminal
                            ? 'Evento finalizado ou cancelado.'
                            : undefined
                    }
                  >
                    <Plus className="size-4" />
                    Alocar unidade
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export function LogisticsEventPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { hasPermission } = useAuth();
  const canViewEvents = ['events:read', 'events:manage'].some((permission) =>
    hasPermission(permission),
  );
  const [detail, setDetail] = useState<LogisticsEventDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>('demands');
  const [busy, setBusy] = useState<string | null>(null);

  const [demandDialog, setDemandDialog] = useState(false);
  const [bundleDialog, setBundleDialog] = useState(false);
  const [windowDialog, setWindowDialog] = useState(false);
  const [allocationDemand, setAllocationDemand] =
    useState<LogisticsDemand | null>(null);
  const [editDemand, setEditDemand] = useState<LogisticsDemand | null>(null);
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
      const response = await getLogisticsEvent(eventId);
      setDetail(response);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  const windowDefined = Boolean(
    detail?.event.logisticsDepartureAt && detail?.event.logisticsReturnAt,
  );
  const terminal = detail ? isTerminal(detail.event) : false;
  const canManage = detail?.canManage ?? false;
  const canCheckout =
    detail?.event.status === 'CONFIRMADO' ||
    detail?.event.status === 'EM_EXECUCAO';

  const groups = useMemo(() => {
    const map = new Map<string, LogisticsDemand[]>();
    for (const demand of detail?.demands ?? []) {
      const key = demand.bundleGroupId ?? `single:${demand.id}`;
      const list = map.get(key) ?? [];
      list.push(demand);
      map.set(key, list);
    }
    return [...map.entries()].map(([key, demands]) => ({ key, demands }));
  }, [detail?.demands]);

  const rootAllocations = detail?.allocations ?? [];
  const allocatedRoots = rootAllocations.filter(
    (allocation) => allocation.status === 'ALOCADO',
  );
  const checkedOutRoots = rootAllocations.filter(
    (allocation) => allocation.status === 'RETIRADO',
  );

  async function runAction(
    key: string,
    action: () => Promise<void>,
    successMessage: string,
  ) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(successMessage);
      await load();
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  async function handleDeallocate(allocation: LogisticsAllocation) {
    if (
      !window.confirm(
        `Desalocar ${allocation.entityCode}? A unidade volta a ficar disponível para outros eventos.`,
      )
    ) {
      return;
    }
    await runAction(
      `${allocation.id}:deallocate`,
      () => deleteLogisticsAllocation(allocation.id),
      `${allocation.entityCode} desalocado.`,
    );
  }

  async function handleCheckout(allocation: LogisticsAllocation) {
    await runAction(
      `${allocation.id}:checkout`,
      () => checkoutLogisticsAllocation(allocation.id),
      `Check-out de ${allocation.entityCode} concluído.`,
    );
  }

  async function handleDeleteDemand(demand: LogisticsDemand) {
    if (
      !window.confirm(
        `Remover a demanda de ${demand.itemModelName ?? demand.caseModelName}?`,
      )
    ) {
      return;
    }
    await runAction(
      `${demand.id}:delete`,
      () => deleteLogisticsDemand(demand.id),
      'Demanda removida.',
    );
  }

  async function handleDeleteGroup(bundleGroupId: string) {
    if (!window.confirm('Remover todas as linhas deste grupo de conjunto?')) {
      return;
    }
    await runAction(
      `${bundleGroupId}:group-delete`,
      () => deleteLogisticsBundleGroup(eventId!, bundleGroupId),
      'Grupo de conjunto removido.',
    );
  }

  async function handleCheckoutAll() {
    if (!eventId) return;
    await runAction(
      'checkout-all',
      () => checkoutAllLogistics(eventId),
      'Check-out de todas as unidades alocadas concluído.',
    );
  }

  async function handleCheckinAll() {
    if (!eventId) return;
    await runAction(
      'checkin-all',
      () => checkinAllLogistics(eventId),
      'Check-in de todas as unidades em campo concluído.',
    );
  }

  function handleSaved(message: string) {
    setNotice(message);
    void load();
  }

  if (loading && !detail) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="text-center">
          <Truck className="mx-auto size-8 animate-pulse text-muted-foreground" />
          <p className="mt-2 text-sm text-muted-foreground">
            Carregando logística do evento...
          </p>
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="space-y-4">
        <Button asChild variant="outline" size="sm">
          <Link to="/logistica">
            <ArrowLeft className="size-4" />
            Voltar
          </Link>
        </Button>
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error ?? 'Evento não encontrado.'}
        </div>
      </div>
    );
  }

  const event = detail.event;

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        title={`${event.eventCode} · ${event.name}`}
        description={`${event.clientDisplayName} · ${event.venueName} · ${event.venueCityUf}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void load()}
              disabled={loading}
            >
              <RefreshCw className={loading ? 'size-4 animate-spin' : 'size-4'} />
              Atualizar
            </Button>
            {canViewEvents ? (
              <Button asChild variant="outline" size="sm">
                <Link to={`/eventos/${event.id}`}>
                  <ExternalLink className="size-4" />
                  Abrir evento
                </Link>
              </Button>
            ) : null}
            {canManage ? (
              <Button
                type="button"
                size="sm"
                onClick={() => setWindowDialog(true)}
              >
                <CalendarClock className="size-4" />
                Janela logística
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link to="/logistica">
            <ArrowLeft className="size-4" />
            Voltar para Logística
          </Link>
        </Button>
        <LogisticsEventStatusBadge status={event.status} />
        {windowDefined ? (
          <Badge variant="outline" className="max-w-full truncate">
            {formatDateTime(event.logisticsDepartureAt)} →{' '}
            {formatDateTime(event.logisticsReturnAt)}
          </Badge>
        ) : (
          <Badge variant="warning">Janela logística pendente</Badge>
        )}
      </div>

      {!windowDefined ? (
        <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-medium">Defina a janela logística antes de alocar</p>
            <p className="mt-1 text-xs leading-5">
              Demandas e conjuntos podem ser planejados agora. A reserva física
              de patrimônios e cases exige saída e retorno do armazém definidos.
            </p>
            {canManage ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2 border-amber-300 bg-white/80"
                onClick={() => setWindowDialog(true)}
              >
                Definir janela
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        <WarehouseKpi label="Demandados" value={event.counts.demandedUnits} />
        <WarehouseKpi
          label="Alocados"
          value={event.counts.allocatedUnits}
          tone="success"
        />
        <WarehouseKpi
          label="Em campo"
          value={event.counts.checkedOutUnits}
          tone="warning"
        />
        <WarehouseKpi
          label="Avariados"
          value={event.counts.damagedUnits}
          tone="danger"
        />
      </div>

      <div className="min-w-0">
        <div
          role="tablist"
          aria-label="Seções da logística do evento"
          className="grid w-full grid-cols-2 gap-1 rounded-xl border border-border/70 bg-muted/20 p-1 sm:w-fit"
        >
          {[
            { id: 'demands' as const, label: 'Demandas & Separação' },
            { id: 'expedition' as const, label: 'Expedição & Retorno' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={cn(
                'min-h-11 rounded-lg px-3 text-xs font-medium sm:text-sm',
                tab === item.id
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-muted',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'demands' ? (
        <div className="min-w-0 space-y-4">
          {canManage && !terminal ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={() => setDemandDialog(true)}
                disabled={Boolean(busy)}
              >
                <Plus className="size-4" />
                Adicionar Equipamento / Case
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setBundleDialog(true)}
                disabled={Boolean(busy)}
              >
                <Layers className="size-4" />
                Aplicar Conjunto (Kit)
              </Button>
            </div>
          ) : null}

          {groups.length === 0 ? (
            <Card className="items-center justify-center py-12 text-center">
              <PackageCheck className="size-8 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium">
                Nenhuma demanda planejada
              </p>
              <p className="mt-1 max-w-md text-xs text-muted-foreground">
                Adicione equipamentos, cases ou aplique um conjunto para iniciar a
                separação deste evento.
              </p>
            </Card>
          ) : (
            groups.map((group) => (
              <DemandGroupCard
                key={group.key}
                demands={group.demands}
                allocations={rootAllocations}
                canManage={canManage}
                canCheckout={canCheckout}
                windowDefined={windowDefined}
                terminal={terminal}
                busy={busy}
                onAddAllocation={(demand) => setAllocationDemand(demand)}
                onEditDemand={(demand) => setEditDemand(demand)}
                onDeleteDemand={(demand) => void handleDeleteDemand(demand)}
                onDeleteGroup={(id) => void handleDeleteGroup(id)}
                onDeallocate={(allocation) => void handleDeallocate(allocation)}
                onCheckout={(allocation) => void handleCheckout(allocation)}
                onCheckin={(allocation) => setCheckinAllocation(allocation)}
                onDamage={(allocation, childAllocation) =>
                  setDamageTarget({ allocation, childAllocation })
                }
              />
            ))
          )}
        </div>
      ) : (
        <div className="min-w-0 space-y-4">
          {canManage && !terminal ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={() => void handleCheckoutAll()}
                disabled={
                  allocatedRoots.length === 0 || !canCheckout || Boolean(busy)
                }
                title={
                  !canCheckout
                    ? 'O evento precisa estar confirmado ou em execução.'
                    : undefined
                }
              >
                {busy === 'checkout-all' ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Truck className="size-4" />
                )}
                Check-out de todos os alocados
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleCheckinAll()}
                disabled={checkedOutRoots.length === 0 || Boolean(busy)}
              >
                {busy === 'checkin-all' ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="size-4" />
                )}
                Check-in de todos os retirados
              </Button>
            </div>
          ) : null}

          {rootAllocations.length === 0 ? (
            <Card className="items-center justify-center py-12 text-center">
              <Truck className="size-8 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium">
                Nenhuma unidade alocada
              </p>
              <p className="mt-1 max-w-md text-xs text-muted-foreground">
                Aloque unidades na aba de separação para liberar a expedição.
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {rootAllocations.map((allocation) => (
                <AllocationCard
                  key={allocation.id}
                  allocation={allocation}
                  canManage={canManage}
                  canCheckout={canCheckout}
                  busy={busy}
                  onDeallocate={(item) => void handleDeallocate(item)}
                  onCheckout={(item) => void handleCheckout(item)}
                  onCheckin={(item) => setCheckinAllocation(item)}
                  onDamage={(item, childAllocation) =>
                    setDamageTarget({ allocation: item, childAllocation })
                  }
                />
              ))}
            </div>
          )}
        </div>
      )}

      <LogisticsDemandDialog
        open={demandDialog}
        onOpenChange={setDemandDialog}
        eventId={event.id}
        onSaved={handleSaved}
      />
      <LogisticsBundleDialog
        open={bundleDialog}
        onOpenChange={setBundleDialog}
        eventId={event.id}
        onSaved={handleSaved}
      />
      <LogisticsAllocationDialog
        open={Boolean(allocationDemand)}
        onOpenChange={(open) => {
          if (!open) setAllocationDemand(null);
        }}
        eventId={event.id}
        demand={allocationDemand}
        onSaved={(message) => {
          setAllocationDemand(null);
          handleSaved(message);
        }}
      />
      <LogisticsDemandEditDialog
        open={Boolean(editDemand)}
        onOpenChange={(open) => {
          if (!open) setEditDemand(null);
        }}
        demand={editDemand}
        onSaved={(message) => {
          setEditDemand(null);
          handleSaved(message);
        }}
      />
      <LogisticsWindowDialog
        open={windowDialog}
        onOpenChange={setWindowDialog}
        event={event}
        onSaved={(message) => {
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
    </div>
  );
}

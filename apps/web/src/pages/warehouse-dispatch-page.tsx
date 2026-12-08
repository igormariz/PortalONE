import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  LogisticsAllocation,
  LogisticsAllocationBase,
  LogisticsDemand,
  WarehouseDispatchEventDetailResponse,
} from '@portalone/shared';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Layers,
  Loader2,
  PackageCheck,
  Plus,
  RefreshCw,
  ScanLine,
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
import { BulkQuantityPanel } from '@/components/warehouse/bulk-quantity-panel';
import {
  LogisticsAllocationStatusBadge,
  WarehouseDispatchStatusBadge,
} from '@/components/logistics/logistics-common';
import {
  LogisticsAllocationDialog,
  LogisticsCheckinDialog,
  LogisticsDamageDialog,
} from '@/components/logistics/logistics-dialogs';
import {
  WarehouseIntegrityBadge,
  WarehouseKpi,
  WarehouseModelImage,
} from '@/components/warehouse/warehouse-common';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import {
  checkinAllLogistics,
  checkoutAllLogistics,
  checkoutLogisticsAllocation,
  deleteLogisticsAllocation,
  getWarehouseDispatchEvent,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

function isTerminal(status: string): boolean {
  return status === 'FINALIZADO' || status === 'CANCELADO';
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

function DemandCard({
  demand,
  allocations,
  canManage,
  canCheckout,
  windowDefined,
  terminal,
  busy,
  onAddAllocation,
  onDeallocate,
  onCheckout,
  onCheckin,
  onDamage,
}: {
  demand: LogisticsDemand;
  allocations: LogisticsAllocation[];
  canManage: boolean;
  canCheckout: boolean;
  windowDefined: boolean;
  terminal: boolean;
  busy: string | null;
  onAddAllocation: (demand: LogisticsDemand) => void;
  onDeallocate: (allocation: LogisticsAllocation) => void;
  onCheckout: (allocation: LogisticsAllocation) => void;
  onCheckin: (allocation: LogisticsAllocation) => void;
  onDamage: (
    allocation: LogisticsAllocation,
    child?: LogisticsAllocationBase,
  ) => void;
}) {
  const canAllocate =
    canManage &&
    !terminal &&
    windowDefined &&
    demand.allocatedCount < demand.quantity;

  return (
    <div data-demand-id={demand.id} className="min-w-0 p-4">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">
              {demand.targetType === 'ITEM_MODEL' ? 'Patrimônio' : 'Case'}
            </Badge>
            {!demand.trackByAsset ? (
              <Badge variant="warning">Por quantidade</Badge>
            ) : null}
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
            <p className="mt-1 text-xs text-muted-foreground">{demand.notes}</p>
          ) : null}
        </div>
        <div className="text-[11px] text-muted-foreground sm:text-right">
          <p>Estoque: {demand.operationalStock}</p>
          <p>Reservado: {demand.reservedByOtherEvents}</p>
          <p
            className={
              demand.availableForEvent <= 0 ? 'text-amber-700' : undefined
            }
          >
            Disponível: {demand.availableForEvent}
          </p>
        </div>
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
          {demand.allocatedCount}/{demand.quantity} unidade(s) separada(s)
        </p>
      </div>

      <div className="mt-3 space-y-2">
        {allocations.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border/70 p-3 text-[11px] text-muted-foreground">
            Nenhuma unidade separada nesta demanda.
          </p>
        ) : (
          allocations.map((allocation) => (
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
                ? 'A janela logística precisa estar definida.'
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
}

export function WarehouseDispatchPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { hasPermission } = useAuth();
  const canViewEvents = ['events:read', 'events:manage'].some((permission) =>
    hasPermission(permission),
  );
  const [detail, setDetail] =
    useState<WarehouseDispatchEventDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [bulkMode, setBulkMode] = useState<'CHECKOUT' | 'CHECKIN'>('CHECKOUT');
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
      setDetail(await getWarehouseDispatchEvent(eventId));
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const event = detail?.event;
  const terminal = event ? isTerminal(event.eventStatus) : false;
  const canManage = detail?.canManage ?? false;
  const windowDefined = Boolean(
    event?.logisticsDepartureAt && event?.logisticsReturnAt,
  );
  const canCheckout =
    event?.eventStatus === 'CONFIRMADO' ||
    event?.eventStatus === 'EM_EXECUCAO';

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
            Carregando expedição do evento...
          </p>
        </div>
      </div>
    );
  }

  if (!detail || !event) {
    return (
      <div className="space-y-4">
        <Button asChild variant="outline" size="sm">
          <Link to="/armazem?tab=expedicao">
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

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        title={`${event.eventCode} · ${event.eventName}`}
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
              <RefreshCw
                className={loading ? 'size-4 animate-spin' : 'size-4'}
              />
              Atualizar
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to={`/armazem/expedicao/${event.eventId}/conferencia`}>
                <ScanLine className="size-4" />
                Abrir Conferência (QR / Leitor)
              </Link>
            </Button>
            {canViewEvents ? (
              <Button asChild variant="outline" size="sm">
                <Link to={`/eventos/${event.eventId}`}>
                  <ExternalLink className="size-4" />
                  Abrir evento
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link to="/armazem?tab=expedicao">
            <ArrowLeft className="size-4" />
            Voltar para Expedição
          </Link>
        </Button>
        <WarehouseDispatchStatusBadge status={event.dispatchStatus} />
        {windowDefined ? (
          <Badge variant="outline" className="max-w-full truncate">
            {formatDateTime(event.logisticsDepartureAt)} →{' '}
            {formatDateTime(event.logisticsReturnAt)}
          </Badge>
        ) : (
          <Badge variant="warning">Janela logística pendente</Badge>
        )}
        {detail.listRevisedAfterSend ? (
          <Badge variant="warning">Lista revisada após envio</Badge>
        ) : null}
      </div>

      {detail.listRevisedAfterSend ? (
        <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-medium">Lista revisada pela Logística</p>
            <p className="mt-1 text-xs leading-5">
              Confira a versão mais recente dos modelos e quantidades antes de
              concluir a separação.
            </p>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-5">
        <WarehouseKpi label="Demandados" value={event.demandedUnits} />
        <WarehouseKpi
          label="Separados"
          value={event.allocatedUnits}
          tone="success"
        />
        <WarehouseKpi
          label="Em campo"
          value={event.checkedOutUnits}
          tone="warning"
        />
        <WarehouseKpi label="Devolvidos" value={event.returnedUnits} />
        <WarehouseKpi
          label="Avariados"
          value={event.damagedUnits}
          tone="danger"
        />
      </div>

      <Card className="min-w-0 gap-0 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold">Itens por quantidade</p>
            <p className="text-[11px] text-muted-foreground">
              Modelos sem controle por patrimônio, conferidos por nome e
              quantidade.
            </p>
          </div>
          <div className="grid w-full grid-cols-2 gap-1 rounded-xl border border-border/70 bg-muted/20 p-1 sm:w-fit">
            {[
              { id: 'CHECKOUT' as const, label: 'Saída (Check-out)' },
              { id: 'CHECKIN' as const, label: 'Retorno (Check-in)' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setBulkMode(item.id)}
                aria-pressed={bulkMode === item.id}
                className={cn(
                  'min-h-10 rounded-lg px-3 text-xs font-medium',
                  bulkMode === item.id
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-3">
          <BulkQuantityPanel
            demands={detail.demands}
            mode={bulkMode}
            canManage={canManage}
            onSaved={handleSaved}
          />
        </div>
      </Card>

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

      {groups.length === 0 ? (
        <Card className="items-center justify-center py-12 text-center">
          <PackageCheck className="size-8 text-muted-foreground" />
          <p className="mt-2 text-sm font-medium">
            Nenhuma demanda nesta lista
          </p>
          <p className="mt-1 max-w-md text-xs text-muted-foreground">
            A Logística ainda não adicionou modelos e quantidades a este evento.
          </p>
        </Card>
      ) : (
        groups.map((group) => {
          const kitGroupId = group.demands[0]?.bundleGroupId ?? null;
          const kitName = group.demands[0]?.sourceBundleName ?? null;

          return (
            <Card
              key={group.key}
              data-kit-group={kitGroupId ?? undefined}
              className="min-w-0 gap-0 overflow-hidden p-0"
            >
              {kitGroupId && kitName ? (
                <div className="flex min-w-0 items-center gap-2 border-b border-border/70 bg-muted/20 px-4 py-3">
                  <Layers className="size-4 shrink-0 text-primary" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{kitName}</p>
                    <p className="text-[11px] text-muted-foreground">
                      Kit · {group.demands.length} linha(s) independentes
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="divide-y divide-border/60">
                {group.demands.map((demand) => (
                  <DemandCard
                    key={demand.id}
                    demand={demand}
                    allocations={rootAllocations.filter(
                      (allocation) => allocation.demandId === demand.id,
                    )}
                    canManage={canManage}
                    canCheckout={canCheckout}
                    windowDefined={windowDefined}
                    terminal={terminal}
                    busy={busy}
                    onAddAllocation={setAllocationDemand}
                    onDeallocate={(allocation) =>
                      void handleDeallocate(allocation)
                    }
                    onCheckout={(allocation) => void handleCheckout(allocation)}
                    onCheckin={setCheckinAllocation}
                    onDamage={(allocation, childAllocation) =>
                      setDamageTarget({ allocation, childAllocation })
                    }
                  />
                ))}
              </div>
            </Card>
          );
        })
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

      {notice ? (
        <div
          role="status"
          className="fixed right-4 bottom-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 shadow-lg"
        >
          <span className="min-w-0">{notice}</span>
          <button
            type="button"
            className="shrink-0 text-xs underline"
            onClick={() => setNotice(null)}
          >
            Fechar
          </button>
        </div>
      ) : null}
    </div>
  );
}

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
  ChevronDown,
  ChevronUp,
  Edit3,
  ExternalLink,
  Layers,
  Loader2,
  PackageCheck,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Truck,
  Undo2,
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
  LogisticsListStatusBadge,
} from '@/components/logistics/logistics-common';
import {
  LogisticsDemandDialog,
  LogisticsDemandEditDialog,
  LogisticsKitApplyDialog,
  LogisticsWindowDialog,
} from '@/components/logistics/logistics-dialogs';
import {
  WarehouseIntegrityBadge,
  WarehouseKpi,
  WarehouseModelImage,
} from '@/components/warehouse/warehouse-common';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import {
  deleteLogisticsDemand,
  deleteLogisticsKitGroup,
  getLogisticsEvent,
  returnLogisticsListToDraft,
  sendLogisticsListToWarehouse,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

type TabId = 'list' | 'tracking';

function isTerminal(event: LogisticsEventSummary): boolean {
  return event.status === 'FINALIZADO' || event.status === 'CANCELADO';
}

function AvailabilitySummary({ demand }: { demand: LogisticsDemand }) {
  return (
    <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-muted-foreground sm:grid-cols-4">
      <span>Estoque: {demand.operationalStock}</span>
      <span>Reservado: {demand.reservedByOtherEvents}</span>
      <span
        className={
          demand.availableForEvent <= 0 ? 'text-amber-700' : undefined
        }
      >
        Disponível: {demand.availableForEvent}
      </span>
      <span className={demand.shortage > 0 ? 'text-red-700' : undefined}>
        Faltando: {demand.shortage}
      </span>
    </div>
  );
}

function ReadonlyAllocationChildren({
  allocation,
}: {
  allocation: LogisticsAllocation;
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
      {allocation.children.map((child: LogisticsAllocationBase) => (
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
          <LogisticsAllocationStatusBadge status={child.status} />
        </div>
      ))}
    </div>
  );
}

function ReadonlyAllocationCard({
  allocation,
}: {
  allocation: LogisticsAllocation;
}) {
  const [expanded, setExpanded] = useState(false);
  const isCase = allocation.entityType === 'CASE';

  return (
    <div
      data-allocation-id={allocation.id}
      className="min-w-0 rounded-xl border border-border/70 bg-card p-3"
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
          {allocation.warehouse ? (
            <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
              {allocation.warehouse.name} · {allocation.warehouse.city}/
              {allocation.warehouse.state}
            </p>
          ) : null}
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
        <ReadonlyAllocationChildren allocation={allocation} />
      ) : null}
    </div>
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
  const [tab, setTab] = useState<TabId>('list');
  const [busy, setBusy] = useState<string | null>(null);

  const [demandDialog, setDemandDialog] = useState(false);
  const [kitDialog, setKitDialog] = useState(false);
  const [windowDialog, setWindowDialog] = useState(false);
  const [editDemand, setEditDemand] = useState<LogisticsDemand | null>(null);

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

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const windowDefined = Boolean(
    detail?.event.logisticsDepartureAt && detail?.event.logisticsReturnAt,
  );
  const terminal = detail ? isTerminal(detail.event) : false;
  const canManage = detail?.canManage ?? false;
  const listSent = detail?.event.logisticsListStatus === 'ENVIADA';
  const activeAllocations = (detail?.allocations ?? []).filter(
    (allocation) =>
      allocation.status === 'ALOCADO' || allocation.status === 'RETIRADO',
  );
  const hasBulkInField = (detail?.demands ?? []).some(
    (demand) =>
      !demand.trackByAsset &&
      (demand.bulkCheckout?.checkedOutQuantity ?? 0) >
        (demand.bulkCheckout?.checkedInQuantity ?? 0) +
          (demand.bulkCheckout?.damagedOrMissingQuantity ?? 0),
  );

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

  async function handleDeleteGroup(kitGroupId: string) {
    if (!window.confirm('Remover todas as linhas deste kit?')) {
      return;
    }
    await runAction(
      `${kitGroupId}:group-delete`,
      () => deleteLogisticsKitGroup(eventId!, kitGroupId),
      'Kit removido da lista.',
    );
  }

  async function handleSendList() {
    if (!eventId) return;
    if (
      !window.confirm(
        'Enviar a lista de reserva ao Armazém? O Armazém poderá iniciar a separação.',
      )
    ) {
      return;
    }
    await runAction(
      'send-list',
      () => sendLogisticsListToWarehouse(eventId),
      'Lista enviada ao Armazém.',
    );
  }

  async function handleReturnToDraft() {
    if (!eventId) return;
    if (
      !window.confirm(
        'Voltar a lista para rascunho? O Armazém deixará de ver esta lista até novo envio.',
      )
    ) {
      return;
    }
    await runAction(
      'return-to-draft',
      () => returnLogisticsListToDraft(eventId),
      'Lista devolvida para rascunho.',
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
              <RefreshCw
                className={loading ? 'size-4 animate-spin' : 'size-4'}
              />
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
        <LogisticsListStatusBadge status={event.logisticsListStatus} />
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
            <p className="font-medium">
              Defina a janela logística antes de enviar a lista
            </p>
            <p className="mt-1 text-xs leading-5">
              A lista de modelos e quantidades pode ser planejada agora. O envio
              ao Armazém exige saída e retorno definidos.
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

      {detail.listRevisedAfterSend ? (
        <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-medium">Lista revisada após o envio</p>
            <p className="mt-1 text-xs leading-5">
              A Logística alterou a lista depois de enviá-la ao Armazém. O
              Armazém deve conferir a versão mais recente antes de concluir a
              separação.
            </p>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        <WarehouseKpi label="Demandados" value={event.counts.demandedUnits} />
        <WarehouseKpi
          label="Alocados pelo Armazém"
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
            { id: 'list' as const, label: 'Lista de reserva' },
            { id: 'tracking' as const, label: 'Acompanhamento' },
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

      {tab === 'list' ? (
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap gap-2">
            {canManage && !terminal ? (
              <>
                <Button
                  type="button"
                  onClick={() => setDemandDialog(true)}
                  disabled={Boolean(busy)}
                >
                  <Plus className="size-4" />
                  Adicionar equipamento / case
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setKitDialog(true)}
                  disabled={Boolean(busy)}
                >
                  <Layers className="size-4" />
                  Aplicar kit
                </Button>
              </>
            ) : null}
            {canManage && !terminal ? (
              listSent ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleReturnToDraft()}
                  disabled={
                    Boolean(busy) ||
                    activeAllocations.length > 0 ||
                    hasBulkInField
                  }
                  title={
                    activeAllocations.length > 0 || hasBulkInField
                      ? 'O Armazém já iniciou a separação ou há saída por quantidade. Conclua o retorno antes de voltar a lista para rascunho.'
                      : undefined
                  }
                >
                  {busy === 'return-to-draft' ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Undo2 className="size-4" />
                  )}
                  Voltar para rascunho
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={() => void handleSendList()}
                  disabled={
                    Boolean(busy) ||
                    !windowDefined ||
                    (detail.demands.length === 0)
                  }
                  title={
                    !windowDefined
                      ? 'Defina a janela logística antes de enviar.'
                      : detail.demands.length === 0
                        ? 'Adicione ao menos uma demanda antes de enviar.'
                        : undefined
                  }
                >
                  {busy === 'send-list' ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Send className="size-4" />
                  )}
                  Enviar ao Armazém
                </Button>
              )
            ) : null}
          </div>

          <div className="rounded-xl border border-border/70 bg-muted/10 p-3 text-xs text-muted-foreground">
            {listSent ? (
              <p>
                Lista enviada ao Armazém
                {event.logisticsListSentAt
                  ? ` em ${formatDateTime(event.logisticsListSentAt)}`
                  : ''}
                . Alterações na lista são registradas no histórico e sinalizadas
                ao Armazém.
              </p>
            ) : (
              <p>
                A lista está em rascunho. O Armazém só recebe os modelos e
                quantidades depois do envio.
              </p>
            )}
          </div>

          {groups.length === 0 ? (
            <Card className="items-center justify-center py-12 text-center">
              <PackageCheck className="size-8 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium">
                Nenhuma demanda planejada
              </p>
              <p className="mt-1 max-w-md text-xs text-muted-foreground">
                Adicione equipamentos, cases ou aplique um kit para montar a
                lista de reserva deste evento.
              </p>
            </Card>
          ) : (
            groups.map((group) => {
              const kitGroupId = group.demands[0]?.bundleGroupId ?? null;
              const kitName = group.demands[0]?.sourceBundleName ?? null;
              const groupHasAllocations = group.demands.some(
                (demand) =>
                  demand.allocatedCount > 0 ||
                  (demand.bulkCheckout?.checkedOutQuantity ?? 0) > 0,
              );

              return (
                <Card
                  key={group.key}
                  data-kit-group={kitGroupId ?? undefined}
                  className="min-w-0 gap-0 overflow-hidden p-0"
                >
                  {kitGroupId && kitName ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-muted/20 px-4 py-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <Layers className="size-4 shrink-0 text-primary" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {kitName}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Kit · {group.demands.length} linha(s) independentes
                          </p>
                        </div>
                      </div>
                      {canManage ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-red-700"
                          onClick={() => void handleDeleteGroup(kitGroupId)}
                          disabled={
                            Boolean(busy) ||
                            groupHasAllocations ||
                            activeAllocations.length > 0
                          }
                          title={
                            groupHasAllocations
                              ? 'O Armazém já alocou unidades deste kit. Não é possível remover o grupo.'
                              : undefined
                          }
                        >
                          <Trash2 className="size-4" />
                          Remover kit
                        </Button>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="divide-y divide-border/60">
                    {group.demands.map((demand) => (
                      <div
                        key={demand.id}
                        data-demand-id={demand.id}
                        className="min-w-0 p-4"
                      >
                        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant="outline">
                                {demand.targetType === 'ITEM_MODEL'
                                  ? 'Patrimônio'
                                  : 'Case'}
                              </Badge>
                              {!demand.trackByAsset ? (
                                <Badge variant="warning">Por quantidade</Badge>
                              ) : null}
                              <p className="min-w-0 truncate text-sm font-medium">
                                {demand.itemModelName ?? demand.caseModelName}
                              </p>
                            </div>
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              Quantidade planejada: {demand.quantity} · Alocados
                              pelo Armazém: {demand.allocatedCount}
                              {demand.categoryName
                                ? ` · ${demand.categoryName}`
                                : ''}
                            </p>
                            {!demand.trackByAsset ? (
                              <p className="mt-0.5 text-[11px] text-muted-foreground">
                                Saída por quantidade:{' '}
                                {demand.bulkCheckout?.checkedOutQuantity ?? 0}/
                                {demand.quantity} · Devolvidos{' '}
                                {demand.bulkCheckout?.checkedInQuantity ?? 0} ·
                                Faltantes/avariados{' '}
                                {demand.bulkCheckout?.damagedOrMissingQuantity ??
                                  0}
                              </p>
                            ) : null}
                            {demand.notes ? (
                              <p className="mt-1 text-xs text-muted-foreground">
                                {demand.notes}
                              </p>
                            ) : null}
                            <AvailabilitySummary demand={demand} />
                          </div>
                          {canManage ? (
                            <div className="flex shrink-0 flex-wrap gap-1.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setEditDemand(demand)}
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
                                onClick={() => void handleDeleteDemand(demand)}
                                disabled={
                                  Boolean(busy) ||
                                  demand.allocatedCount > 0 ||
                                  (demand.bulkCheckout?.checkedOutQuantity ??
                                    0) > 0
                                }
                                title={
                                  demand.allocatedCount > 0 ||
                                  (demand.bulkCheckout?.checkedOutQuantity ??
                                    0) > 0
                                    ? 'O Armazém já registrou unidades desta demanda.'
                                    : undefined
                                }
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
                                          (demand.allocatedCount /
                                            demand.quantity) *
                                            100,
                                        ),
                                      )
                                    : 0
                                }%`,
                              }}
                            />
                          </div>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            {demand.allocatedCount}/{demand.quantity}{' '}
                            unidade(s) separada(s) pelo Armazém
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              );
            })
          )}
        </div>
      ) : (
        <div className="min-w-0 space-y-4">
          <div className="rounded-xl border border-border/70 bg-muted/10 p-3 text-xs text-muted-foreground">
            A separação, o check-out, o check-in e as avarias são registrados
            pelo Armazém. Esta visão é somente de acompanhamento.
          </div>

          {activeAllocations.length === 0 ? (
            <Card className="items-center justify-center py-12 text-center">
              <Truck className="size-8 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium">
                Nenhuma unidade separada
              </p>
              <p className="mt-1 max-w-md text-xs text-muted-foreground">
                O Armazém ainda não alocou unidades para esta lista de reserva.
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {activeAllocations.map((allocation) => (
                <ReadonlyAllocationCard
                  key={allocation.id}
                  allocation={allocation}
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
      <LogisticsKitApplyDialog
        open={kitDialog}
        onOpenChange={setKitDialog}
        eventId={event.id}
        onSaved={handleSaved}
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

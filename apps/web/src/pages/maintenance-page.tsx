import { useCallback, useEffect, useState } from 'react';
import type {
  MaintenanceKpi,
  MaintenanceOrderDetail,
  MaintenanceOrderListItem,
  MaintenanceOrderListQuery,
  MaintenanceOrdersResponse,
  MaintenanceOptionsResponse,
} from '@portalone/shared';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Clock3,
  ExternalLink,
  Plus,
  RefreshCw,
  Search,
  Wrench,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { usePermission } from '@/auth/use-permission';
import {
  CreateMaintenanceOrderDialog,
} from '@/components/maintenance/create-maintenance-order-dialog';
import {
  MAINTENANCE_ORIGIN_LABELS,
  MAINTENANCE_TYPE_SHORT_LABELS,
  MaintenanceItemImage,
  MaintenanceStatusBadge,
  PersonProfileBadges,
  formatDateOnly,
} from '@/components/maintenance/maintenance-shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import {
  StudioKpiCard,
  StudioPageHeader,
} from '@/components/ui/studio-primitives';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { formatCurrencyCents, formatDateShort, getErrorMessage } from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  getMaintenanceOptions,
  listMaintenanceOrders,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

type StatusFilter = MaintenanceOrderListQuery['status'];
type TypeFilter = MaintenanceOrderListQuery['maintenanceType'];
type OriginFilter = MaintenanceOrderListQuery['origin'];

const STATUS_FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'ALL', label: 'Todas' },
  { value: 'OPEN', label: 'Aguardando avaliação' },
  { value: 'IN_PROGRESS', label: 'Em manutenção' },
  { value: 'RESOLVED', label: 'Concluídas' },
  { value: 'DISCARDED', label: 'Baixadas' },
];

const EMPTY_KPIS: MaintenanceKpi = {
  openCount: 0,
  inProgressCount: 0,
  externalCount: 0,
  overdueReturnCount: 0,
  resolvedLast30DaysCount: 0,
  totalOpenCostCents: 0,
  totalPeriodCostCents: 0,
};

function originLabel(order: MaintenanceOrderListItem): string {
  if (order.origin === 'RETURN_CHECK' && order.sourceEvent) {
    return `Retorno · ${order.sourceEvent.eventCode}`;
  }
  return MAINTENANCE_ORIGIN_LABELS[order.origin];
}

function expectedLabel(order: MaintenanceOrderListItem): string | null {
  if (order.maintenanceType !== 'EXTERNAL' || !order.expectedReturnDate) {
    return null;
  }
  const label = `Previsão: ${formatDateOnly(order.expectedReturnDate)}`;
  return order.isOverdue ? `${label} · atrasada` : label;
}

export function MaintenancePage() {
  const navigate = useNavigate();
  const canManage = usePermission('maintenance:manage');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [maintenanceType, setMaintenanceType] = useState<TypeFilter>('ALL');
  const [origin, setOrigin] = useState<OriginFilter>('ALL');
  const [unitId, setUnitId] = useState('');
  const [costCenterUnitId, setCostCenterUnitId] = useState('');
  const [data, setData] = useState<MaintenanceOrdersResponse | null>(null);
  const [options, setOptions] = useState<MaintenanceOptionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const response = await listMaintenanceOrders({
          search: debouncedSearch.trim() || undefined,
          status,
          maintenanceType,
          origin,
          unitId: unitId || undefined,
          costCenterUnitId: costCenterUnitId || undefined,
          limit: 100,
        });
        setData(response);
      } catch (caught) {
        if (!silent) setError(getErrorMessage(caught));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [
      debouncedSearch,
      status,
      maintenanceType,
      origin,
      unitId,
      costCenterUnitId,
    ],
  );

  useEffect(() => {
    void load();
  }, [load, refreshTick]);

  useEffect(() => {
    void getMaintenanceOptions()
      .then(setOptions)
      .catch(() => null);
  }, []);

  useRealtimeSubscription({
    domains: [
      'maintenance',
      'warehouse',
      'logistics_events',
      'events',
      'equipment_lists',
      'warehouse_inventory',
    ],
    debounceMs: 150,
    onEvent: () => {
      void load(true);
    },
  });

  const items = data?.items ?? [];
  const kpis = data?.kpis ?? EMPTY_KPIS;

  function handleCreated(order: MaintenanceOrderDetail) {
    setNotice(
      `Ordem de serviço ${order.orderCode} aberta. O item está em manutenção e indisponível na Logística.`,
    );
    setError(null);
    setRefreshTick((current) => current + 1);
  }

  return (
    <div className="min-w-0 space-y-5 pb-8">
      <StudioPageHeader
        eyebrow="MANUTENÇÃO DE EQUIPAMENTOS & CONTROLE DE CUSTOS"
        title="Manutenção"
        subtitle="Acompanhe ordens de serviço abertas pela Conferência de retorno ou abertura manual, com assistência externa, custos e histórico de cada item."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => setRefreshTick((current) => current + 1)}
            >
              <RefreshCw className="size-4" />
              Atualizar
            </Button>
            {canManage ? (
              <Button
                type="button"
                size="sm"
                className="rounded-full"
                onClick={() => setCreateOpen(true)}
                data-maintenance-new-order="true"
              >
                <Plus className="size-4" />
                Nova O.S. manual
              </Button>
            ) : null}
          </>
        }
      />

      {notice ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-sm text-emerald-900">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded-md px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
          >
            Fechar
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <span>{error}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void load()}
          >
            Tentar novamente
          </Button>
        </div>
      ) : null}

      <section className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StudioKpiCard
          label="Aguardando avaliação"
          value={kpis.openCount}
          caption="O.S. abertas aguardando início"
          tone="amber"
          icon={<Clock3 className="size-4" />}
        />
        <StudioKpiCard
          label="Em manutenção"
          value={kpis.inProgressCount}
          caption="O.S. em atendimento"
          tone="blue"
          icon={<Wrench className="size-4" />}
        />
        <StudioKpiCard
          label="Em assistência externa"
          value={kpis.externalCount}
          caption={
            kpis.overdueReturnCount > 0
              ? `${kpis.overdueReturnCount} com previsão de retorno vencida`
              : 'Sem previsões vencidas'
          }
          tone={kpis.overdueReturnCount > 0 ? 'rose' : 'default'}
          icon={<ExternalLink className="size-4" />}
        />
        <StudioKpiCard
          label="Custo total das O.S."
          value={formatCurrencyCents(kpis.totalOpenCostCents)}
          caption={`Últimos 30 dias: ${formatCurrencyCents(kpis.totalPeriodCostCents)}`}
          tone="emerald"
          icon={<Banknote className="size-4" />}
        />
      </section>

      <section className="sv-glass-bar min-w-0 space-y-3 rounded-2xl p-3.5">
        <div className="grid min-w-0 gap-2 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por O.S. (1), código do item (1), nome, assistência ou evento..."
              className="pl-9"
              aria-label="Buscar ordens de serviço"
            />
          </div>
          <Select
            value={maintenanceType}
            onChange={(event) => setMaintenanceType(event.target.value as TypeFilter)}
            aria-label="Filtrar por tipo de atendimento"
          >
            <option value="ALL">Todos os tipos</option>
            <option value="INTERNAL">Manutenção interna</option>
            <option value="EXTERNAL">Assistência externa</option>
          </Select>
          <Select
            value={unitId}
            onChange={(event) => setUnitId(event.target.value)}
            aria-label="Filtrar por unidade"
          >
            <option value="">Todas as unidades</option>
            {(options?.units ?? []).map((unit) => (
              <option key={unit.id} value={unit.id}>
                {unit.name}
              </option>
            ))}
          </Select>
          <Select
            value={costCenterUnitId}
            onChange={(event) => setCostCenterUnitId(event.target.value)}
            aria-label="Filtrar por central de custos"
          >
            <option value="">Todas as centrais de custos</option>
            {(options?.costCenters ?? []).map((unit) => (
              <option key={unit.id} value={unit.id}>
                {unit.name}
                {unit.costCenterCode ? ` — ${unit.costCenterCode}` : ''}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter.value}
              type="button"
              onClick={() => setStatus(filter.value)}
              data-maintenance-status-filter={filter.value}
              className={cn(
                'inline-flex min-h-9 items-center rounded-full border px-3 py-1.5 text-xs font-semibold transition',
                status === filter.value
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : 'border-zinc-200/80 bg-white text-zinc-600 hover:border-amber-200',
              )}
            >
              {filter.label}
            </button>
          ))}
          <Select
            value={origin}
            onChange={(event) => setOrigin(event.target.value as OriginFilter)}
            aria-label="Filtrar por origem"
            className="h-9 w-auto min-w-40 rounded-full text-xs"
          >
            <option value="ALL">Todas as origens</option>
            <option value="RETURN_CHECK">Conferência de retorno</option>
            <option value="MANUAL">Abertura manual</option>
          </Select>
          <span className="ml-auto text-xs font-medium text-zinc-500">
            {data?.total ?? 0} O.S.
          </span>
        </div>
      </section>

      {loading && !data ? (
        <div className="sv-surface flex min-h-48 items-center justify-center gap-2 rounded-3xl text-sm text-zinc-500">
          <Wrench className="size-4 animate-spin text-amber-600" />
          Carregando ordens de serviço...
        </div>
      ) : items.length === 0 ? (
        <div className="sv-surface flex min-h-56 flex-col items-center justify-center gap-2 rounded-3xl p-6 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-700">
            <Wrench className="size-5" />
          </div>
          <p className="text-base font-bold text-zinc-950">
            Nenhuma ordem de serviço encontrada
          </p>
          <p className="max-w-md text-sm text-zinc-500">
            As ordens abertas pela Conferência de retorno do Armazém aparecem
            aqui automaticamente. Use “Nova O.S. manual” para abrir uma ordem
            diretamente.
          </p>
        </div>
      ) : (
        <>
          <div className="hidden min-w-0 lg:block">
            <div className="sv-table-surface min-w-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-32 pl-4">O.S.</TableHead>
                    <TableHead className="min-w-56">Equipamento</TableHead>
                    <TableHead className="min-w-36">Origem</TableHead>
                    <TableHead className="min-w-52">Atendimento</TableHead>
                    <TableHead className="min-w-32">Custos</TableHead>
                    <TableHead className="min-w-36">Status</TableHead>
                    <TableHead className="pr-4 text-right">Ação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((order) => {
                    const expected = expectedLabel(order);
                    return (
                      <TableRow
                        key={order.id}
                        data-maintenance-order-row={order.orderCode}
                        className="cursor-pointer align-top transition hover:bg-amber-50/40"
                        onClick={() => navigate(`/manutencao/${order.id}`)}
                      >
                        <TableCell className="pl-4">
                          <Link
                            to={`/manutencao/${order.id}`}
                            onClick={(event) => event.stopPropagation()}
                            className="font-mono text-sm font-bold text-zinc-950 hover:text-amber-700"
                          >
                            {order.orderCode}
                          </Link>
                          <p className="mt-1 text-[11px] text-zinc-500">
                            {formatDateShort(order.reportedAt)}
                          </p>
                          {order.origin === 'RETURN_CHECK' ? (
                            <Badge variant="muted" className="mt-1">
                              Retorno
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="mt-1">
                              Manual
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex min-w-0 items-start gap-2.5">
                            <MaintenanceItemImage
                              path={order.photoPath}
                              alt={order.itemName}
                              kind={order.targetType}
                              className="size-11"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-zinc-950">
                                <span className="font-mono">{order.itemCode}</span>{' '}
                                · {order.itemName}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-zinc-500">
                                {order.targetType === 'CASE'
                                  ? 'Case'
                                  : order.targetType === 'MODEL_QUANTITY'
                                    ? 'Equipamento por quantidade'
                                    : 'Equipamento'}
                                {order.categoryName ? ` · ${order.categoryName}` : ''}
                              </p>
                              {order.targetType === 'MODEL_QUANTITY' ? (
                                <span
                                  data-maintenance-order-quantity={order.quantity}
                                  className="mt-1 inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-900"
                                >
                                  {order.quantity} un.
                                </span>
                              ) : null}
                              <p className="mt-0.5 truncate text-xs text-zinc-500">
                                {order.unit?.name ?? 'Sem unidade'}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <p className="text-xs font-medium text-zinc-700">
                            {originLabel(order)}
                          </p>
                          {order.sourceEvent ? (
                            <p className="mt-0.5 line-clamp-2 text-[11px] text-zinc-500">
                              {order.sourceEvent.name}
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              order.maintenanceType === 'EXTERNAL'
                                ? 'outline'
                                : 'secondary'
                            }
                          >
                            {MAINTENANCE_TYPE_SHORT_LABELS[order.maintenanceType]}
                          </Badge>
                          {order.externalProvider ? (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <span className="max-w-40 truncate text-xs font-medium text-zinc-800">
                                {order.externalProvider.displayName}
                              </span>
                              <PersonProfileBadges person={order.externalProvider} />
                            </div>
                          ) : order.assignedTechnicianName ? (
                            <p className="mt-1.5 truncate text-xs text-zinc-600">
                              Técnico: {order.assignedTechnicianName}
                            </p>
                          ) : null}
                          {expected ? (
                            <p
                              className={cn(
                                'mt-1 text-[11px]',
                                order.isOverdue
                                  ? 'font-semibold text-rose-700'
                                  : 'text-zinc-500',
                              )}
                            >
                              {order.isOverdue ? (
                                <AlertTriangle className="mr-1 inline size-3" />
                              ) : null}
                              {expected}
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <p className="text-sm font-semibold text-zinc-950">
                            {formatCurrencyCents(order.totalCostCents)}
                          </p>
                          <p className="mt-0.5 text-[11px] text-zinc-500">
                            {order.costsCount} lançamento(s)
                          </p>
                        </TableCell>
                        <TableCell>
                          <MaintenanceStatusBadge status={order.status} />
                        </TableCell>
                        <TableCell className="pr-4 text-right">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="rounded-full"
                            onClick={(event) => {
                              event.stopPropagation();
                              navigate(`/manutencao/${order.id}`);
                            }}
                          >
                            Abrir O.S.
                            <ArrowRight className="size-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className="grid min-w-0 gap-3 lg:hidden">
            {items.map((order) => {
              const expected = expectedLabel(order);
              return (
                <article
                  key={order.id}
                  data-maintenance-order-card={order.orderCode}
                  className="sv-surface min-w-0 rounded-3xl p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-bold text-zinc-950">
                        {order.orderCode}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {formatDateShort(order.reportedAt)} · {originLabel(order)}
                      </p>
                    </div>
                    <MaintenanceStatusBadge status={order.status} />
                  </div>
                  <div className="mt-3 flex min-w-0 items-start gap-2.5">
                    <MaintenanceItemImage
                      path={order.photoPath}
                      alt={order.itemName}
                      kind={order.targetType}
                      className="size-11"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-950">
                        <span className="font-mono">{order.itemCode}</span> ·{' '}
                        {order.itemName}
                      </p>
                      {order.targetType === 'MODEL_QUANTITY' ? (
                        <span
                          data-maintenance-order-quantity-mobile={order.quantity}
                          className="mt-1 inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-900"
                        >
                          {order.quantity} un.
                        </span>
                      ) : null}
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {order.targetType === 'CASE'
                          ? 'Case'
                          : order.targetType === 'MODEL_QUANTITY'
                            ? 'Equipamento por quantidade'
                            : 'Equipamento'}{' '}
                        · {order.unit?.name ?? 'Sem unidade'}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant={
                        order.maintenanceType === 'EXTERNAL'
                          ? 'outline'
                          : 'secondary'
                      }
                    >
                      {MAINTENANCE_TYPE_SHORT_LABELS[order.maintenanceType]}
                    </Badge>
                    {order.externalProvider ? (
                      <>
                        <span className="text-xs font-medium text-zinc-700">
                          {order.externalProvider.displayName}
                        </span>
                        <PersonProfileBadges person={order.externalProvider} />
                      </>
                    ) : null}
                  </div>
                  {expected ? (
                    <p
                      className={cn(
                        'mt-1.5 text-xs',
                        order.isOverdue
                          ? 'font-semibold text-rose-700'
                          : 'text-zinc-500',
                      )}
                    >
                      {order.isOverdue ? (
                        <AlertTriangle className="mr-1 inline size-3" />
                      ) : null}
                      {expected}
                    </p>
                  ) : null}
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-200/70 pt-3">
                    <div>
                      <p className="text-sm font-bold text-zinc-950">
                        {formatCurrencyCents(order.totalCostCents)}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {order.costsCount} lançamento(s)
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-full"
                      onClick={() => navigate(`/manutencao/${order.id}`)}
                    >
                      Abrir O.S.
                      <ArrowRight className="size-4" />
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      <CreateMaintenanceOrderDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        options={options}
        onCreated={handleCreated}
      />
    </div>
  );
}

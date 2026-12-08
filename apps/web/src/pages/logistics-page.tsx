import { useCallback, useEffect, useState } from 'react';
import type {
  LogisticsEventListQuery,
  LogisticsEventListResponse,
  LogisticsEventSummary,
  LogisticsKit,
  LogisticsKpiSummary,
} from '@portalone/shared';
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Layers,
  MapPin,
  PackageCheck,
  Plus,
  RefreshCw,
  Search,
  Truck,
  UserRound,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  LogisticsEventStatusBadge,
  LogisticsListStatusBadge,
  LogisticsProgress,
} from '@/components/logistics/logistics-common';
import { LogisticsKitDialog } from '@/components/logistics/kit-dialog';
import { WarehouseKpi } from '@/components/warehouse/warehouse-common';
import { usePermission } from '@/auth/use-permission';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import {
  getLogisticsKpiSummary,
  listLogisticsEvents,
  listLogisticsKits,
  setLogisticsKitActive,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 20;
type TabId = 'eventos' | 'kits';

function tabFromQuery(value: string | null): TabId {
  return value === 'kits' ? 'kits' : 'eventos';
}

function FloatingNotice({
  message,
  onClose,
}: {
  message: string;
  onClose: () => void;
}) {
  return (
    <div
      role="status"
      className="fixed right-4 bottom-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 shadow-lg"
    >
      <span className="min-w-0">{message}</span>
      <button
        type="button"
        className="shrink-0 text-xs underline"
        onClick={onClose}
      >
        Fechar
      </button>
    </div>
  );
}

function WindowBadge({ event }: { event: LogisticsEventSummary }) {
  if (event.logisticsDepartureAt && event.logisticsReturnAt) {
    return (
      <div className="min-w-0 text-[11px] text-muted-foreground">
        <p className="truncate">
          Saída: {formatDateTime(event.logisticsDepartureAt)}
        </p>
        <p className="truncate">
          Retorno: {formatDateTime(event.logisticsReturnAt)}
        </p>
      </div>
    );
  }

  return <Badge variant="warning">Janela pendente</Badge>;
}

function ListRevisionBadge({ event }: { event: LogisticsEventSummary }) {
  const revised =
    event.logisticsListSentAt &&
    event.logisticsListUpdatedAt &&
    new Date(event.logisticsListUpdatedAt).getTime() >
      new Date(event.logisticsListSentAt).getTime();

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <LogisticsListStatusBadge status={event.logisticsListStatus} />
      {revised ? <Badge variant="warning">Revisada após envio</Badge> : null}
    </div>
  );
}

function LogisticsEventCard({ event }: { event: LogisticsEventSummary }) {
  return (
    <Link
      to={`/logistica/eventos/${event.id}`}
      className="block min-w-0 rounded-xl border border-border/70 bg-card p-4 shadow-sm transition-colors hover:border-primary/40 hover:bg-muted/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-xs font-semibold text-muted-foreground">
            {event.eventCode}
          </p>
          <p className="mt-0.5 truncate font-medium">{event.name}</p>
        </div>
        <LogisticsEventStatusBadge status={event.status} />
      </div>
      <div className="mt-2 space-y-1 text-xs text-muted-foreground">
        <p className="flex min-w-0 items-center gap-1.5">
          <UserRound className="size-3 shrink-0" />
          <span className="truncate">{event.clientDisplayName}</span>
        </p>
        <p className="flex min-w-0 items-center gap-1.5">
          <MapPin className="size-3 shrink-0" />
          <span className="truncate">
            {event.venueName} · {event.venueCityUf}
          </span>
        </p>
        <p className="flex min-w-0 items-center gap-1.5">
          <CalendarClock className="size-3 shrink-0" />
          <span className="truncate">
            {formatDateTime(event.eventStartAt)} →{' '}
            {formatDateTime(event.eventEndAt)}
          </span>
        </p>
      </div>
      <div className="mt-3 space-y-2">
        <WindowBadge event={event} />
        <ListRevisionBadge event={event} />
      </div>
      <div className="mt-3 border-t border-border/60 pt-3">
        <LogisticsProgress counts={event.counts} compact />
      </div>
    </Link>
  );
}

export function LogisticsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = tabFromQuery(searchParams.get('tab'));
  const canManage = usePermission('logistics:manage');
  const [notice, setNotice] = useState<string | null>(null);

  const changeTab = (nextTab: TabId) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextTab);
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        title="Logística"
        description="Planeje a lista de reserva por evento, gerencie Kits e envie a separação para o Armazém."
      />

      <div className="min-w-0 overflow-x-auto rounded-xl border border-border/70 bg-card p-1">
        <nav className="flex min-w-max gap-1" aria-label="Abas da logística">
          {[
            { id: 'eventos' as const, label: 'Eventos', icon: Truck },
            { id: 'kits' as const, label: 'Kits', icon: Layers },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => changeTab(id)}
              aria-current={tab === id ? 'page' : undefined}
              className={cn(
                'flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors',
                tab === id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
        </nav>
      </div>

      {tab === 'eventos' ? (
        <LogisticsEventsTab canManage={canManage} />
      ) : (
        <LogisticsKitsTab canManage={canManage} onNotice={setNotice} />
      )}

      {notice ? (
        <FloatingNotice message={notice} onClose={() => setNotice(null)} />
      ) : null}
    </div>
  );
}

function LogisticsEventsTab({ canManage }: { canManage: boolean }) {
  const [result, setResult] = useState<LogisticsEventListResponse | null>(null);
  const [summary, setSummary] = useState<LogisticsKpiSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [status, setStatus] =
    useState<LogisticsEventListQuery['status']>('ALL');
  const [listStatus, setListStatus] =
    useState<LogisticsEventListQuery['listStatus']>('ALL');
  const [logisticsWindow, setLogisticsWindow] =
    useState<LogisticsEventListQuery['logisticsWindow']>('ALL');
  const [allocationProgress, setAllocationProgress] =
    useState<LogisticsEventListQuery['allocationProgress']>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [events, kpis] = await Promise.all([
        listLogisticsEvents({
          q: debouncedSearch.trim() || undefined,
          status,
          listStatus,
          logisticsWindow,
          allocationProgress,
          dateFrom: dateFrom
            ? new Date(`${dateFrom}T00:00:00`).toISOString()
            : undefined,
          dateTo: dateTo
            ? new Date(`${dateTo}T23:59:59.999`).toISOString()
            : undefined,
          page,
          pageSize: PAGE_SIZE,
        }),
        getLogisticsKpiSummary(),
      ]);
      setResult(events);
      setSummary(kpis);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [
    debouncedSearch,
    status,
    listStatus,
    logisticsWindow,
    allocationProgress,
    dateFrom,
    dateTo,
    page,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  const events = result?.items ?? [];
  const total = result?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex justify-end">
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
      </div>

      <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        <WarehouseKpi
          label="Listas em rascunho"
          value={summary?.draftLists ?? '—'}
          tone="warning"
        />
        <WarehouseKpi
          label="Enviadas ao Armazém"
          value={summary?.sentToWarehouse ?? '—'}
          tone="success"
        />
        <WarehouseKpi label="Em campo" value={summary?.inField ?? '—'} />
        <WarehouseKpi
          label="Avarias (30d)"
          value={summary?.recentDamages ?? '—'}
          tone="danger"
        />
      </div>

      {error ? (
        <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
          <span>{error}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-red-200 bg-white/70"
            onClick={() => void load()}
          >
            <RefreshCw className="size-4" />
            Tentar novamente
          </Button>
        </div>
      ) : null}

      <Card className="gap-0 p-3">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Buscar EVT-0001, evento, cliente ou local..."
              className="pl-9"
              aria-label="Buscar eventos na logística"
            />
          </div>
          <Select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as LogisticsEventListQuery['status']);
              setPage(1);
            }}
            aria-label="Status do evento na logística"
          >
            <option value="ALL">Todos os status</option>
            <option value="PLANEJAMENTO">Planejamento</option>
            <option value="CONFIRMADO">Confirmado</option>
            <option value="EM_EXECUCAO">Em execução</option>
            <option value="FINALIZADO">Finalizado</option>
            <option value="CANCELADO">Cancelado</option>
          </Select>
          <Select
            value={listStatus}
            onChange={(event) => {
              setListStatus(
                event.target.value as LogisticsEventListQuery['listStatus'],
              );
              setPage(1);
            }}
            aria-label="Status da lista de reserva"
          >
            <option value="ALL">Todas as listas</option>
            <option value="RASCUNHO">Rascunho</option>
            <option value="ENVIADA">Enviada ao Armazém</option>
          </Select>
          <Select
            value={logisticsWindow}
            onChange={(event) => {
              setLogisticsWindow(
                event.target.value as LogisticsEventListQuery['logisticsWindow'],
              );
              setPage(1);
            }}
            aria-label="Janela logística"
          >
            <option value="ALL">Todas as janelas</option>
            <option value="PENDING">Janela pendente</option>
            <option value="DEFINED">Janela definida</option>
          </Select>
          <Select
            value={allocationProgress}
            onChange={(event) => {
              setAllocationProgress(
                event.target
                  .value as LogisticsEventListQuery['allocationProgress'],
              );
              setPage(1);
            }}
            aria-label="Progresso de separação"
          >
            <option value="ALL">Todo o progresso</option>
            <option value="UNPLANNED">Sem alocação</option>
            <option value="PARTIAL">Parcial</option>
            <option value="COMPLETE">Completo</option>
            <option value="IN_FIELD">Em campo</option>
          </Select>
        </div>
        <div className="mt-3 grid gap-3 border-t border-border/60 pt-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              Data inicial
            </p>
            <DatePicker
              id="logistics-date-from"
              value={dateFrom}
              onChange={(value) => {
                setDateFrom(value);
                setPage(1);
              }}
              placeholder="Data inicial"
              aria-label="Filtrar logística a partir de"
            />
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              Data final
            </p>
            <DatePicker
              id="logistics-date-to"
              value={dateTo}
              onChange={(value) => {
                setDateTo(value);
                setPage(1);
              }}
              placeholder="Data final"
              aria-label="Filtrar logística até"
            />
          </div>
        </div>
      </Card>

      {loading && events.length === 0 ? (
        <Card className="items-center justify-center py-12 text-center">
          <Truck className="size-8 animate-pulse text-muted-foreground" />
          <p className="mt-2 text-sm text-muted-foreground">
            Carregando logística...
          </p>
        </Card>
      ) : events.length === 0 ? (
        <Card className="items-center justify-center py-12 text-center">
          <PackageCheck className="size-8 text-muted-foreground" />
          <p className="mt-2 text-sm font-medium">Nenhum evento encontrado</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Ajuste os filtros ou aguarde a criação de eventos a partir do CRM.
          </p>
        </Card>
      ) : (
        <>
          <div className="grid gap-3 lg:hidden">
            {events.map((event) => (
              <LogisticsEventCard key={event.id} event={event} />
            ))}
          </div>

          <Card className="hidden gap-0 overflow-hidden p-0 lg:block">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Evento</TableHead>
                    <TableHead>Cliente / Local</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Lista de reserva</TableHead>
                    <TableHead>Janela logística</TableHead>
                    <TableHead>Separação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {events.map((event) => (
                    <TableRow key={event.id} className="align-top">
                      <TableCell>
                        <Link
                          to={`/logistica/eventos/${event.id}`}
                          className="block min-w-0 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          <p className="font-mono text-xs font-semibold text-muted-foreground">
                            {event.eventCode}
                          </p>
                          <p className="mt-0.5 max-w-56 truncate font-medium">
                            {event.name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {formatDateTime(event.eventStartAt)} →{' '}
                            {formatDateTime(event.eventEndAt)}
                          </p>
                        </Link>
                      </TableCell>
                      <TableCell>
                        <p className="max-w-48 truncate text-sm">
                          {event.clientDisplayName}
                        </p>
                        <p className="mt-0.5 max-w-56 truncate text-xs text-muted-foreground">
                          {event.venueName} · {event.venueCityUf}
                        </p>
                      </TableCell>
                      <TableCell>
                        <LogisticsEventStatusBadge status={event.status} />
                      </TableCell>
                      <TableCell>
                        <ListRevisionBadge event={event} />
                      </TableCell>
                      <TableCell>
                        <WindowBadge event={event} />
                      </TableCell>
                      <TableCell className="min-w-52">
                        <LogisticsProgress counts={event.counts} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Card>

          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-xs text-muted-foreground">
              {total} evento(s) · página {page} de {totalPages}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1 || loading}
              >
                <ChevronLeft className="size-4" />
                Anterior
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setPage((current) => Math.min(totalPages, current + 1))
                }
                disabled={page >= totalPages || loading}
              >
                Próxima
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        </>
      )}

      {!canManage ? null : (
        <p className="text-[11px] text-muted-foreground">
          Abra um evento para montar a lista de reserva e enviá-la ao Armazém.
        </p>
      )}
    </div>
  );
}

function LogisticsKitsTab({
  canManage,
  onNotice,
}: {
  canManage: boolean;
  onNotice: (message: string) => void;
}) {
  const [kits, setKits] = useState<LogisticsKit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [isActive, setIsActive] = useState<'all' | 'true' | 'false'>('all');
  const [dialog, setDialog] = useState<{
    open: boolean;
    kit: LogisticsKit | null;
  }>({ open: false, kit: null });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setKits(
        await listLogisticsKits({
          q: debouncedSearch.trim() || undefined,
          isActive,
        }),
      );
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, isActive]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleKit(kit: LogisticsKit) {
    try {
      await setLogisticsKitActive(kit.id, !kit.isActive);
      onNotice(kit.isActive ? 'Kit arquivado.' : 'Kit reativado.');
      await load();
    } catch (caught) {
      setError(getErrorMessage(caught));
    }
  }

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar kit por nome..."
              className="pl-9"
              aria-label="Buscar kits"
            />
          </div>
          <Select
            value={isActive}
            onChange={(event) =>
              setIsActive(event.target.value as 'all' | 'true' | 'false')
            }
            aria-label="Situação dos kits"
          >
            <option value="all">Todos os kits</option>
            <option value="true">Somente ativos</option>
            <option value="false">Somente arquivados</option>
          </Select>
        </div>
        <div className="flex gap-2">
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
          {canManage ? (
            <Button
              type="button"
              size="sm"
              onClick={() => setDialog({ open: true, kit: null })}
            >
              <Plus className="size-4" />
              Novo kit
            </Button>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {loading && kits.length === 0 ? (
        <Card className="items-center justify-center py-12 text-center">
          <Layers className="size-8 animate-pulse text-muted-foreground" />
          <p className="mt-2 text-sm text-muted-foreground">
            Carregando kits...
          </p>
        </Card>
      ) : kits.length === 0 ? (
        <Card className="items-center justify-center py-12 text-center">
          <Layers className="size-8 text-muted-foreground" />
          <p className="mt-2 text-sm font-medium">Nenhum kit encontrado</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Monte kits reutilizáveis para agilizar a lista de reserva dos
            eventos.
          </p>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {kits.map((kit) => (
            <Card key={kit.id} className="min-w-0 gap-0 p-4">
              <div className="flex min-w-0 items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{kit.name}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {kit.items.length} linha(s) ·{' '}
                    {kit.items.reduce((total, item) => total + item.quantity, 0)}{' '}
                    unidade(s)
                  </p>
                </div>
                <Badge variant={kit.isActive ? 'success' : 'muted'}>
                  {kit.isActive ? 'Ativo' : 'Arquivado'}
                </Badge>
              </div>
              {kit.description ? (
                <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
                  {kit.description}
                </p>
              ) : null}
              <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                {kit.items.slice(0, 4).map((item) => (
                  <li key={item.id} className="truncate">
                    {item.quantity}x{' '}
                    {item.itemModelName ?? item.caseModelName ?? 'Modelo'}
                  </li>
                ))}
                {kit.items.length > 4 ? (
                  <li>+ {kit.items.length - 4} linha(s)</li>
                ) : null}
              </ul>
              {canManage ? (
                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border/60 pt-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setDialog({ open: true, kit })}
                  >
                    Editar
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={
                      kit.isActive ? 'text-muted-foreground' : 'text-emerald-700'
                    }
                    onClick={() => void toggleKit(kit)}
                  >
                    {kit.isActive ? 'Arquivar' : 'Reativar'}
                  </Button>
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      <LogisticsKitDialog
        open={dialog.open}
        onOpenChange={(open) =>
          setDialog({ open, kit: open ? dialog.kit : null })
        }
        kit={dialog.kit}
        onSaved={(message) => {
          onNotice(message);
          void load();
        }}
      />
    </div>
  );
}

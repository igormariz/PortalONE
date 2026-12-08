import { useCallback, useEffect, useState } from 'react';
import type {
  LogisticsEventListQuery,
  LogisticsEventListResponse,
  LogisticsEventSummary,
  LogisticsKpiSummary,
} from '@portalone/shared';
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  MapPin,
  PackageCheck,
  RefreshCw,
  Search,
  Truck,
  UserRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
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
  LogisticsProgress,
} from '@/components/logistics/logistics-common';
import { WarehouseKpi } from '@/components/warehouse/warehouse-common';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import { getLogisticsKpiSummary, listLogisticsEvents } from '@/lib/resources';

const PAGE_SIZE = 20;

function WindowBadge({ event }: { event: LogisticsEventSummary }) {
  if (event.logisticsDepartureAt && event.logisticsReturnAt) {
    return (
      <div className="min-w-0 text-[11px] text-muted-foreground">
        <p className="truncate">Saída: {formatDateTime(event.logisticsDepartureAt)}</p>
        <p className="truncate">Retorno: {formatDateTime(event.logisticsReturnAt)}</p>
      </div>
    );
  }

  return <Badge variant="warning">Janela pendente</Badge>;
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
            {formatDateTime(event.eventStartAt)} → {formatDateTime(event.eventEndAt)}
          </span>
        </p>
      </div>
      <div className="mt-3">
        <WindowBadge event={event} />
      </div>
      <div className="mt-3 border-t border-border/60 pt-3">
        <LogisticsProgress counts={event.counts} compact />
      </div>
    </Link>
  );
}

export function LogisticsPage() {
  const [result, setResult] = useState<LogisticsEventListResponse | null>(null);
  const [summary, setSummary] = useState<LogisticsKpiSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [status, setStatus] =
    useState<LogisticsEventListQuery['status']>('ALL');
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
    <div className="min-w-0 space-y-5">
      <PageHeader
        title="Logística"
        description="Fila operacional de separação, expedição e retorno dos equipamentos reservados por evento."
        actions={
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
        }
      />

      <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        <WarehouseKpi
          label="Sem janela"
          value={summary?.pendingWindow ?? '—'}
          tone="warning"
        />
        <WarehouseKpi
          label="Em separação"
          value={summary?.separating ?? '—'}
        />
        <WarehouseKpi
          label="Em campo"
          value={summary?.inField ?? '—'}
          tone="success"
        />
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
          <p className="mt-2 text-sm text-muted-foreground">Carregando logística...</p>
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
    </div>
  );
}

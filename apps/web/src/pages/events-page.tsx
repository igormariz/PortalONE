import { useCallback, useEffect, useState } from 'react';
import type {
  EventContractSummary,
  EventListQuery,
  EventListItem,
  EventListResponse,
  EventStatus,
} from '@portalone/shared';
import {
  CalendarCheck,
  CalendarRange,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  UserRound,
  UsersRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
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
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { listEvents } from '@/lib/resources';
import { formatDateTime, getErrorMessage } from '@/lib/format';

const PAGE_SIZE = 20;

const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  PLANEJAMENTO: 'Planejamento',
  CONFIRMADO: 'Confirmado',
  EM_EXECUCAO: 'Em execução',
  FINALIZADO: 'Finalizado',
  CANCELADO: 'Cancelado',
};

function EventStatusBadge({ status }: { status: EventStatus }) {
  const variant =
    status === 'FINALIZADO'
      ? 'success'
      : status === 'CANCELADO'
        ? 'destructive'
        : status === 'EM_EXECUCAO'
          ? 'warning'
          : status === 'CONFIRMADO'
            ? 'default'
            : 'secondary';

  return <Badge variant={variant}>{EVENT_STATUS_LABELS[status]}</Badge>;
}

function ContractBadge({ contract }: { contract: EventContractSummary | null }) {
  if (!contract) return <Badge variant="warning">Aguardando contrato</Badge>;
  if (contract.status === 'SIGNED') return <Badge variant="success">Assinado</Badge>;
  if (contract.status === 'ACTIVE') return <Badge variant="success">Pronto</Badge>;
  if (contract.status === 'DRAFT') return <Badge variant="secondary">Em elaboração</Badge>;
  return <Badge variant="muted">Cancelado</Badge>;
}

function LogisticsBadge({ event }: { event: EventListItem }) {
  if (event.logisticsDepartureAt && event.logisticsReturnAt) {
    return (
      <div className="text-xs text-muted-foreground">
        <p>Saída: {formatDateTime(event.logisticsDepartureAt)}</p>
        <p>Retorno: {formatDateTime(event.logisticsReturnAt)}</p>
      </div>
    );
  }

  return <Badge variant="warning">Janela pendente</Badge>;
}

function CollaboratorBadges({ event }: { event: EventListItem }) {
  if (event.collaborators.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1">
      {event.collaborators.slice(0, 3).map((collaborator) => (
        <Badge key={collaborator.id} variant="outline" className="max-w-32 truncate">
          Colab · {collaborator.name}
        </Badge>
      ))}
      {event.collaborators.length > 3 ? (
        <Badge variant="muted">+{event.collaborators.length - 3}</Badge>
      ) : null}
    </div>
  );
}

export function EventsPage() {
  const { hasPermission } = useAuth();
  const [result, setResult] = useState<EventListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [scope, setScope] = useState<EventListQuery['scope']>('ALL');
  const [ownerUserId, setOwnerUserId] = useState('');
  const [status, setStatus] = useState<EventListQuery['status']>('ALL');
  const [contractStatus, setContractStatus] =
    useState<EventListQuery['contractStatus']>('ALL');
  const [logisticsWindow, setLogisticsWindow] =
    useState<EventListQuery['logisticsWindow']>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const canViewAll = result?.canViewAll ?? hasPermission('crm:view_all');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await listEvents({
        q: debouncedSearch.trim() || undefined,
        scope,
        ownerUserId: ownerUserId || undefined,
        status,
        contractStatus,
        logisticsWindow,
        dateFrom: dateFrom
          ? new Date(`${dateFrom}T00:00:00`).toISOString()
          : undefined,
        dateTo: dateTo
          ? new Date(`${dateTo}T23:59:59.999`).toISOString()
          : undefined,
        page,
        pageSize: PAGE_SIZE,
      });
      setResult(response);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setLoading(false);
    }
  }, [
    debouncedSearch,
    scope,
    ownerUserId,
    status,
    contractStatus,
    logisticsWindow,
    dateFrom,
    dateTo,
    page,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  function changeScope(nextScope: EventListQuery['scope']) {
    setScope(nextScope);
    setOwnerUserId('');
    setPage(1);
  }

  const events = result?.items ?? [];
  const total = result?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Eventos"
        description="Agenda operacional criada automaticamente a partir dos leads concluídos para Ganho no CRM."
      />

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
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="relative xl:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Buscar EVT-0001, #0001, evento, cliente ou local..."
              className="pl-9"
              aria-label="Buscar eventos"
            />
          </div>
          <Select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as EventListQuery['status']);
              setPage(1);
            }}
            aria-label="Filtrar por status do evento"
          >
            <option value="ALL">Todos os status</option>
            <option value="PLANEJAMENTO">Planejamento</option>
            <option value="CONFIRMADO">Confirmado</option>
            <option value="EM_EXECUCAO">Em execução</option>
            <option value="FINALIZADO">Finalizado</option>
            <option value="CANCELADO">Cancelado</option>
          </Select>
          <Select
            value={contractStatus}
            onChange={(event) => {
              setContractStatus(
                event.target.value as EventListQuery['contractStatus'],
              );
              setPage(1);
            }}
            aria-label="Filtrar por status do contrato"
          >
            <option value="ALL">Todos os contratos</option>
            <option value="PENDING">Aguardando contrato</option>
            <option value="DRAFT">Em elaboração</option>
            <option value="ACTIVE">Pronto</option>
            <option value="SIGNED">Assinado</option>
          </Select>
        </div>

        <div className="mt-3 flex flex-col gap-3 border-t border-border/60 pt-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">Escopo</p>
            <div
              role="group"
              aria-label="Escopo dos eventos"
              className="grid w-full grid-cols-3 gap-1 rounded-xl border border-border/70 bg-muted/20 p-1 sm:w-fit"
            >
              {[
                { value: 'ALL' as const, label: 'Todos' },
                { value: 'MINE' as const, label: 'Meus eventos' },
                { value: 'COLLAB' as const, label: 'Em colab' },
              ].map((option) => {
                const selected = scope === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => changeScope(option.value)}
                    className={
                      selected
                        ? 'min-h-11 rounded-lg bg-primary px-2 text-xs font-medium text-primary-foreground shadow-sm sm:px-3 sm:text-sm'
                        : 'min-h-11 rounded-lg px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:px-3 sm:text-sm'
                    }
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:w-[34rem]">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                Janela logística
              </p>
              <Select
                value={logisticsWindow}
                onChange={(event) => {
                  setLogisticsWindow(
                    event.target.value as EventListQuery['logisticsWindow'],
                  );
                  setPage(1);
                }}
                aria-label="Filtrar por janela logística"
              >
                <option value="ALL">Todas</option>
                <option value="PENDING">Pendente</option>
                <option value="DEFINED">Definida</option>
              </Select>
            </div>
            {canViewAll ? (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">
                  Produtor
                </p>
                <Select
                  value={ownerUserId}
                  onChange={(event) => {
                    const nextOwner = event.target.value;
                    setOwnerUserId(nextOwner);
                    setScope(nextOwner ? 'ALL' : scope);
                    setPage(1);
                  }}
                  aria-label="Filtrar por produtor"
                >
                  <option value="">Todos os produtores</option>
                  {(result?.producers ?? []).map((producer) => (
                    <option key={producer.id} value={producer.id}>
                      {producer.name}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                Data inicial
              </p>
              <DatePicker
                id="events-date-from"
                value={dateFrom}
                onChange={(value) => {
                  setDateFrom(value);
                  setPage(1);
                }}
                placeholder="Data inicial"
                aria-label="Filtrar eventos a partir de"
              />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                Data final
              </p>
              <DatePicker
                id="events-date-to"
                value={dateTo}
                onChange={(value) => {
                  setDateTo(value);
                  setPage(1);
                }}
                placeholder="Data final"
                aria-label="Filtrar eventos até"
              />
            </div>
          </div>
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {total} evento{total === 1 ? '' : 's'} encontrado{total === 1 ? '' : 's'}
        </span>
        {loading ? <Loader2 className="size-4 animate-spin" /> : null}
      </div>

      {loading && events.length === 0 ? (
        <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Carregando eventos...
        </div>
      ) : events.length === 0 ? (
        <Card className="items-center justify-center py-12 text-center">
          <CalendarCheck className="size-9 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">Nenhum evento encontrado</p>
          <p className="mt-1 max-w-md text-xs text-muted-foreground">
            Os eventos aparecem aqui automaticamente assim que um lead é
            concluído como Ganho no CRM.
          </p>
          <Button asChild variant="outline" size="sm" className="mt-4">
            <Link to="/crm">Abrir CRM</Link>
          </Button>
        </Card>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2 lg:hidden">
            {events.map((event) => (
              <Link
                key={event.id}
                to={`/eventos/${event.id}`}
                className="min-w-0 rounded-xl border border-border/70 bg-card p-4 shadow-xs transition-colors hover:border-primary/40"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold tracking-tight text-muted-foreground">
                      {event.eventCode} · {event.leadCode}
                    </p>
                    <p className="mt-1 line-clamp-2 text-sm font-semibold">
                      {event.name}
                    </p>
                  </div>
                  <EventStatusBadge status={event.status} />
                </div>

                <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                  <p className="flex items-center gap-1.5">
                    <UsersRound className="size-3" />
                    {event.clientDisplayName}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <MapPin className="size-3" />
                    {event.venueName}
                    {event.venueCityUf ? ` · ${event.venueCityUf}` : ''}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <CalendarRange className="size-3" />
                    {formatDateTime(event.eventStartAt)}
                  </p>
                </div>

                <div className="mt-3 border-t border-border/60 pt-2">
                  <LogisticsBadge event={event} />
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline" className="max-w-40 truncate">
                    <UserRound className="mr-1 size-3" />
                    {event.owner.name}
                  </Badge>
                  <ContractBadge contract={event.contractSummary} />
                </div>
                <div className="mt-2">
                  <CollaboratorBadges event={event} />
                </div>
              </Link>
            ))}
          </div>

          <div className="hidden overflow-x-auto rounded-xl border border-border/70 bg-card lg:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-64 pl-4">Evento</TableHead>
                  <TableHead className="min-w-48">Cliente / Local</TableHead>
                  <TableHead>Data do evento</TableHead>
                  <TableHead className="min-w-44">Janela logística</TableHead>
                  <TableHead>Produtor / Colab</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-4 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.map((event) => (
                  <TableRow key={event.id}>
                    <TableCell className="pl-4 align-top">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {event.eventCode}
                        </Badge>
                        <Badge variant="muted" className="font-mono text-[10px]">
                          {event.leadCode}
                        </Badge>
                      </div>
                      <Link
                        to={`/eventos/${event.id}`}
                        className="mt-1 block font-semibold hover:text-primary"
                      >
                        {event.name}
                      </Link>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {event.eventTypeName}
                        {event.eventLines.length > 0
                          ? ` · ${event.eventLines.map((line) => line.name).join(', ')}`
                          : ''}
                      </p>
                    </TableCell>
                    <TableCell className="align-top">
                      <p className="font-medium">{event.clientDisplayName}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {event.venueName}
                        {event.venueCityUf ? ` · ${event.venueCityUf}` : ''}
                      </p>
                    </TableCell>
                    <TableCell className="align-top text-xs">
                      <p>{formatDateTime(event.eventStartAt)}</p>
                      <p className="text-muted-foreground">
                        até {formatDateTime(event.eventEndAt)}
                      </p>
                    </TableCell>
                    <TableCell className="align-top">
                      <LogisticsBadge event={event} />
                    </TableCell>
                    <TableCell className="align-top">
                      <p className="flex items-center gap-1 text-xs">
                        <UserRound className="size-3" />
                        {event.owner.name}
                      </p>
                      <div className="mt-1">
                        <CollaboratorBadges event={event} />
                      </div>
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-col items-start gap-1">
                        <EventStatusBadge status={event.status} />
                        <ContractBadge contract={event.contractSummary} />
                      </div>
                    </TableCell>
                    <TableCell className="pr-4 text-right align-top">
                      <Button asChild variant="outline" size="sm">
                        <Link to={`/eventos/${event.id}`}>Abrir</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      {totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            Página {page} de {totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1 || loading}
            >
              Anterior
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              disabled={page >= totalPages || loading}
            >
              Próxima
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

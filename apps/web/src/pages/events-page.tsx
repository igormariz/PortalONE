import { useCallback, useEffect, useState } from 'react';
import type {
  EventContractSummary,
  EventListQuery,
  EventListItem,
  EventListResponse,
  EventStatus,
} from '@portalone/shared';
import {
  ArrowLeft,
  CalendarCheck,
  CalendarRange,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Trash2,
  UserRound,
  UsersRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { useCanDeleteRecords } from '@/auth/use-permission';
import { PageHeader } from '@/components/page-header';
import { EventStatusBadges } from '@/components/events/event-status-badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Select } from '@/components/ui/select';
import {
  DateTicketStamp,
  StudioEmptyState,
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
import { deleteEvent, listEvents } from '@/lib/resources';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';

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
  if (contract.status === 'ASSINADO')
    return <Badge variant="success">Assinado</Badge>;
  if (
    contract.status === 'AGUARDANDO_APROVACAO' ||
    contract.status === 'APROVADO_AGUARDANDO_ASSINATURA'
  ) {
    return <Badge variant="success">Pronto</Badge>;
  }
  if (contract.status === 'RASCUNHO') {
    return <Badge variant="secondary">Em elaboração</Badge>;
  }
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
  const canAccessCrm =
    hasPermission('crm:read') ||
    hasPermission('crm:manage') ||
    hasPermission('crm:view_all');
  const canDeleteRecords = useCanDeleteRecords();
  const [eventToDelete, setEventToDelete] = useState<EventListItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }

    try {
      const response = await listEvents({
        q: debouncedSearch.trim() || undefined,
        scope,
        ownerUserId: ownerUserId || undefined,
        status,
        equipmentStatus: 'ALL',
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
      if (!silent) setError(getErrorMessage(caughtError));
    } finally {
      if (!silent) setLoading(false);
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

  useRealtimeSubscription({
    domains: [
      'events',
      'equipment_lists',
      'logistics_team',
      'logistics_events',
      'contracts',
    ],
    onEvent: () => {
      void load(true);
    },
  });

  function changeScope(nextScope: EventListQuery['scope']) {
    setScope(nextScope);
    setOwnerUserId('');
    setPage(1);
  }

  const events = result?.items ?? [];
  const total = result?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="min-w-0 space-y-5">
      {canAccessCrm ? (
        <div className="flex">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="min-h-11 rounded-full bg-white/75"
          >
            <Link to="/crm" data-events-back-to-crm="true">
              <ArrowLeft className="size-4" />
              CRM / Pipeline
            </Link>
          </Button>
        </div>
      ) : null}
      <PageHeader
        eyebrow="OPERAÇÃO DE EVENTOS"
        title="Eventos"
        description="Agenda operacional criada automaticamente a partir dos leads concluídos para Ganho no CRM."
      />

      {error ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 sm:flex-row sm:items-center sm:justify-between">
          <span>{error}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-rose-200 bg-white/80"
            onClick={() => void load()}
          >
            <RefreshCw className="size-4" />
            Tentar novamente
          </Button>
        </div>
      ) : null}

      <section className="sv-glass-bar rounded-3xl p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="relative xl:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Buscar por código (ex.: E00001 ou 1), evento, cliente ou local..."
              className="pl-10"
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

        <div className="mt-3 flex flex-col gap-3 border-t border-zinc-200/80 pt-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 space-y-1.5">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Escopo
            </p>
            <div
              role="group"
              aria-label="Escopo dos eventos"
              className="grid w-full grid-cols-3 gap-1 rounded-2xl border border-zinc-200/80 bg-[#efede7]/85 p-1 sm:w-fit"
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
                        ? 'min-h-10 rounded-xl bg-white px-2 text-xs font-semibold text-zinc-900 shadow-sm ring-1 ring-zinc-900/10 sm:px-3 sm:text-sm'
                        : 'min-h-10 rounded-xl px-2 text-xs font-semibold text-zinc-600 transition-colors hover:bg-white/60 hover:text-zinc-900 sm:px-3 sm:text-sm'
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
              <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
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
                <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                  Produtor
                </p>
                <SearchableSelect
                  value={ownerUserId || null}
                  onChange={(value) => {
                    const nextOwner = value ?? '';
                    setOwnerUserId(nextOwner);
                    setScope(nextOwner ? 'ALL' : scope);
                    setPage(1);
                  }}
                  placeholder="Todos os produtores"
                  searchPlaceholder="Buscar produtor..."
                  allowClear
                  options={(result?.producers ?? []).map((producer) => ({
                    value: producer.id,
                    label: producer.name,
                  }))}
                  aria-label="Filtrar por produtor"
                />
              </div>
            ) : null}
            <div className="space-y-1.5">
              <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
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
              <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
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
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
        <span className="sv-stencil font-semibold">
          {total} evento{total === 1 ? '' : 's'} encontrado{total === 1 ? '' : 's'}
        </span>
        {loading ? <Loader2 className="size-4 animate-spin text-amber-600" /> : null}
      </div>

      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}

      {loading && events.length === 0 ? (
        <div className="sv-surface flex min-h-48 items-center justify-center gap-2 rounded-3xl text-sm text-zinc-500">
          <Loader2 className="size-4 animate-spin text-amber-600" />
          Carregando eventos...
        </div>
      ) : events.length === 0 ? (
        <StudioEmptyState
          icon={<CalendarCheck className="size-5" />}
          title="Nenhum evento encontrado"
          description="Os eventos aparecem aqui automaticamente assim que um lead é concluído como Ganho no CRM."
          action={
            canAccessCrm ? (
              <Button asChild variant="outline" size="sm">
                <Link to="/crm">Abrir CRM</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2 lg:hidden">
            {events.map((event) => (
              <Link
                key={event.id}
                to={`/eventos/${event.id}`}
                className="sv-surface sv-surface-interactive min-w-0 rounded-3xl p-4"
              >
                <div className="flex items-start gap-3">
                  <DateTicketStamp
                    isoDate={event.eventStartAt}
                    highlight={event.status === 'EM_EXECUCAO'}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-950">
                        {event.eventCode} · {event.leadCode}
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {event.isTravel ? (
                          <Badge variant="warning">Viagem</Badge>
                        ) : null}
                        {event.hasTeam ? (
                          <Badge
                            variant="success"
                            title={
                              event.coordinatorName
                                ? `Coordenação: ${event.coordinatorName}`
                                : undefined
                            }
                          >
                            Equipe definida
                          </Badge>
                        ) : (
                          <Badge variant="muted">Sem equipe</Badge>
                        )}
                        <EventStatusBadge status={event.status} />
                      </div>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-sm font-bold text-zinc-900">
                      {event.name}
                    </p>
                    <EventStatusBadges
                      summary={event.statusSummary}
                      compact
                      className="mt-1.5"
                    />
                  </div>
                </div>

                <div className="mt-3 space-y-1 text-xs text-zinc-600">
                  <p className="flex items-center gap-1.5">
                    <UsersRound className="size-3.5 shrink-0 text-amber-600" />
                    <span className="truncate">{event.clientDisplayName}</span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <MapPin className="size-3.5 shrink-0 text-amber-600" />
                    <span className="truncate">
                      {event.venueName}
                      {event.venueCityUf ? ` · ${event.venueCityUf}` : ''}
                    </span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <CalendarRange className="size-3.5 shrink-0 text-amber-600" />
                    <span className="sv-stencil">{formatDateTime(event.eventStartAt)}</span>
                  </p>
                </div>

                <div className="mt-3 border-t border-zinc-100 pt-2.5">
                  <LogisticsBadge event={event} />
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline" className="max-w-40 truncate">
                    <UserRound className="mr-1 size-3" />
                    {event.owner.name}
                  </Badge>
                  <ContractBadge contract={event.contractSummary} />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <CollaboratorBadges event={event} />
                  {canDeleteRecords ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      data-delete-record-button="true"
                      onClick={(ev) => {
                        ev.preventDefault();
                        ev.stopPropagation();
                        setEventToDelete(event);
                      }}
                      aria-label={`Excluir evento ${event.name}`}
                      title="Excluir evento"
                      className="text-muted-foreground hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  ) : null}
                </div>
              </Link>
            ))}
          </div>

          <div className="sv-table-surface hidden lg:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-52 pl-4">Evento</TableHead>
                  <TableHead className="min-w-40">Cliente / Local</TableHead>
                  <TableHead>Data do evento</TableHead>
                  <TableHead className="min-w-36">Janela logística</TableHead>
                  <TableHead>Produtor / Colab</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-4 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.map((event) => (
                  <TableRow key={event.id}>
                    <TableCell className="pl-4 align-top">
                      <div className="flex items-start gap-3">
                        <DateTicketStamp
                          isoDate={event.eventStartAt}
                          highlight={event.status === 'EM_EXECUCAO'}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-950">
                              {event.eventCode}
                            </span>
                            <Badge variant="muted" className="font-mono text-[10px]">
                              {event.leadCode}
                            </Badge>
                          </div>
                          <Link
                            to={`/eventos/${event.id}`}
                            className="mt-1 block font-bold text-zinc-900 hover:text-amber-800"
                          >
                            {event.name}
                          </Link>
                          <p className="mt-0.5 text-xs text-zinc-500">
                            {event.eventTypeName}
                            {event.eventLines.length > 0
                              ? ` · ${event.eventLines.map((line) => line.name).join(', ')}`
                              : ''}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="align-top">
                      <p className="font-semibold text-zinc-900">{event.clientDisplayName}</p>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {event.venueName}
                        {event.venueCityUf ? ` · ${event.venueCityUf}` : ''}
                      </p>
                    </TableCell>
                    <TableCell className="align-top text-xs">
                      <p className="sv-stencil font-semibold text-zinc-900">
                        {formatDateTime(event.eventStartAt)}
                      </p>
                      <p className="sv-stencil text-zinc-500">
                        até {formatDateTime(event.eventEndAt)}
                      </p>
                    </TableCell>
                    <TableCell className="align-top">
                      <LogisticsBadge event={event} />
                    </TableCell>
                    <TableCell className="align-top">
                      <p className="flex items-center gap-1 text-xs font-medium text-zinc-800">
                        <UserRound className="size-3 text-amber-600" />
                        {event.owner.name}
                      </p>
                      <div className="mt-1">
                        <CollaboratorBadges event={event} />
                      </div>
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-col items-start gap-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <EventStatusBadge status={event.status} />
                          {event.isTravel ? (
                            <Badge variant="warning">Viagem</Badge>
                          ) : null}
                          {event.hasTeam ? (
                            <Badge
                              variant="success"
                              title={
                                event.coordinatorName
                                  ? `Coordenação: ${event.coordinatorName}`
                                  : undefined
                              }
                            >
                              Equipe definida
                            </Badge>
                          ) : (
                            <Badge variant="muted">Sem equipe</Badge>
                          )}
                        </div>
                        <EventStatusBadges
                          summary={event.statusSummary}
                          compact
                        />
                        <ContractBadge contract={event.contractSummary} />
                      </div>
                    </TableCell>
                    <TableCell className="pr-4 text-right align-top">
                      <div className="flex justify-end gap-1">
                        <Button asChild variant="outline" size="sm">
                          <Link to={`/eventos/${event.id}`}>Abrir</Link>
                        </Button>
                        {canDeleteRecords ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            data-delete-record-button="true"
                            onClick={() => setEventToDelete(event)}
                            aria-label={`Excluir evento ${event.name}`}
                            title="Excluir evento"
                            className="text-muted-foreground hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        ) : null}
                      </div>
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
      <ConfirmDeleteDialog
        open={Boolean(eventToDelete)}
        onOpenChange={(open) => {
          if (!open) setEventToDelete(null);
        }}
        entityLabel="evento"
        itemName={eventToDelete?.name ?? ''}
        itemCode={eventToDelete?.eventCode}
        itemDetails={eventToDelete?.clientDisplayName}
        warningText="Esta ação é permanente. Demandas e alocações não retiradas serão removidas com segurança (eventos com equipamentos em campo são bloqueados) e a exclusão ficará registrada na Auditoria."
        onConfirm={async () => {
          if (!eventToDelete) return;
          await deleteEvent(eventToDelete.id);
          setNotice(`Evento ${eventToDelete.name} excluído.`);
          await load();
        }}
      />
    </div>
  );
}

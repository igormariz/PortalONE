import { useCallback, useEffect, useState } from 'react';
import type {
  CoordinatorEventListItem,
  CoordinatorEventsResponse,
} from '@portalone/shared';
import {
  ArrowRight,
  ClipboardCheck,
  Clock3,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import {
  EventLifecycleBadge,
  EventOperationalTags,
} from '@/components/events/event-lifecycle-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  StudioEmptyState,
  StudioPageHeader,
} from '@/components/ui/studio-primitives';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import { listCoordinatorEvents } from '@/lib/resources';

const EVENT_DATE_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const EVENT_WEEKDAY_LONG_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
});
const EVENT_WEEKDAY_SHORT_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'short',
});

function capitalizeFirst(value: string): string {
  return value ? `${value.charAt(0).toUpperCase()}${value.slice(1)}` : value;
}

function formatCoordinatorEventDate(value: string): {
  date: string;
  weekdayLong: string;
  weekdayShort: string;
  title: string;
} {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return {
      date: '—',
      weekdayLong: '',
      weekdayShort: '',
      title: 'Data inválida',
    };
  }
  const date = EVENT_DATE_FORMATTER.format(parsed);
  const weekdayLong = capitalizeFirst(
    EVENT_WEEKDAY_LONG_FORMATTER.format(parsed),
  );
  const weekdayShort = capitalizeFirst(
    EVENT_WEEKDAY_SHORT_FORMATTER.format(parsed).replace(/\.$/, ''),
  );
  return {
    date,
    weekdayLong,
    weekdayShort,
    title: `${weekdayLong}, ${date}`,
  };
}

function extractVenueCityUf(address: string): string | null {
  const segments = address
    .split(' - ')
    .map((segment) => segment.trim())
    .filter(Boolean);
  for (let index = segments.length - 1; index >= 0; index -= 1) {
    const segment = segments[index];
    if (segment && /^[^/]+\/[A-Za-z]{2}$/.test(segment)) {
      return segment;
    }
  }
  return null;
}

const HEADER_CELL_CLASS =
  'border-b border-zinc-200/80 bg-[#faf9f6] px-1.5 py-2 text-left align-middle text-[10px] leading-3 font-bold tracking-[0.04em] text-zinc-500 uppercase sm:px-2 lg:px-1.5 xl:px-2.5';
const BODY_CELL_CLASS =
  'px-1.5 py-1.5 align-top sm:px-2 sm:py-2.5 lg:px-1.5 lg:py-2 xl:px-2.5 xl:py-2.5';

function CoordinatorEventsTable({
  events,
  onOpenEvent,
}: {
  events: CoordinatorEventListItem[];
  onOpenEvent: (eventId: string) => void;
}) {
  return (
    <section
      className="sv-surface min-w-0 overflow-hidden rounded-3xl"
      data-coordinator-events-table-card="true"
    >
      <table
        data-coordinator-events-table="true"
        className="w-full table-fixed border-collapse text-left text-xs"
      >
        <thead>
          <tr>
            <th
              scope="col"
              data-coordinator-column="date"
              className={`${HEADER_CELL_CLASS} w-[78px] sm:w-[92px] lg:w-[11%]`}
            >
              <span className="lg:hidden">DATA</span>
              <span className="hidden lg:inline">DATA DO EVENTO</span>
            </th>
            <th
              scope="col"
              data-coordinator-column="event"
              className={`${HEADER_CELL_CLASS} lg:w-[25.5%]`}
            >
              EVENTO
            </th>
            <th
              scope="col"
              data-coordinator-column="venue"
              className={`${HEADER_CELL_CLASS} hidden lg:table-cell lg:w-[14.5%]`}
            >
              LOCAL
            </th>
            <th
              scope="col"
              data-coordinator-column="producer"
              className={`${HEADER_CELL_CLASS} hidden lg:table-cell lg:w-[11.5%]`}
            >
              PRODUTOR
            </th>
            <th
              scope="col"
              data-coordinator-column="status"
              className={`${HEADER_CELL_CLASS} hidden lg:table-cell lg:w-[16%]`}
            >
              STATUS
            </th>
            <th
              scope="col"
              data-coordinator-column="field"
              className={`${HEADER_CELL_CLASS} hidden lg:table-cell lg:w-[10.5%]`}
            >
              CAMPO
            </th>
            <th
              scope="col"
              data-coordinator-column="action"
              className={`${HEADER_CELL_CLASS} w-[76px] text-right sm:w-[92px] lg:w-[11%]`}
            >
              AÇÃO
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-200/70 bg-white">
          {events.map((event) => {
            const dateInfo = formatCoordinatorEventDate(event.eventDate);
            const venueCityUf = extractVenueCityUf(event.venueAddress);
            const venueLocation = venueCityUf ?? event.venueAddress;
            return (
              <tr
                key={event.eventId}
                data-coordinator-event-row={event.eventId}
                data-coordinator-event-code={event.code}
                onClick={(clickEvent) => {
                  const target = clickEvent.target as HTMLElement | null;
                  if (target?.closest('a,button')) return;
                  onOpenEvent(event.eventId);
                }}
                className="group cursor-pointer transition-colors hover:bg-amber-50/45"
              >
                <td
                  className={`${BODY_CELL_CLASS} whitespace-nowrap`}
                  title={dateInfo.title}
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span
                      data-coordinator-event-date="true"
                      className="text-[11px] font-semibold whitespace-nowrap text-zinc-900 tabular-nums sm:text-xs"
                    >
                      {dateInfo.date}
                    </span>
                    {dateInfo.weekdayLong ? (
                      <>
                        <span className="hidden text-[10px] leading-3 font-medium text-zinc-500 lg:block">
                          {dateInfo.weekdayLong}
                        </span>
                        <span className="text-[10px] leading-3 font-medium text-zinc-500 lg:hidden">
                          {dateInfo.weekdayShort}
                        </span>
                      </>
                    ) : null}
                  </div>
                </td>

                <td className={BODY_CELL_CLASS}>
                  <div className="min-w-0 space-y-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span
                        data-coordinator-event-code-badge="true"
                        className="sv-stencil inline-flex shrink-0 items-center rounded-full border border-amber-300/80 bg-amber-50 px-2 py-0.5 text-[10px] leading-3 font-bold text-amber-950"
                      >
                        {event.code}
                      </span>
                      {event.isTravel ? (
                        <Badge
                          variant="warning"
                          className="px-1.5 py-0 text-[9px]"
                        >
                          Viagem
                        </Badge>
                      ) : null}
                      <span
                        data-coordinator-event-name="true"
                        className="min-w-0 text-xs leading-4 font-bold break-words text-zinc-900 sm:text-[13px]"
                      >
                        {event.name}
                      </span>
                    </div>
                    <p className="hidden text-[11px] leading-4 break-words text-zinc-500 lg:block">
                      {event.eventTypeName}
                      {event.eventLineName ? ` · ${event.eventLineName}` : ''}
                    </p>
                    <div className="min-w-0 space-y-0.5 lg:hidden">
                      <div className="flex min-w-0 items-start gap-1.5">
                        <p
                          data-coordinator-event-mobile-location="true"
                          className="flex min-w-0 flex-1 items-start gap-1 text-[10px] leading-4 text-zinc-500"
                          title={event.venueAddress || undefined}
                        >
                          <MapPin className="mt-0.5 size-3 shrink-0 text-amber-600" />
                          <span className="min-w-0 break-words">
                            {event.venueName}
                            {venueCityUf && venueCityUf !== event.venueName
                              ? ` · ${venueCityUf}`
                              : ''}
                          </span>
                        </p>
                        <span
                          data-coordinator-event-mobile-stages="true"
                          className="shrink-0 text-[10px] leading-4 font-semibold whitespace-nowrap text-zinc-600 tabular-nums"
                        >
                          {event.finishedDaysCount}/{event.daysCount} etapas
                        </span>
                      </div>
                      <span className="inline-flex min-w-0 flex-wrap items-center gap-1">
                        <EventLifecycleBadge
                          lifecycleStatus={event.lifecycleStatus}
                          lifecycleLabel={event.lifecycleLabel}
                          lifecycleTone={event.lifecycleTone}
                          compact
                        />
                        <EventOperationalTags tags={event.tags} compact />
                      </span>
                    </div>
                  </div>
                </td>

                <td
                  className={`${BODY_CELL_CLASS} hidden lg:table-cell`}
                  title={event.venueAddress || undefined}
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-[11px] leading-4 font-semibold break-words text-zinc-800 xl:text-xs">
                      {event.venueName}
                    </p>
                    <p className="text-[10px] leading-3 break-words text-zinc-500">
                      {venueLocation || '—'}
                    </p>
                  </div>
                </td>

                <td
                  className={`${BODY_CELL_CLASS} hidden lg:table-cell`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-[11px] leading-4 font-semibold break-words text-zinc-800 xl:text-xs">
                      {event.producerName ?? 'Não informado'}
                    </p>
                    {event.coordinatorName ? (
                      <p className="text-[10px] leading-3 break-words text-zinc-500">
                        Coordenador: {event.coordinatorName}
                      </p>
                    ) : null}
                  </div>
                </td>

                <td
                  className={`${BODY_CELL_CLASS} hidden lg:table-cell`}
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-1">
                    <EventLifecycleBadge
                      lifecycleStatus={event.lifecycleStatus}
                      lifecycleLabel={event.lifecycleLabel}
                      lifecycleTone={event.lifecycleTone}
                      compact
                    />
                    <EventOperationalTags tags={event.tags} compact />
                  </div>
                </td>

                <td
                  className={`${BODY_CELL_CLASS} hidden lg:table-cell`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <p
                      data-coordinator-event-summary="true"
                      className="text-[11px] leading-4 font-semibold whitespace-nowrap text-zinc-800 tabular-nums"
                    >
                      {event.finishedDaysCount}/{event.daysCount} etapas
                    </p>
                    <p
                      data-coordinator-event-presence="true"
                      className="text-[10px] leading-3 break-words text-zinc-500 tabular-nums"
                    >
                      {event.presentCount} pres. · {event.absentCount} aus. ·{' '}
                      {event.totalAssignments} vínc.
                    </p>
                  </div>
                </td>

                <td
                  className={`${BODY_CELL_CLASS} text-right align-middle`}
                >
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="inline-flex h-9 min-h-[36px] min-w-[44px] rounded-xl border-zinc-300/90 bg-white px-1.5 text-[11px] font-bold text-zinc-900 shadow-2xs hover:border-amber-300 hover:bg-amber-50 xl:px-2"
                  >
                    <Link
                      to={`/coordenador/eventos/${event.eventId}`}
                      data-coordinator-open-event={event.eventId}
                      aria-label={`Abrir evento ${event.code}`}
                      onClick={(clickEvent) => clickEvent.stopPropagation()}
                    >
                      <span className="hidden 2xl:inline">Abrir evento</span>
                      <span className="2xl:hidden">Abrir</span>
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

export function CoordinatorPage() {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const [response, setResponse] = useState<CoordinatorEventsResponse | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [includePast, setIncludePast] = useState(false);
  const [coordinatorUserId, setCoordinatorUserId] = useState<string | null>(
    null,
  );

  const canViewAll =
    response?.canViewAll ?? hasPermission('coordinator:view_all');

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const result = await listCoordinatorEvents({
          search: debouncedSearch.trim() || undefined,
          includePast,
          coordinatorUserId: coordinatorUserId || undefined,
        });
        setResponse(result);
      } catch (caught) {
        if (!silent) setError(getErrorMessage(caught));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [debouncedSearch, includePast, coordinatorUserId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useRealtimeSubscription({
    domains: ['coordinator', 'events', 'logistics_team', 'equipment_lists'],
    debounceMs: 200,
    onEvent: () => {
      void load(true);
    },
  });

  const events = response?.items ?? [];

  return (
    <div className="min-w-0 space-y-5" data-coordinator-page="true">
      <StudioPageHeader
        eyebrow="OPERAÇÃO EM CAMPO"
        title="Painel do Coordenador"
        subtitle="Acompanhe os eventos atribuídos a você, registre os status de campo e mantenha a lista de presença atualizada."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCw className={loading ? 'size-3.5 animate-spin' : 'size-3.5'} />
            Atualizar
          </Button>
        }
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

      <section
        className="sv-glass-bar min-w-0 rounded-3xl p-3 sm:p-4"
        data-coordinator-filters="true"
      >
        <div className="grid min-w-0 gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)] lg:items-end">
          <div className="relative min-w-0 md:col-span-2 lg:col-span-1">
            <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-zinc-400">
              <Search
                data-coordinator-search-icon="true"
                className="size-4"
              />
            </span>
            <Input
              data-coordinator-search-input="true"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por código (ex.: E00001 ou 1), nome ou local..."
              aria-label="Buscar eventos do coordenador"
              className="pl-10"
            />
          </div>

          <div className="flex min-h-11 min-w-0 items-center justify-between gap-3 rounded-xl border border-zinc-200/90 bg-white px-3">
            <Label
              htmlFor="coordinator-include-past"
              className="min-w-0 cursor-pointer text-xs font-semibold text-zinc-700"
            >
              Mostrar passados
            </Label>
            <Switch
              id="coordinator-include-past"
              checked={includePast}
              onCheckedChange={setIncludePast}
              aria-label="Mostrar passados"
            />
          </div>

          {canViewAll ? (
            <div className="min-w-0 space-y-1.5">
              <Label
                htmlFor="coordinator-filter"
                className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase"
              >
                Coordenador
              </Label>
              <Select
                id="coordinator-filter"
                value={coordinatorUserId ?? ''}
                onChange={(event) =>
                  setCoordinatorUserId(event.target.value || null)
                }
                aria-label="Filtrar por coordenador"
              >
                <option value="">Todos os coordenadores</option>
                {(response?.coordinators ?? []).map((coordinator) => (
                  <option key={coordinator.userId} value={coordinator.userId}>
                    {coordinator.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
        <span className="sv-stencil font-semibold">
          {events.length} evento{events.length === 1 ? '' : 's'} encontrado
          {events.length === 1 ? '' : 's'}
        </span>
        {loading ? (
          <Loader2 className="size-4 animate-spin text-amber-600" />
        ) : null}
      </div>

      {loading && events.length === 0 ? (
        <div className="sv-surface flex min-h-48 items-center justify-center gap-2 rounded-3xl text-sm text-zinc-500">
          <Loader2 className="size-4 animate-spin text-amber-600" />
          Carregando eventos do coordenador...
        </div>
      ) : events.length === 0 ? (
        <StudioEmptyState
          icon={<ClipboardCheck className="size-5" />}
          title="Nenhum evento encontrado"
          description={
            includePast
              ? 'Não há eventos atribuídos a você para os filtros aplicados.'
              : 'Não há eventos futuros atribuídos a você. Ative "Mostrar passados" para consultar o histórico.'
          }
        />
      ) : (
        <CoordinatorEventsTable
          events={events}
          onOpenEvent={(eventId) => navigate(`/coordenador/eventos/${eventId}`)}
        />
      )}

      {response ? (
        <p className="flex items-center gap-1.5 text-[11px] text-zinc-400">
          <Clock3 className="size-3" />
          Última atualização: {formatDateTime(new Date())}
        </p>
      ) : null}
    </div>
  );
}

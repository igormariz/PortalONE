import { useCallback, useEffect, useState } from 'react';
import type {
  CoordinatorEventListItem,
  CoordinatorEventsResponse,
} from '@portalone/shared';
import {
  ArrowRight,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  Clock3,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  UserRound,
  UsersRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { EventStatusBadges } from '@/components/events/event-status-badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Switch } from '@/components/ui/switch';
import {
  StudioEmptyState,
  StudioPageHeader,
} from '@/components/ui/studio-primitives';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import { listCoordinatorEvents } from '@/lib/resources';
import { formatWeekdayDate } from '@/components/coordinator/coordinator-ui';

function CoordinatorEventCard({ event }: { event: CoordinatorEventListItem }) {
  return (
    <article
      data-coordinator-event-card={event.eventId}
      data-coordinator-event-code={event.code}
      className="sv-surface sv-surface-interactive flex min-w-0 flex-col gap-3 rounded-3xl p-4 sm:p-5"
    >
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
            {event.code}
          </span>
          {event.isTravel ? <Badge variant="warning">Viagem</Badge> : null}
        </div>
        <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-semibold text-zinc-600">
          <CalendarDays className="size-3.5 shrink-0 text-amber-600" />
          <span className="break-words">{formatWeekdayDate(event.eventDate)}</span>
        </span>
      </div>

      <div className="min-w-0 space-y-1">
        <h2 className="text-base leading-snug font-bold break-words text-zinc-900 sm:text-lg">
          {event.name}
        </h2>
        <p className="text-xs text-zinc-500">
          {event.eventTypeName}
          {event.eventLineName ? ` · ${event.eventLineName}` : ''}
        </p>
      </div>

      <EventStatusBadges summary={event.statusSummary} compact />

      <div className="min-w-0 space-y-1.5 text-xs text-zinc-600">
        <p className="flex min-w-0 items-start gap-1.5">
          <MapPin className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
          <span className="min-w-0 break-words">
            <span className="font-semibold text-zinc-800">{event.venueName}</span>
            <span className="block text-[11px] leading-4 text-zinc-500">
              {event.venueAddress}
            </span>
          </span>
        </p>
        <p className="flex min-w-0 items-start gap-1.5">
          <UserRound className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
          <span className="min-w-0 break-words">
            Produtor: {event.producerName ?? 'Não informado'}
          </span>
        </p>
        {event.coordinatorName ? (
          <p className="flex min-w-0 items-start gap-1.5">
            <ClipboardCheck className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
            <span className="min-w-0 break-words">
              Coordenador: {event.coordinatorName}
            </span>
          </p>
        ) : null}
      </div>

      <div className="mt-auto flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
        <div className="min-w-0 space-y-0.5 text-[11px] text-zinc-600">
          <p
            data-coordinator-event-summary="true"
            className="inline-flex flex-wrap items-center gap-1 font-semibold"
          >
            <CalendarRange className="size-3.5 shrink-0 text-amber-600" />
            <span>
              {event.finishedDaysCount}/{event.daysCount} etapas ·{' '}
              {event.presentCount} presentes
            </span>
          </p>
          <p className="flex flex-wrap items-center gap-1 text-[10px] text-zinc-500">
            <UsersRound className="size-3 shrink-0 text-amber-600" />
            <span>
              {event.presentCount} presente{event.presentCount === 1 ? '' : 's'} ·{' '}
              {event.absentCount} ausente{event.absentCount === 1 ? '' : 's'} ·{' '}
              {event.totalAssignments} vínculo
              {event.totalAssignments === 1 ? '' : 's'}
            </span>
          </p>
        </div>
        <Button
          asChild
          size="sm"
          className="min-h-11 rounded-xl bg-zinc-900 text-white"
        >
          <Link to={`/coordenador/eventos/${event.eventId}`}>
            Abrir evento
            <ArrowRight className="size-3.5" />
          </Link>
        </Button>
      </div>
    </article>
  );
}

export function CoordinatorPage() {
  const { hasPermission } = useAuth();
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

      <section className="sv-glass-bar min-w-0 rounded-3xl p-4">
        <div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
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
              <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                Coordenador
              </p>
              <SearchableSelect
                value={coordinatorUserId}
                onChange={(value) => setCoordinatorUserId(value ?? null)}
                placeholder="Todos os coordenadores"
                searchPlaceholder="Buscar coordenador..."
                allowClear
                options={(response?.coordinators ?? []).map((coordinator) => ({
                  value: coordinator.userId,
                  label: coordinator.name,
                }))}
                aria-label="Filtrar por coordenador"
              />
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
        <div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {events.map((event) => (
            <CoordinatorEventCard key={event.eventId} event={event} />
          ))}
        </div>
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

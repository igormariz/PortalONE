import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  EquipmentStatusFilter,
  LogisticsEventListQuery,
  LogisticsEventListResponse,
  LogisticsEventSummary,
  LogisticsKit,
  LogisticsKpiSummary,
  WarehouseLocation,
} from '@portalone/shared';
import {
  COMPANY_UNIT_TYPE_LABELS,
  EQUIPMENT_STATUS_LABELS,
  EQUIPMENT_STATUSES,
} from '@portalone/shared';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Boxes,
  Calendar as CalendarIcon,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FileText,
  Layers,
  ListFilter,
  MapPin,
  PackageCheck,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Truck,
  UserRound,
  UsersRound,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useCanDeleteRecords, usePermission } from '@/auth/use-permission';
import { TeamsKanbanBoard } from '@/components/logistics/teams-kanban-board';
import { TechnicalProjectDialog } from '@/components/logistics/technical-project-dialog';
import {
  LogisticsProgress,
  LogisticsUnitBadge,
} from '@/components/logistics/logistics-common';
import {
  EventLifecycleBadge,
  EventOperationalTags,
} from '@/components/events/event-lifecycle-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import {
  SearchableSelect,
  type SearchableSelectOption,
} from '@/components/ui/searchable-select';
import { Select } from '@/components/ui/select';
import {
  AvailabilityBadge,
  CategoryPill,
  DateTicketStamp,
  StudioEmptyState,
  StudioKpiCard,
  StudioPageHeader,
  StudioSlidingTabs,
} from '@/components/warehouse/studio-primitives';
import { WarehouseModelImage } from '@/components/warehouse/warehouse-common';
import {
  categoryOption,
  renderCategoryOption,
} from '@/components/warehouse/warehouse-search-options';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  deleteLogisticsKit,
  getLogisticsKpiSummary,
  listCompanyUnits,
  listLogisticsEvents,
  listLogisticsKits,
  listLogisticsCatalogCategories,
  setLogisticsKitActive,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 20;
type TabId = 'equipment-lists' | 'equipment-kits' | 'teams';
type EventsViewMode = 'list' | 'calendar';

function tabFromQuery(value: string | null): TabId {
  if (value === 'equipment-kits' || value === 'kits') return 'equipment-kits';
  if (value === 'teams') return 'teams';
  return 'equipment-lists';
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
      className="fixed right-4 bottom-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 shadow-lg"
    >
      <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
      <span className="min-w-0">{message}</span>
      <button
        type="button"
        className="shrink-0 text-xs font-semibold underline"
        onClick={onClose}
      >
        Fechar
      </button>
    </div>
  );
}

function FilterPill<T extends string>({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  value?: T;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'min-h-9 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
        active
          ? 'border-amber-400 bg-amber-500/15 text-amber-950 shadow-2xs'
          : 'border-zinc-200/90 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900',
      )}
    >
      {label}
    </button>
  );
}

function LogisticsCallSheetCard({
  event,
  onOpenTechnicalProject,
}: {
  event: LogisticsEventSummary;
  onOpenTechnicalProject: (event: LogisticsEventSummary) => void;
}) {
  const windowDefined = Boolean(
    event.logisticsDepartureAt && event.logisticsReturnAt,
  );
  const revised =
    Boolean(event.logisticsListSentAt && event.logisticsListUpdatedAt) &&
    new Date(event.logisticsListUpdatedAt!).getTime() >
      new Date(event.logisticsListSentAt!).getTime();

  return (
    <article
      data-logistics-event-card={event.id}
      className="sv-surface sv-surface-interactive min-w-0 rounded-3xl p-4 sm:p-5"
    >
      <div className="flex min-w-0 flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-3.5">
          <DateTicketStamp
            isoDate={event.logisticsDepartureAt ?? event.eventStartAt}
            highlight={event.logisticsListStatus === 'ENVIADA'}
          />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                {event.eventCode}
              </span>
              <EventLifecycleBadge
                lifecycleStatus={event.lifecycleStatus}
                lifecycleLabel={event.lifecycleLabel}
                lifecycleTone={event.lifecycleTone}
                compact
              />
              <EventOperationalTags tags={event.tags} compact />
              {event.isTravel ? <Badge variant="warning">Viagem</Badge> : null}
              {revised ? (
                <Badge variant="warning">Revisada após envio</Badge>
              ) : null}
            </div>

            <Link
              to={`/logistica/eventos/${event.id}`}
              title={event.name}
              className="block truncate text-base font-bold text-zinc-900 hover:text-amber-800 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:text-lg"
            >
              {event.name}
            </Link>

            <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600">
              <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
                <UserRound className="size-3.5 shrink-0 text-amber-600" />
                <span className="truncate font-medium text-zinc-800">
                  {event.clientDisplayName}
                </span>
              </span>
              <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
                <MapPin className="size-3.5 shrink-0 text-amber-600" />
                <span className="truncate">
                  {event.venueName}
                  {event.venueCityUf ? ` · ${event.venueCityUf}` : ''}
                </span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-3 border-t border-zinc-200/70 pt-3 xl:w-[440px] xl:shrink-0 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-5 2xl:w-[460px]">
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Janela Logística
              </p>
              {windowDefined ? (
                <div className="space-y-0.5 text-xs text-zinc-700">
                  <p className="sv-stencil truncate">
                    Saída:{' '}
                    <strong>{formatDateTime(event.logisticsDepartureAt)}</strong>
                  </p>
                  <p className="sv-stencil truncate text-amber-900">
                    Retorno:{' '}
                    <strong>{formatDateTime(event.logisticsReturnAt)}</strong>
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <Badge variant="warning">Janela pendente</Badge>
                  <p className="truncate text-[11px] text-zinc-500">
                    Evento: {formatDateTime(event.eventStartAt)}
                  </p>
                </div>
              )}
            </div>

            <div className="flex min-w-0 flex-col justify-between gap-2.5">
              <LogisticsProgress counts={event.counts} compact />
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-logistics-technical-project-trigger={event.id}
              title="Gerenciar versões do projeto técnico em PDF"
              className="w-full rounded-xl border-zinc-300/90 bg-white sm:w-auto"
              onClick={() => onOpenTechnicalProject(event)}
            >
              <FileText className="size-4 text-amber-600" />
              <span>Projeto técnico</span>
              {event.technicalProjectCurrentVersion ? (
                <span
                  data-technical-project-version-badge={
                    event.technicalProjectCurrentVersion.versionNumber
                  }
                  className="sv-stencil inline-flex items-center rounded-full border border-amber-300/80 bg-amber-50 px-1.5 py-0.5 text-[9px] leading-none font-bold text-amber-950"
                >
                  v{event.technicalProjectCurrentVersion.versionNumber}
                </span>
              ) : null}
            </Button>
            <Button
              asChild
              size="sm"
              variant={
                event.logisticsListStatus === 'RASCUNHO'
                  ? 'default'
                  : 'outline'
              }
              className="w-full rounded-xl sm:w-auto"
            >
              <Link to={`/logistica/eventos/${event.id}`}>
                {event.logisticsListStatus === 'RASCUNHO'
                  ? 'Montar Lista'
                  : 'Abrir Reserva'}
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function LogisticsMonthlyCalendar({
  events,
  cursor,
  onChangeMonth,
}: {
  events: LogisticsEventSummary[];
  cursor: { year: number; month: number };
  onChangeMonth: (next: { year: number; month: number }) => void;
}) {
  const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
  const firstWeekday = new Date(cursor.year, cursor.month, 1).getDay();

  const eventsByDay = useMemo(() => {
    const map = new Map<number, LogisticsEventSummary[]>();
    const monthStart = new Date(cursor.year, cursor.month, 1, 0, 0, 0, 0);
    const monthEnd = new Date(
      cursor.year,
      cursor.month,
      daysInMonth,
      23,
      59,
      59,
      999,
    );

    for (const event of events) {
      const startRaw = new Date(
        event.logisticsDepartureAt ?? event.eventStartAt,
      );
      const endRaw = new Date(event.logisticsReturnAt ?? event.eventEndAt);
      if (Number.isNaN(startRaw.getTime()) || Number.isNaN(endRaw.getTime())) {
        continue;
      }
      if (endRaw < monthStart || startRaw > monthEnd) continue;

      const startDay =
        startRaw < monthStart ? 1 : Math.max(1, startRaw.getDate());
      const endDay =
        endRaw > monthEnd
          ? daysInMonth
          : Math.min(daysInMonth, endRaw.getDate());

      for (let day = startDay; day <= endDay; day += 1) {
        const list = map.get(day) ?? [];
        list.push(event);
        map.set(day, list);
      }
    }
    return map;
  }, [events, cursor.year, cursor.month, daysInMonth]);

  const activeDays = useMemo(
    () =>
      Array.from({ length: daysInMonth }, (_, i) => i + 1).filter(
        (day) => (eventsByDay.get(day)?.length ?? 0) > 0,
      ),
    [daysInMonth, eventsByDay],
  );

  function shiftMonth(delta: number) {
    const date = new Date(cursor.year, cursor.month + delta, 1);
    onChangeMonth({ year: date.getFullYear(), month: date.getMonth() });
  }

  return (
    <section className="sv-surface space-y-4 rounded-3xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="sv-eyebrow">CALENDÁRIO OPERACIONAL</p>
          <h2 className="text-lg font-bold text-zinc-900">
            {MONTH_NAMES_PT[cursor.month]} de {cursor.year}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => shiftMonth(-1)}
            aria-label="Mês anterior"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const now = new Date();
              onChangeMonth({
                year: now.getFullYear(),
                month: now.getMonth(),
              });
            }}
          >
            Hoje
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => shiftMonth(1)}
            aria-label="Próximo mês"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      {/* Mobile agenda cards (< md): zero horizontal overflow on 390x844 */}
      <div className="space-y-2.5 md:hidden">
        {activeDays.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-zinc-200 p-6 text-center text-xs text-zinc-500">
            Nenhum evento filtrado neste mês.
          </p>
        ) : (
          activeDays.map((day) => {
            const dayEvents = eventsByDay.get(day) ?? [];
            return (
              <div
                key={day}
                className="rounded-2xl border border-zinc-200/90 bg-[#faf9f6] p-3"
              >
                <p className="sv-stencil text-xs font-bold text-amber-900">
                  Dia {String(day).padStart(2, '0')}/
                  {String(cursor.month + 1).padStart(2, '0')}
                </p>
                <div className="mt-2 space-y-1.5">
                  {dayEvents.map((item) => (
                    <Link
                      key={item.id}
                      to={`/logistica/eventos/${item.id}`}
                      className="block truncate rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-900 hover:border-amber-400"
                    >
                      <span className="sv-stencil font-bold text-amber-800">
                        {item.eventCode}
                      </span>{' '}
                      · {item.name}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop 7-column calendar (md+) */}
      <div className="hidden md:block">
        <div className="grid grid-cols-7 gap-1.5 text-center font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          {WEEKDAY_LABELS.map((label) => (
            <div key={label} className="py-1.5">
              {label}
            </div>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1.5">
          {Array.from({ length: firstWeekday }, (_, index) => (
            <div
              key={`pad-${index}`}
              className="min-h-24 rounded-2xl border border-transparent bg-zinc-100/40"
            />
          ))}
          {Array.from({ length: daysInMonth }, (_, index) => {
            const day = index + 1;
            const dayEvents = eventsByDay.get(day) ?? [];
            return (
              <div
                key={day}
                className={cn(
                  'min-h-24 min-w-0 rounded-2xl border p-2',
                  dayEvents.length > 0
                    ? 'border-amber-200/90 bg-amber-50/30'
                    : 'border-zinc-200/80 bg-[#faf9f6]/60',
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="sv-stencil text-xs font-bold text-zinc-700">
                    {String(day).padStart(2, '0')}
                  </span>
                  {dayEvents.length > 0 ? (
                    <span className="sv-stencil rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                      {dayEvents.length}
                    </span>
                  ) : null}
                </div>
                <div className="mt-1.5 space-y-1">
                  {dayEvents.slice(0, 3).map((item) => (
                    <Link
                      key={item.id}
                      to={`/logistica/eventos/${item.id}`}
                      className="block truncate rounded-lg border border-zinc-200/90 bg-white px-1.5 py-1 text-[10px] font-semibold text-zinc-800 hover:border-amber-400"
                      title={`${item.eventCode} · ${item.name}`}
                    >
                      <span className="sv-stencil text-amber-800">
                        {item.eventCode}
                      </span>{' '}
                      {item.name}
                    </Link>
                  ))}
                  {dayEvents.length > 3 ? (
                    <p className="text-[10px] font-medium text-zinc-500">
                      +{dayEvents.length - 3} evento(s)
                    </p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function LogisticsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const tab = tabFromQuery(rawTab);
  const focusEventId = searchParams.get('eventId');
  const canManage = usePermission('logistics:manage');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (rawTab === tab) return;
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  }, [rawTab, tab, searchParams, setSearchParams]);

  const changeTab = (nextTab: TabId) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextTab);
    if (nextTab !== 'teams') next.delete('eventId');
    setSearchParams(next, { replace: true });
  };

  const clearTeamFocus = () => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', 'teams');
    next.delete('eventId');
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  return (
    <div
      data-logistics-page="true"
      data-logistics-tab={tab}
      className="min-w-0 space-y-4 sm:space-y-5"
    >
      <StudioPageHeader
        eyebrow="OPERAÇÃO & PLANEJAMENTO"
        title="Logística & Reservas"
        subtitle="Defina janelas logísticas, monte listas de equipamentos por evento aplicando Kits de equipamentos ou modelos e acompanhe a separação física do Armazém."
      />

      <StudioSlidingTabs<TabId>
        ariaLabel="Abas da logística"
        activeTab={tab}
        onChange={changeTab}
        tabs={[
          {
            id: 'equipment-lists',
            label: 'Lista de equipamentos',
            icon: <Truck className="size-4" />,
          },
          {
            id: 'equipment-kits',
            label: 'Kits de equipamentos',
            icon: <Layers className="size-4" />,
          },
          {
            id: 'teams',
            label: 'Equipes',
            icon: <UsersRound className="size-4" />,
          },
        ]}
      />

      {tab === 'equipment-lists' ? (
        <LogisticsEventsTab canManage={canManage} />
      ) : tab === 'equipment-kits' ? (
        <LogisticsKitsTab canManage={canManage} onNotice={setNotice} />
      ) : (
        <TeamsKanbanBoard
          focusEventId={focusEventId}
          onClearFocus={clearTeamFocus}
        />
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
  const [viewMode, setViewMode] = useState<EventsViewMode>('list');
  const [calendarCursor, setCalendarCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [status, setStatus] =
    useState<LogisticsEventListQuery['status']>('ALL');
  const [equipmentStatus, setEquipmentStatus] =
    useState<EquipmentStatusFilter>('ALL');
  const [logisticsWindow, setLogisticsWindow] =
    useState<LogisticsEventListQuery['logisticsWindow']>('ALL');
  const [allocationProgress, setAllocationProgress] =
    useState<LogisticsEventListQuery['allocationProgress']>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [technicalProjectEvent, setTechnicalProjectEvent] =
    useState<LogisticsEventSummary | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }

    try {
      const [events, kpis] = await Promise.all([
        listLogisticsEvents({
          q: debouncedSearch.trim() || undefined,
          status,
          equipmentStatus,
          listStatus: 'ALL',
          logisticsWindow,
          allocationProgress,
          dateFrom: dateFrom
            ? new Date(`${dateFrom}T00:00:00`).toISOString()
            : undefined,
          dateTo: dateTo
            ? new Date(`${dateTo}T23:59:59.999`).toISOString()
            : undefined,
          page,
          pageSize: viewMode === 'calendar' ? 100 : PAGE_SIZE,
        }),
        getLogisticsKpiSummary(),
      ]);
      setResult(events);
      setSummary(kpis);
    } catch (caught) {
      if (!silent) setError(getErrorMessage(caught));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [
    debouncedSearch,
    status,
    equipmentStatus,
    logisticsWindow,
    allocationProgress,
    dateFrom,
    dateTo,
    page,
    viewMode,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  useRealtimeSubscription({
    domains: [
      'equipment_lists',
      'logistics_events',
      'logistics_team',
      'events',
      'contracts',
      'warehouse',
    ],
    onEvent: () => {
      void load(true);
    },
  });

  const events = result?.items ?? [];
  const activeTechnicalProjectEvent = technicalProjectEvent
    ? (events.find((event) => event.id === technicalProjectEvent.id) ??
      technicalProjectEvent)
    : null;
  const total = result?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters =
    Boolean(search.trim()) ||
    status !== 'ALL' ||
    equipmentStatus !== 'ALL' ||
    logisticsWindow !== 'ALL' ||
    allocationProgress !== 'ALL' ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  function resetFilters() {
    setSearch('');
    setStatus('ALL');
    setEquipmentStatus('ALL');
    setLogisticsWindow('ALL');
    setAllocationProgress('ALL');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  }

  return (
    <div className="min-w-0 space-y-4">
      <div className="grid min-w-0 grid-cols-2 gap-2.5 sm:gap-3.5 xl:grid-cols-4">
        <StudioKpiCard
          label="Janela Pendente"
          value={summary?.pendingWindow ?? '—'}
          caption="Eventos aguardando saída/retorno"
          tone="amber"
          spotlight
          icon={<CalendarClock className="size-4" />}
        />
        <StudioKpiCard
          label="Listas em Rascunho"
          value={summary?.draftLists ?? '—'}
          caption="Em montagem pela Logística"
          tone="default"
          icon={<Layers className="size-4" />}
        />
        <StudioKpiCard
          label="Enviadas ao Armazém"
          value={summary?.sentToWarehouse ?? '—'}
          caption="Liberadas na fila de Expedição"
          tone="emerald"
          icon={<PackageCheck className="size-4" />}
        />
        <StudioKpiCard
          label="Em Campo / Avarias"
          value={
            summary ? `${summary.inField} / ${summary.recentDamages}` : '—'
          }
          caption="Unidades retiradas e avarias (30d)"
          tone={(summary?.recentDamages ?? 0) > 0 ? 'rose' : 'blue'}
          icon={<Truck className="size-4" />}
        />
      </div>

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

      <section className="sv-glass-bar min-w-0 space-y-3.5 rounded-3xl p-4">
        <div className="flex min-w-0 flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Buscar E00001 ou 1, evento, cliente ou local..."
              className="rounded-xl bg-white pl-10"
              aria-label="Buscar eventos na logística"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Modo de visualização de eventos"
              className="inline-flex rounded-xl border border-zinc-200/90 bg-white p-1"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                onClick={() => setViewMode('list')}
                className={cn(
                  'inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors',
                  viewMode === 'list'
                    ? 'bg-amber-500/15 text-amber-950'
                    : 'text-zinc-600 hover:text-zinc-900',
                )}
              >
                <Truck className="size-3.5" />
                Lista
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'calendar'}
                onClick={() => setViewMode('calendar')}
                className={cn(
                  'inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors',
                  viewMode === 'calendar'
                    ? 'bg-amber-500/15 text-amber-950'
                    : 'text-zinc-600 hover:text-zinc-900',
                )}
              >
                <CalendarIcon className="size-3.5" />
                Calendário
              </button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-xl bg-white"
              onClick={() => setShowAdvancedFilters((current) => !current)}
            >
              <ListFilter className="size-4" />
              Filtros
            </Button>

            {hasFilters ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetFilters}
              >
                <RotateCcw className="size-3.5" />
                Limpar
              </Button>
            ) : null}

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-xl bg-white"
              onClick={() => void load()}
              disabled={loading}
            >
              <RefreshCw
                className={loading ? 'size-4 animate-spin' : 'size-4'}
              />
              Atualizar
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <FilterPill
            active={equipmentStatus === 'ALL'}
            label="Todos os status"
            onClick={() => {
              setEquipmentStatus('ALL');
              setPage(1);
            }}
          />
          {EQUIPMENT_STATUSES.map((value) => (
            <FilterPill
              key={value}
              active={equipmentStatus === value}
              label={EQUIPMENT_STATUS_LABELS[value]}
              onClick={() => {
                setEquipmentStatus(value);
                setPage(1);
              }}
            />
          ))}
          <span className="mx-1 hidden h-4 w-px bg-zinc-300 sm:inline-block" />
          <FilterPill
            active={logisticsWindow === 'PENDING'}
            label="Janela Pendente"
            onClick={() => {
              setLogisticsWindow((current) =>
                current === 'PENDING' ? 'ALL' : 'PENDING',
              );
              setPage(1);
            }}
          />
          <FilterPill
            active={logisticsWindow === 'DEFINED'}
            label="Janela Definida"
            onClick={() => {
              setLogisticsWindow((current) =>
                current === 'DEFINED' ? 'ALL' : 'DEFINED',
              );
              setPage(1);
            }}
          />
        </div>

        {showAdvancedFilters ? (
          <div className="space-y-3 border-t border-zinc-200/80 pt-3">
            <div className="space-y-1.5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Status do Evento
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['ALL', 'Todos'],
                    ['PLANEJAMENTO', 'Planejamento'],
                    ['EM_EXECUCAO', 'Em execução'],
                    ['FINALIZADO', 'Finalizado'],
                    ['CANCELADO', 'Cancelado'],
                  ] as const
                ).map(([val, label]) => (
                  <FilterPill
                    key={val}
                    active={status === val}
                    label={label}
                    onClick={() => {
                      setStatus(val);
                      setPage(1);
                    }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Progresso de Separação no Armazém
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['ALL', 'Todo o progresso'],
                    ['UNPLANNED', 'Sem alocação'],
                    ['PARTIAL', 'Parcial'],
                    ['COMPLETE', 'Completo'],
                    ['IN_FIELD', 'Em campo'],
                  ] as const
                ).map(([val, label]) => (
                  <FilterPill
                    key={val}
                    active={allocationProgress === val}
                    label={label}
                    onClick={() => {
                      setAllocationProgress(val);
                      setPage(1);
                    }}
                  />
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-zinc-600">Data inicial</p>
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
                <p className="text-xs font-medium text-zinc-600">Data final</p>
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
          </div>
        ) : null}
      </section>

      {loading && events.length === 0 ? (
        <div className="sv-surface flex flex-col items-center justify-center rounded-3xl py-14 text-center">
          <Truck className="size-8 animate-pulse text-amber-600" />
          <p className="mt-2 text-sm text-zinc-600">
            Carregando reservas e eventos...
          </p>
        </div>
      ) : events.length === 0 ? (
        <StudioEmptyState
          icon={<PackageCheck className="size-5" />}
          title="Nenhum evento encontrado"
          description="Ajuste os filtros de busca ou aguarde novos eventos gerados a partir de contratos assinados no CRM."
        />
      ) : viewMode === 'calendar' ? (
        <LogisticsMonthlyCalendar
          events={events}
          cursor={calendarCursor}
          onChangeMonth={setCalendarCursor}
        />
      ) : (
        <>
          <div className="space-y-3">
            {events.map((event) => (
              <LogisticsCallSheetCard
                key={event.id}
                event={event}
                onOpenTechnicalProject={setTechnicalProjectEvent}
              />
            ))}
          </div>

          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-xs text-zinc-500">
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

      {canManage ? (
        <p className="text-xs text-zinc-500">
          Abra um evento para definir a janela logística, aplicar Kits de
          equipamentos ou modelos e enviar a lista para separação no Armazém.
        </p>
      ) : null}

      <TechnicalProjectDialog
        open={Boolean(activeTechnicalProjectEvent)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setTechnicalProjectEvent(null);
        }}
        event={activeTechnicalProjectEvent}
        canUpload={canManage}
        onChanged={() => void load(true)}
      />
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
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const canDeleteRecords = useCanDeleteRecords();
  const [kits, setKits] = useState<LogisticsKit[]>([]);
  const [deleteKitTarget, setDeleteKitTarget] = useState<LogisticsKit | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] =
    useState<SearchableSelectOption | null>(null);
  const [unitFilter, setUnitFilter] = useState(
    () => searchParams.get('unitId') ?? '',
  );
  const [units, setUnits] = useState<WarehouseLocation[]>([]);
  const [isActive, setIsActive] = useState<'all' | 'true' | 'false'>('true');

  useEffect(() => {
    let active = true;
    listCompanyUnits({ isActive: 'true', hasWarehouse: true })
      .then((rows) => {
        if (!active) return;
        setUnits(
          [...rows].sort((left, right) => {
            if (left.unitType !== right.unitType) {
              if (left.unitType === 'MATRIZ') return -1;
              if (right.unitType === 'MATRIZ') return 1;
            }
            return left.name.localeCompare(right.name, 'pt-BR', {
              sensitivity: 'base',
            });
          }),
        );
      })
      .catch(() => {
        if (active) setUnits([]);
      });
    return () => {
      active = false;
    };
  }, []);

  function changeUnitFilter(value: string) {
    setUnitFilter(value);
    const next = new URLSearchParams(searchParams);
    if (value) next.set('unitId', value);
    else next.delete('unitId');
    next.set('tab', 'equipment-kits');
    setSearchParams(next, { replace: true });
  }

  function openKitForm(kitId?: string) {
    if (kitId) {
      navigate(`/logistica/kits/${kitId}`);
      return;
    }
    navigate(
      unitFilter
        ? `/logistica/kits/novo?unitId=${encodeURIComponent(unitFilter)}`
        : '/logistica/kits/novo',
    );
  }

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      setKits(
        await listLogisticsKits({
          q: debouncedSearch.trim() || undefined,
          categoryId: categoryId ?? undefined,
          unitId: unitFilter || undefined,
          isActive,
        }),
      );
    } catch (caught) {
      if (!silent) setError(getErrorMessage(caught));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [debouncedSearch, categoryId, unitFilter, isActive]);

  useEffect(() => {
    void load();
  }, [load]);

  useRealtimeSubscription({
    domains: [
      'logistics_events',
      'warehouse_inventory',
      'logistics_team',
      'warehouse',
      'settings',
    ],
    onEvent: () => {
      void load(true);
    },
  });

  const kpiStats = useMemo(() => {
    const activeKits = kits.filter((item) => item.isActive);
    const readyInStock = activeKits.filter(
      (item) => item.maxPhysicalKits > 0,
    ).length;
    const totalComponents = kits.reduce(
      (sum, item) => sum + item.items.length,
      0,
    );
    return {
      activeCount: activeKits.length,
      readyInStock,
      totalComponents,
    };
  }, [kits]);

  async function toggleKit(kit: LogisticsKit) {
    try {
      await setLogisticsKitActive(kit.id, !kit.isActive);
      onNotice(
        kit.isActive
          ? 'Kit de equipamentos arquivado.'
          : 'Kit de equipamentos reativado.',
      );
      await load();
    } catch (caught) {
      setError(getErrorMessage(caught));
    }
  }

  return (
    <div className="min-w-0 space-y-4">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3.5">
        <StudioKpiCard
          label="Kits de equipamentos ativos"
          value={kpiStats.activeCount}
          caption="Receitas prontas para aplicação"
          tone="amber"
          spotlight
          icon={<Layers className="size-4" />}
        />
        <StudioKpiCard
          label="Prontos no Estoque"
          value={kpiStats.readyInStock}
          caption="Kits de equipamentos com saldo físico montável hoje"
          tone="emerald"
          icon={<PackageCheck className="size-4" />}
        />
        <StudioKpiCard
          label="Componentes Mapeados"
          value={kpiStats.totalComponents}
          caption="Linhas de cases e equipamentos"
          tone="blue"
          icon={<Boxes className="size-4" />}
        />
      </div>

      <section className="sv-warm-amber-glow flex items-start gap-3 rounded-3xl border p-4">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-2xl border border-amber-300/80 bg-amber-100/80 text-amber-800">
          <Sparkles className="size-4" />
        </span>
        <div className="min-w-0 text-xs leading-5 text-zinc-700">
          <p className="font-semibold text-zinc-900">
            Explosão Inteligente de Kits de equipamentos na Lista de equipamentos
          </p>
          <p className="mt-0.5">
            Ao aplicar um Kit de equipamentos em um evento, seus Cases e
            Equipamentos são explodidos em demandas independentes. Você pode
            ajustar quantidades ou remover linhas específicas do evento sem
            alterar o Kit de equipamentos base.
          </p>
        </div>
      </section>

      <section className="sv-glass-bar min-w-0 space-y-3 rounded-3xl p-4">
        <div className="grid min-w-0 gap-2.5 xl:grid-cols-[minmax(0,1fr)_220px_240px_auto]">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar kit de equipamentos por código (ex.: 1 ou 00004), nome ou descrição..."
              className="rounded-xl bg-white pl-10"
              aria-label="Buscar kits de equipamentos"
            />
          </div>

          <Select
            id="logistics-kits-unit-filter"
            value={unitFilter}
            onChange={(event) => changeUnitFilter(event.target.value)}
            aria-label="Filtrar kits de equipamentos por unidade"
            className="rounded-xl bg-white"
          >
            <option value="">Todas as unidades</option>
            {units.map((unit) => (
              <option key={unit.id} value={unit.id}>
                {unit.name} · {COMPANY_UNIT_TYPE_LABELS[unit.unitType]}
              </option>
            ))}
          </Select>

          <SearchableSelect
            value={categoryId}
            selectedOption={selectedCategory}
            onChange={(value, option) => {
              setCategoryId(value);
              setSelectedCategory(option ?? null);
            }}
            placeholder="Todas as categorias"
            searchPlaceholder="Filtrar categoria..."
            allowClear
            loadOptions={async (query) => {
              const categories = await listLogisticsCatalogCategories();
              const normalized = query.trim().toLowerCase();
              const filtered = categories.filter(
                (item) =>
                  !normalized ||
                  `${item.name} ${item.prefix}`
                    .toLowerCase()
                    .includes(normalized),
              );
              return {
                options: filtered.map(categoryOption),
                hasMore: false,
              };
            }}
            renderOption={renderCategoryOption}
            aria-label="Filtrar kits de equipamentos por categoria"
          />

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-xl bg-white"
              onClick={() => void load()}
              disabled={loading}
            >
              <RefreshCw
                className={loading ? 'size-4 animate-spin' : 'size-4'}
              />
              Atualizar
            </Button>
            {canManage ? (
              <Button
                type="button"
                size="sm"
                className="rounded-xl"
                onClick={() => openKitForm()}
                data-kit-new-button="true"
              >
                <Plus className="size-4" />
                Novo Kit de equipamentos
              </Button>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <FilterPill
            active={isActive === 'true'}
            label="Somente Ativos"
            onClick={() => setIsActive('true')}
          />
          <FilterPill
            active={isActive === 'all'}
            label="Todos os Kits de equipamentos"
            onClick={() => setIsActive('all')}
          />
          <FilterPill
            active={isActive === 'false'}
            label="Arquivados"
            onClick={() => setIsActive('false')}
          />
        </div>
      </section>

      {error ? (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <AlertTriangle className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading && kits.length === 0 ? (
        <div className="sv-surface flex flex-col items-center justify-center rounded-3xl py-14 text-center">
          <Layers className="size-8 animate-pulse text-amber-600" />
          <p className="mt-2 text-sm text-zinc-600">
            Carregando kits de equipamentos...
          </p>
        </div>
      ) : kits.length === 0 ? (
        <StudioEmptyState
          icon={<Layers className="size-5" />}
          title="Nenhum Kit de equipamentos encontrado"
          description="Monte Kits de equipamentos reutilizáveis combinando Cases e Equipamentos para agilizar a montagem das listas de equipamentos."
          action={
            canManage ? (
              <Button
                type="button"
                size="sm"
                onClick={() => openKitForm()}
                data-kit-create-first-button="true"
              >
                <Plus className="size-4" />
                Criar Primeiro Kit de equipamentos
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          {kits.map((kit) => {
            const totalUnits = kit.items.reduce(
              (sum, item) => sum + item.quantity,
              0,
            );
            return (
              <article
                key={kit.id}
                data-kit-card-unit={kit.unitId ?? ''}
                className="sv-surface sv-surface-interactive flex min-w-0 flex-col justify-between rounded-3xl p-4 sm:p-5"
              >
                <div className="space-y-3.5">
                  <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          data-kit-code={kit.code}
                          className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900"
                        >
                          {kit.code}
                        </span>
                        {kit.categoryName ? (
                          <CategoryPill
                            name={kit.categoryName}
                            color={kit.categoryColor}
                          />
                        ) : null}
                        <Badge variant={kit.isActive ? 'success' : 'muted'}>
                          {kit.isActive ? 'Ativo' : 'Arquivado'}
                        </Badge>
                        <LogisticsUnitBadge
                          unitName={kit.unitName}
                          unitType={kit.unitType}
                        />
                      </div>
                      <h3
                        title={kit.name}
                        className="truncate text-base font-bold text-zinc-900 sm:text-lg"
                      >
                        {kit.name}
                      </h3>
                      <p className="text-xs text-zinc-500">
                        {kit.items.length} componente(s) ·{' '}
                        <span className="sv-stencil font-semibold text-zinc-700">
                          {totalUnits}
                        </span>{' '}
                        unidade(s) por Kit de equipamentos
                      </p>
                    </div>
                    <AvailabilityBadge
                      available={kit.maxPhysicalKits}
                      label="kits de equipamentos montáveis"
                    />
                  </div>

                  {kit.description ? (
                    <p className="line-clamp-2 text-xs leading-5 text-zinc-600">
                      {kit.description}
                    </p>
                  ) : null}

                  <div className="space-y-2 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                      Composição do Kit de equipamentos
                    </p>
                    {kit.items.length === 0 ? (
                      <p className="text-xs text-zinc-400">
                        Sem componentes vinculados.
                      </p>
                    ) : (
                      <ul className="divide-y divide-zinc-200/70">
                        {kit.items.map((item) => {
                          const isCase = Boolean(item.caseModelId);
                          const label =
                            item.itemModelName ??
                            item.caseModelName ??
                            'Modelo';
                          const hasStock =
                            item.operationalStock >= item.quantity;
                          return (
                            <li
                              key={item.id}
                              className="flex min-w-0 items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <WarehouseModelImage
                                  path={item.thumbPath}
                                  alt={label}
                                  className="size-8 rounded-lg"
                                  icon={isCase ? 'case' : 'item'}
                                />
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-zinc-900">
                                    <span className="sv-stencil text-amber-800">
                                      {item.quantity}x
                                    </span>{' '}
                                    {label}
                                  </p>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                    <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-zinc-600">
                                      {isCase
                                        ? 'Case'
                                        : item.trackByAsset
                                          ? 'Equipamento'
                                          : 'Por quantidade'}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <span
                                className={cn(
                                  'sv-stencil shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold',
                                  hasStock
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-rose-50 text-rose-700',
                                )}
                              >
                                {item.operationalStock} est.
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>

                {canManage || canDeleteRecords ? (
                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-zinc-200/80 pt-3">
                    {canManage ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="rounded-xl"
                          onClick={() => openKitForm(kit.id)}
                        >
                          <Edit3 className="size-3.5" />
                          Editar Kit de equipamentos
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className={cn(
                            'rounded-xl',
                            kit.isActive ? 'text-zinc-600' : 'text-emerald-700',
                          )}
                          onClick={() => void toggleKit(kit)}
                        >
                          <Archive className="size-3.5" />
                          {kit.isActive ? 'Arquivar' : 'Reativar'}
                        </Button>
                      </>
                    ) : null}
                    {canDeleteRecords ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="rounded-xl text-red-600 hover:bg-red-50 hover:text-red-700"
                        data-delete-record-button="true"
                        onClick={() => setDeleteKitTarget(kit)}
                      >
                        <Trash2 className="size-3.5" />
                        Excluir
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDeleteDialog
        open={Boolean(deleteKitTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteKitTarget(null);
        }}
        entityLabel="kit de equipamentos"
        itemName={deleteKitTarget?.name ?? ''}
        itemCode={deleteKitTarget?.code ?? null}
        itemDetails={
          deleteKitTarget
            ? `${deleteKitTarget.items.length} componente(s)`
            : undefined
        }
        onConfirm={async () => {
          if (!deleteKitTarget) return;
          const name = deleteKitTarget.name;
          await deleteLogisticsKit(deleteKitTarget.id);
          onNotice(`Kit de equipamentos "${name}" excluído permanentemente.`);
          await load();
        }}
      />
    </div>
  );
}

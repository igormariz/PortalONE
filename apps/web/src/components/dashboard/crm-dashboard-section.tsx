import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  CrmDashboardQuery,
  CrmDashboardResponse,
  DashboardPeriod,
  DashboardScope,
} from '@portalone/shared';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  CircleDollarSign,
  Filter,
  Loader2,
  Percent,
  RefreshCw,
  Target,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Select } from '@/components/ui/select';
import {
  ChannelAnalysisCard,
  FunnelCard,
  TimelineCard,
} from '@/components/dashboard/crm-dashboard-charts';
import {
  LeadsPivotTable,
  PriorityQueueTable,
} from '@/components/dashboard/crm-dashboard-tables';
import { formatCurrencyCents, getErrorMessage } from '@/lib/format';
import {
  CRM_ACCESS_PERMISSIONS,
  hasAnyModulePermission,
} from '@/lib/module-permissions';
import { useRealtimeSubscription } from '@/lib/realtime';
import { getCrmDashboard } from '@/lib/resources';
import { cn } from '@/lib/utils';

const PERIOD_OPTIONS: Array<{ value: DashboardPeriod; label: string }> = [
  { value: '7D', label: '7 dias' },
  { value: '30D', label: '30 dias' },
  { value: '90D', label: '90 dias' },
  { value: 'THIS_MONTH', label: 'Este mês' },
  { value: 'THIS_YEAR', label: 'Este ano' },
  { value: 'ALL', label: 'Tudo' },
  { value: 'CUSTOM', label: 'Personalizado' },
];

const SCOPE_OPTIONS: Array<{ value: DashboardScope; label: string }> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'MINE', label: 'Meus leads' },
  { value: 'COLLAB', label: 'Em colab' },
];

function formatPercent(value: number | null): string {
  if (value === null) return '—';
  return `${value.toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  })}%`;
}

function toDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function defaultCustomRange(): { from: string; to: string } {
  const today = new Date();
  const from = new Date(today);
  from.setDate(from.getDate() - 29);
  return { from: toDateInput(from), to: toDateInput(today) };
}

function KpiCard({
  label,
  value,
  detail,
  icon,
  tone,
}: {
  label: string;
  value: string;
  detail: ReactNode;
  icon: React.ReactNode;
  tone?: 'default' | 'success' | 'warning' | 'danger';
}) {
  const surfaceClass =
    tone === 'warning'
      ? 'sv-warm-amber-glow sv-spotlight-cone'
      : tone === 'success'
        ? 'border-emerald-200/85 bg-gradient-to-br from-emerald-50/70 via-white to-white'
        : tone === 'danger'
          ? 'border-rose-200/85 bg-gradient-to-br from-rose-50/70 via-white to-white'
          : 'sv-surface sv-spotlight-cone';

  const iconClass =
    tone === 'warning'
      ? 'border-amber-200 bg-amber-100/80 text-amber-700'
      : tone === 'success'
        ? 'border-emerald-200 bg-emerald-100/80 text-emerald-700'
        : tone === 'danger'
          ? 'border-rose-200 bg-rose-100/80 text-rose-700'
          : 'border-zinc-200 bg-zinc-100 text-zinc-700';

  const valueClass =
    tone === 'warning'
      ? 'text-amber-900'
      : tone === 'success'
        ? 'text-emerald-800'
        : tone === 'danger'
          ? 'text-rose-700'
          : 'text-zinc-900';

  return (
    <div
      className={cn(
        'min-w-0 space-y-2 rounded-2xl border p-4 shadow-xs',
        surfaceClass,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="font-mono text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
          {label}
        </p>
        <span
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-xl border',
            iconClass,
          )}
        >
          {icon}
        </span>
      </div>
      <p
        className={cn(
          'sv-stencil min-w-0 text-xl font-bold tracking-tight break-words sm:text-2xl',
          valueClass,
        )}
      >
        {value}
      </p>
      <div className="min-w-0 text-xs leading-5 text-zinc-500">{detail}</div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <Card key={index} className="h-32 animate-pulse bg-muted/30" />
      ))}
    </div>
  );
}

export function CrmDashboardSection() {
  const { hasPermission } = useAuth();
  const canReadCrm = hasAnyModulePermission(
    CRM_ACCESS_PERMISSIONS,
    hasPermission,
  );
  const [period, setPeriod] = useState<DashboardPeriod>('30D');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [scope, setScope] = useState<DashboardScope>('ALL');
  const [ownerUserId, setOwnerUserId] = useState('');
  const [sourceId, setSourceId] = useState('');
  const [eventTypeId, setEventTypeId] = useState('');
  const [eventLineId, setEventLineId] = useState('');
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [stageFilter, setStageFilter] = useState<string | null>(null);
  const [data, setData] = useState<CrmDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const canViewAll = data?.meta.canViewAll ?? hasPermission('crm:view_all');
  const hasActiveFilters =
    period !== '30D' ||
    scope !== 'ALL' ||
    Boolean(stageFilter) ||
    Boolean(ownerUserId || sourceId || eventTypeId || eventLineId);

  const requestIdRef = useRef(0);
  const loadDashboard = useCallback(
    async (silent = false) => {
      if (!canReadCrm) {
        setLoading(false);
        setData(null);
        setError(null);
        return;
      }
      if (period === 'CUSTOM' && (!dateFrom || !dateTo)) return;

      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;
      if (!silent) {
        setLoading(true);
        setError(null);
      }

      const query: CrmDashboardQuery = {
        period,
        scope,
        dateFrom: period === 'CUSTOM' ? dateFrom : undefined,
        dateTo: period === 'CUSTOM' ? dateTo : undefined,
        ownerUserId: ownerUserId || undefined,
        sourceId: sourceId || undefined,
        eventTypeId: eventTypeId || undefined,
        eventLineId: eventLineId || undefined,
      };

      try {
        const result = await getCrmDashboard(query);
        if (requestId !== requestIdRef.current) return;
        setData(result);
      } catch (caughtError) {
        if (requestId !== requestIdRef.current) return;
        if (!silent) setError(getErrorMessage(caughtError));
      } finally {
        if (requestId === requestIdRef.current && !silent) {
          setLoading(false);
        }
      }
    },
    [
      canReadCrm,
      period,
      dateFrom,
      dateTo,
      scope,
      ownerUserId,
      sourceId,
      eventTypeId,
      eventLineId,
    ],
  );

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard, reloadKey]);

  useRealtimeSubscription({
    domains: ['crm', 'events', 'contracts'],
    onEvent: () => {
      void loadDashboard(true);
    },
  });

  useEffect(() => {
    if (
      stageFilter &&
      data &&
      !data.funnelByStage.some((stage) => stage.stageId === stageFilter)
    ) {
      setStageFilter(null);
    }
  }, [data, stageFilter]);

  function handlePeriodChange(nextPeriod: DashboardPeriod) {
    setPeriod(nextPeriod);
    if (nextPeriod === 'CUSTOM' && (!dateFrom || !dateTo)) {
      const range = defaultCustomRange();
      setDateFrom(range.from);
      setDateTo(range.to);
    }
  }

  function handleScopeChange(nextScope: DashboardScope) {
    setScope(nextScope);
    if (canViewAll && nextScope !== 'ALL') {
      setOwnerUserId('');
    }
  }

  function handleOwnerChange(nextOwnerUserId: string) {
    setOwnerUserId(nextOwnerUserId);
    if (nextOwnerUserId) {
      setScope('ALL');
    }
  }

  function handleProducerSelect(userId: string) {
    setOwnerUserId(userId);
    setScope('ALL');
    document
      .getElementById('crm-dashboard-filters')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleStageSelect(stageId: string) {
    setStageFilter(stageId);
    document
      .getElementById('leads-pivot')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function clearFilters() {
    setPeriod('30D');
    setDateFrom('');
    setDateTo('');
    setScope('ALL');
    setOwnerUserId('');
    setSourceId('');
    setEventTypeId('');
    setEventLineId('');
    setStageFilter(null);
  }

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (period !== '30D') count += 1;
    if (scope !== 'ALL') count += 1;
    if (stageFilter) count += 1;
    if (ownerUserId) count += 1;
    if (sourceId) count += 1;
    if (eventTypeId) count += 1;
    if (eventLineId) count += 1;
    return count;
  }, [
    period,
    scope,
    stageFilter,
    ownerUserId,
    sourceId,
    eventTypeId,
    eventLineId,
  ]);

  if (!canReadCrm) {
    return null;
  }

  return (
    <section
      id="comercial-crm"
      data-dashboard-section="crm"
      className="scroll-mt-24 space-y-5"
    >
      <div className="sv-surface sv-spotlight-cone flex flex-col gap-4 rounded-3xl p-5 sm:p-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-full bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.75)]" />
            <p className="sv-eyebrow">Seção comercial</p>
          </div>
          <h2 className="mt-1.5 text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
            Comercial & CRM
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-zinc-600">
            Acompanhe leads, tarefas, conversão e receita fechada do seu recorte
            comercial. Os gráficos e a tabela reagem aos mesmos filtros.
          </p>
        </div>
        <Button
          asChild
          variant="outline"
          className="min-h-11 w-full shrink-0 rounded-xl sm:w-auto"
        >
          <Link to="/crm?tab=pipeline">
            Ir para o Pipeline
            <ArrowRight className="size-4 text-amber-600" />
          </Link>
        </Button>
      </div>

      <section
        id="crm-dashboard-filters"
        className="sv-glass-bar scroll-mt-24 rounded-3xl p-4"
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="min-w-0 space-y-1.5">
            <label
              htmlFor="dashboard-period"
              className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase"
            >
              Período
            </label>
            <Select
              id="dashboard-period"
              value={period}
              onChange={(event) =>
                handlePeriodChange(event.target.value as DashboardPeriod)
              }
            >
              {PERIOD_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="min-w-0 space-y-1.5 md:col-span-2">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Escopo
            </p>
            <div
              role="group"
              aria-label="Escopo do dashboard"
              className="grid w-full grid-cols-3 gap-1 rounded-2xl border border-zinc-200/80 bg-[#efede7]/85 p-1"
            >
              {SCOPE_OPTIONS.map((option) => {
                const selected = scope === option.value;

                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleScopeChange(option.value)}
                    className={cn(
                      'min-h-10 rounded-xl px-2 text-xs font-semibold transition-all sm:text-sm',
                      selected
                        ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-900/10'
                        : 'text-zinc-600 hover:bg-white/60 hover:text-zinc-900',
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {canViewAll ? (
            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor="dashboard-owner"
                className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase"
              >
                Produtor
              </label>
              <SearchableSelect
                id="dashboard-owner"
                value={ownerUserId || null}
                onChange={(value) => handleOwnerChange(value ?? '')}
                placeholder="Todos os produtores"
                searchPlaceholder="Buscar produtor..."
                allowClear
                options={(data?.meta.producers ?? []).map((producer) => ({
                  value: producer.id,
                  label: producer.name,
                }))}
              />
            </div>
          ) : null}
        </div>

        {period === 'CUSTOM' ? (
          <div className="mt-3 grid gap-3 border-t border-border/60 pt-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="dashboard-date-from"
                className="text-xs font-medium text-muted-foreground"
              >
                Data inicial
              </label>
              <DatePicker
                id="dashboard-date-from"
                value={dateFrom}
                onChange={setDateFrom}
                placeholder="Data inicial"
                aria-label="Data inicial"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="dashboard-date-to"
                className="text-xs font-medium text-muted-foreground"
              >
                Data final
              </label>
              <DatePicker
                id="dashboard-date-to"
                value={dateTo}
                onChange={setDateTo}
                placeholder="Data final"
                aria-label="Data final"
              />
            </div>
          </div>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowMoreFilters((current) => !current)}
            aria-expanded={showMoreFilters}
          >
            <Filter className="size-4" />
            Mais filtros
            {showMoreFilters ? (
              <ChevronUp className="size-4" />
            ) : (
              <ChevronDown className="size-4" />
            )}
            {activeFilterCount > 0 ? (
              <Badge variant="secondary">{activeFilterCount}</Badge>
            ) : null}
          </Button>

          <div className="flex items-center gap-2">
            {loading ? (
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" />
                Atualizando
              </span>
            ) : null}
            {hasActiveFilters ? (
              <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
                Limpar filtros
              </Button>
            ) : null}
          </div>
        </div>

        {showMoreFilters ? (
          <div className="mt-3 grid gap-3 border-t border-border/60 pt-3 md:grid-cols-3">
            <div className="space-y-1.5">
              <label
                htmlFor="dashboard-source"
                className="text-xs font-medium text-muted-foreground"
              >
                Origem
              </label>
              <Select
                id="dashboard-source"
                value={sourceId}
                onChange={(event) => setSourceId(event.target.value)}
              >
                <option value="">Todas as origens</option>
                {(data?.meta.sources ?? []).map((source) => (
                  <option key={source.id} value={source.id}>
                    {source.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="dashboard-event-type"
                className="text-xs font-medium text-muted-foreground"
              >
                Tipo de evento
              </label>
              <Select
                id="dashboard-event-type"
                value={eventTypeId}
                onChange={(event) => setEventTypeId(event.target.value)}
              >
                <option value="">Todos os tipos</option>
                {(data?.meta.eventTypes ?? []).map((eventType) => (
                  <option key={eventType.id} value={eventType.id}>
                    {eventType.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="dashboard-event-line"
                className="text-xs font-medium text-muted-foreground"
              >
                Linha do evento
              </label>
              <Select
                id="dashboard-event-line"
                value={eventLineId}
                onChange={(event) => setEventLineId(event.target.value)}
              >
                <option value="">Todas as linhas</option>
                {(data?.meta.eventLines ?? []).map((line) => (
                  <option key={line.id} value={line.id}>
                    {line.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        ) : null}
      </section>

      {error ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {error}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-red-200 bg-white/70"
            onClick={() => setReloadKey((current) => current + 1)}
          >
            <RefreshCw className="size-4" />
            Tentar novamente
          </Button>
        </div>
      ) : null}

      {!data ? (
        loading ? (
          <DashboardSkeleton />
        ) : null
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <KpiCard
              label="Pipeline Ativo"
              value={formatCurrencyCents(data.kpis.activePipelineCents)}
              icon={<Target className="size-4" />}
              detail={
                <span>
                  <strong className="font-semibold text-foreground">
                    {data.kpis.activeLeadsCount}
                  </strong>{' '}
                  lead{data.kpis.activeLeadsCount === 1 ? '' : 's'} em etapas abertas
                </span>
              }
            />
            <KpiCard
              label="Ganhos / Receita Fechada"
              value={formatCurrencyCents(data.kpis.wonRevenueCents)}
              icon={<CircleDollarSign className="size-4" />}
              tone="success"
              detail={
                <span>
                  <strong className="font-semibold text-foreground">
                    {data.kpis.wonInPeriodCount}
                  </strong>{' '}
                  ganho{data.kpis.wonInPeriodCount === 1 ? '' : 's'} · ticket médio{' '}
                  {formatCurrencyCents(data.kpis.averageTicketCents)}
                </span>
              }
            />
            <KpiCard
              label="Taxa de Conversão"
              value={formatPercent(data.kpis.conversionRatePct)}
              icon={<Percent className="size-4" />}
              tone="warning"
              detail={
                <span>
                  {data.kpis.wonInPeriodCount} ganho
                  {data.kpis.wonInPeriodCount === 1 ? '' : 's'} ×{' '}
                  {data.kpis.lostInPeriodCount} perdido
                  {data.kpis.lostInPeriodCount === 1 ? '' : 's'}
                  {data.kpis.averageClosingDays !== null
                    ? ` · ciclo médio ${data.kpis.averageClosingDays.toLocaleString(
                        'pt-BR',
                        { maximumFractionDigits: 1 },
                      )} dia${data.kpis.averageClosingDays === 1 ? '' : 's'}`
                    : ''}
                </span>
              }
            />
            <KpiCard
              label="Agenda & Follow-ups"
              value={`${data.kpis.overdueTasksCount + data.kpis.dueSoonTasksCount}`}
              icon={<CalendarClock className="size-4" />}
              tone={data.kpis.overdueTasksCount > 0 ? 'danger' : 'default'}
              detail={
                <span className="flex flex-wrap gap-1">
                  <Badge
                    variant={
                      data.kpis.overdueTasksCount > 0 ? 'destructive' : 'muted'
                    }
                  >
                    {data.kpis.overdueTasksCount} atrasada
                    {data.kpis.overdueTasksCount === 1 ? '' : 's'}
                  </Badge>
                  <Badge variant="warning">
                    {data.kpis.dueSoonTasksCount} em breve
                  </Badge>
                </span>
              }
            />
          </div>

          {data.meta.canViewAll && data.kpis.triageUnassignedCount > 0 ? (
            <Link
              to="/crm?tab=pipeline"
              className="sv-warm-amber-glow flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-sm text-amber-950 transition-all hover:shadow-md"
            >
              <span className="flex items-center gap-2 font-medium">
                <AlertTriangle className="size-4 shrink-0" />
                {data.kpis.triageUnassignedCount} lead
                {data.kpis.triageUnassignedCount === 1 ? '' : 's'} em Triagem
                aguardando produtor
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium">
                Ver no pipeline
                <ArrowRight className="size-3.5" />
              </span>
            </Link>
          ) : null}

          <div className="grid min-w-0 gap-4 xl:grid-cols-2">
            <FunnelCard
              items={data.funnelByStage}
              activeStageId={stageFilter}
              onSelectStage={handleStageSelect}
              onClearStage={() => setStageFilter(null)}
            />
            <TimelineCard items={data.timelineSeries} />
          </div>

          <ChannelAnalysisCard
            bySource={data.bySource}
            byEventType={data.byEventType}
            byEventLine={data.byEventLine}
            byLossReason={data.byLossReason}
          />

          <PriorityQueueTable items={data.priorityQueue} />

          <LeadsPivotTable
            data={data}
            stageFilter={stageFilter}
            onStageFilterChange={setStageFilter}
            onSelectProducer={handleProducerSelect}
          />
        </>
      )}

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <BarChart3 className="size-3.5" />
        Dados do CRM calculados no servidor com a mesma visibilidade do Pipeline.
      </p>
    </section>
  );
}

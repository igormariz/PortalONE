import { useState } from 'react';
import type {
  CrmDashboardEventLineItem,
  CrmDashboardEventTypeItem,
  CrmDashboardFunnelItem,
  CrmDashboardLossReasonItem,
  CrmDashboardSourceItem,
  CrmDashboardTimelineItem,
} from '@portalone/shared';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentType,
} from 'recharts';
import { BarChart3, CircleSlash2, X } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { formatCurrencyCents } from '@/lib/format';
import { cn } from '@/lib/utils';

const compactCurrency = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
});

function compactCents(value: number): string {
  return compactCurrency.format(value / 100);
}

function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `${value.toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  })}%`;
}

function numberLabel(value: number): string {
  return value.toLocaleString('pt-BR');
}

function ChartEmptyState({ message }: { message?: string }) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-300 bg-[#faf9f6] p-6 text-center">
      <CircleSlash2 className="size-7 text-amber-600/80" />
      <p className="text-sm font-semibold text-zinc-900">
        {message ?? 'Sem dados no período selecionado'}
      </p>
      <p className="text-xs text-zinc-500">
        Ajuste os filtros ou registre novas movimentações no CRM.
      </p>
    </div>
  );
}

function ToggleGroup({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <div className="flex w-full flex-wrap gap-1 rounded-xl border border-zinc-200/80 bg-[#efede7]/85 p-1 sm:w-auto">
      {options.map((option) => {
        const selected = value === option.value;

        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'min-h-9 flex-1 rounded-lg px-2.5 text-xs font-semibold transition-all sm:flex-none sm:px-3',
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
  );
}

type FunnelChartRow = CrmDashboardFunnelItem & { chartValue: number };

export function FunnelCard({
  items,
  activeStageId,
  onSelectStage,
  onClearStage,
}: {
  items: CrmDashboardFunnelItem[];
  activeStageId: string | null;
  onSelectStage: (stageId: string) => void;
  onClearStage: () => void;
}) {
  const [mode, setMode] = useState<'count' | 'value'>('count');
  const chartData: FunnelChartRow[] = items.map((item) => ({
    ...item,
    chartValue: mode === 'count' ? item.count : item.totalValueCents,
  }));
  const hasData = items.some((item) => item.count > 0);
  const activeStage = items.find((item) => item.stageId === activeStageId);

  const renderTooltip: TooltipContentType = ({ active, payload }) => {
    if (!active || !payload?.length) return null;
    const row = payload[0]?.payload as FunnelChartRow | undefined;
    if (!row) return null;

    return (
      <div className="min-w-44 rounded-2xl border border-zinc-200/90 bg-white p-3 text-xs shadow-xl">
        <p className="font-bold text-zinc-900">{row.name}</p>
        <dl className="mt-2 space-y-1 text-zinc-500">
          <div className="flex items-center justify-between gap-4">
            <dt>Leads</dt>
            <dd className="sv-stencil font-bold text-zinc-900">{numberLabel(row.count)}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt>Valor</dt>
            <dd className="sv-stencil font-bold text-zinc-900">
              {formatCurrencyCents(row.totalValueCents)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt>% do funil</dt>
            <dd className="sv-stencil font-bold text-zinc-900">{formatPercent(row.sharePct)}</dd>
          </div>
        </dl>
      </div>
    );
  };

  return (
    <Card className="min-w-0 gap-4">
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="size-4 text-amber-600" />
            Funil de Vendas por Etapa
          </CardTitle>
          <CardDescription>
            Clique em uma barra para filtrar a tabela dinâmica abaixo.
          </CardDescription>
        </div>
        <ToggleGroup
          value={mode}
          onChange={(value) => setMode(value as 'count' | 'value')}
          options={[
            { value: 'count', label: 'Quantidade' },
            { value: 'value', label: 'Valor (R$)' },
          ]}
        />
      </CardHeader>
      <CardContent className="min-w-0">
        {activeStage ? (
          <button
            type="button"
            onClick={onClearStage}
            className="mb-3 inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 text-xs font-medium text-primary"
          >
            <span className="truncate">Filtrado por etapa: {activeStage.name}</span>
            <X className="size-3.5 shrink-0" />
          </button>
        ) : null}

        {!hasData ? (
          <ChartEmptyState />
        ) : (
          <div className="h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 16, bottom: 4, left: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11 }}
                  tickFormatter={(value: number) =>
                    mode === 'count' ? numberLabel(value) : compactCents(value)
                  }
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={104}
                  tick={{ fontSize: 11 }}
                  interval={0}
                />
                <Tooltip content={renderTooltip} cursor={{ fill: 'rgba(15,23,42,0.04)' }} />
                <Bar
                  dataKey="chartValue"
                  name={mode === 'count' ? 'Leads' : 'Valor'}
                  radius={[0, 6, 6, 0]}
                  maxBarSize={28}
                  onClick={(_data, index) => {
                    const item = chartData[index];
                    if (item) onSelectStage(item.stageId);
                  }}
                >
                  {chartData.map((item) => (
                    <Cell key={item.stageId} fill={item.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function TimelineCard({ items }: { items: CrmDashboardTimelineItem[] }) {
  const [mode, setMode] = useState<'volume' | 'revenue'>('volume');
  const hasData = items.some(
    (item) =>
      item.createdCount > 0 ||
      item.wonCount > 0 ||
      item.lostCount > 0 ||
      item.wonRevenueCents > 0,
  );

  const renderTooltip: TooltipContentType = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    const row = payload[0]?.payload as CrmDashboardTimelineItem | undefined;
    if (!row) return null;

    return (
      <div className="min-w-44 rounded-lg border border-border/70 bg-background p-3 text-xs shadow-lg">
        <p className="font-semibold text-foreground">{label ?? row.label}</p>
        <dl className="mt-2 space-y-1 text-muted-foreground">
          <div className="flex items-center justify-between gap-4">
            <dt>Novos</dt>
            <dd className="font-medium text-foreground">{numberLabel(row.createdCount)}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt>Ganhos</dt>
            <dd className="font-medium text-emerald-700">{numberLabel(row.wonCount)}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt>Perdidos</dt>
            <dd className="font-medium text-red-600">{numberLabel(row.lostCount)}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-1">
            <dt>Receita</dt>
            <dd className="font-medium text-foreground">
              {formatCurrencyCents(row.wonRevenueCents)}
            </dd>
          </div>
        </dl>
      </div>
    );
  };

  return (
    <Card className="min-w-0 gap-4">
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <CardTitle>Evolução no Período</CardTitle>
          <CardDescription>Novos leads, ganhos, perdas e receita fechada.</CardDescription>
        </div>
        <ToggleGroup
          value={mode}
          onChange={(value) => setMode(value as 'volume' | 'revenue')}
          options={[
            { value: 'volume', label: 'Volume' },
            { value: 'revenue', label: 'Receita (R$)' },
          ]}
        />
      </CardHeader>
      <CardContent className="min-w-0">
        {!hasData ? (
          <ChartEmptyState />
        ) : (
          <div className="h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              {mode === 'volume' ? (
                <ComposedChart data={items} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip content={renderTooltip} />
                  <Bar dataKey="createdCount" name="Novos" fill="#0f766e" radius={[4, 4, 0, 0]} maxBarSize={22} />
                  <Line
                    type="monotone"
                    dataKey="wonCount"
                    name="Ganhos"
                    stroke="#16a34a"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="lostCount"
                    name="Perdidos"
                    stroke="#dc2626"
                    strokeWidth={2}
                    dot={false}
                  />
                </ComposedChart>
              ) : (
                <ComposedChart data={items} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(value: number) => compactCents(value)} />
                  <Tooltip content={renderTooltip} />
                  <Bar
                    dataKey="wonRevenueCents"
                    name="Receita"
                    fill="#16a34a"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={26}
                  />
                </ComposedChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

type ChannelTab = 'sources' | 'eventTypes' | 'eventLines' | 'lossReasons';

type ChannelRow = Record<string, string | number | null> & {
  name: string;
};

export function ChannelAnalysisCard({
  bySource,
  byEventType,
  byEventLine,
  byLossReason,
}: {
  bySource: CrmDashboardSourceItem[];
  byEventType: CrmDashboardEventTypeItem[];
  byEventLine: CrmDashboardEventLineItem[];
  byLossReason: CrmDashboardLossReasonItem[];
}) {
  const [tab, setTab] = useState<ChannelTab>('sources');

  const tabs: Array<{ id: ChannelTab; label: string }> = [
    { id: 'sources', label: 'Origens' },
    { id: 'eventTypes', label: 'Tipos de Evento' },
    { id: 'eventLines', label: 'Linhas do Evento' },
    { id: 'lossReasons', label: 'Motivos de Perda' },
  ];

  const rows: ChannelRow[] =
    tab === 'sources'
      ? bySource
      : tab === 'eventTypes'
        ? byEventType
        : tab === 'eventLines'
          ? byEventLine
          : byLossReason;
  const hasData = rows.length > 0;

  const renderTooltip: TooltipContentType = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    const row = payload[0]?.payload as ChannelRow | undefined;
    if (!row) return null;

    return (
      <div className="min-w-48 rounded-lg border border-border/70 bg-background p-3 text-xs shadow-lg">
        <p className="font-semibold text-foreground">{label ?? row.name}</p>
        <dl className="mt-2 space-y-1 text-muted-foreground">
          {tab === 'sources' || tab === 'eventTypes' ? (
            <>
              <TooltipRow label="Leads" value={numberLabel(Number(row.totalLeads ?? 0))} />
              <TooltipRow label="Ativos" value={numberLabel(Number(row.activeLeads ?? 0))} />
              <TooltipRow label="Ganhos" value={numberLabel(Number(row.wonLeads ?? 0))} />
              <TooltipRow label="Perdidos" value={numberLabel(Number(row.lostLeads ?? 0))} />
              <TooltipRow
                label="Conversão"
                value={formatPercent(Number(row.conversionRatePct ?? 0))}
              />
              <TooltipRow
                label="Pipeline"
                value={formatCurrencyCents(Number(row.pipelineCents ?? 0))}
              />
              <TooltipRow
                label="Receita"
                value={formatCurrencyCents(Number(row.wonRevenueCents ?? 0))}
              />
            </>
          ) : tab === 'eventLines' ? (
            <>
              <TooltipRow label="Leads" value={numberLabel(Number(row.totalLeads ?? 0))} />
              <TooltipRow label="Ativos" value={numberLabel(Number(row.activeLeads ?? 0))} />
              <TooltipRow label="Ganhos" value={numberLabel(Number(row.wonLeads ?? 0))} />
              <TooltipRow
                label="Receita"
                value={formatCurrencyCents(Number(row.wonRevenueCents ?? 0))}
              />
            </>
          ) : (
            <>
              <TooltipRow label="Perdidos" value={numberLabel(Number(row.count ?? 0))} />
              <TooltipRow
                label="% das perdas"
                value={formatPercent(Number(row.sharePct ?? 0))}
              />
              <TooltipRow
                label="Valor perdido"
                value={formatCurrencyCents(Number(row.lostValueCents ?? 0))}
              />
            </>
          )}
        </dl>
      </div>
    );
  };

  return (
    <Card className="min-w-0 gap-4">
      <CardHeader className="gap-3">
        <div className="min-w-0">
          <CardTitle>Análise de Canais e Eventos</CardTitle>
          <CardDescription>
            Compare origens, tipos, linhas e motivos de perda no recorte selecionado.
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-1 rounded-lg border border-border/70 bg-muted/30 p-1">
          {tabs.map((item) => {
            const selected = tab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setTab(item.id)}
                className={cn(
                  'min-h-9 rounded-md px-2 text-xs font-medium transition-colors sm:px-3',
                  selected
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </CardHeader>
      <CardContent className="min-w-0">
        {!hasData ? (
          <ChartEmptyState />
        ) : (
          <div className="h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              {tab === 'sources' || tab === 'eventTypes' ? (
                <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} height={54} />
                  <YAxis yAxisId="left" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={{ fontSize: 11 }}
                    tickFormatter={(value: number) => `${value}%`}
                  />
                  <Tooltip content={renderTooltip} />
                  <Bar
                    yAxisId="left"
                    dataKey="totalLeads"
                    name="Leads"
                    fill={tab === 'sources' ? '#0f766e' : '#7c3aed'}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={34}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="conversionRatePct"
                    name="Conversão %"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    dot={false}
                  />
                </ComposedChart>
              ) : (
                <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} height={54} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip content={renderTooltip} />
                  <Bar
                    dataKey={tab === 'eventLines' ? 'totalLeads' : 'count'}
                    name={tab === 'eventLines' ? 'Leads' : 'Perdidos'}
                    fill={tab === 'eventLines' ? '#f59e0b' : '#dc2626'}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={34}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TooltipRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt>{label}</dt>
      <dd className="font-medium text-foreground">{value}</dd>
    </div>
  );
}


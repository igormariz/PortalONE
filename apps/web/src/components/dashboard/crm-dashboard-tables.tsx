import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  codeSearchMatches,
  type CrmDashboardLeadRow,
  type CrmDashboardPriorityLead,
  type CrmDashboardResponse,
} from '@portalone/shared';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  CalendarClock,
  ChevronRight,
  ClipboardList,
  Search,
  Table2,
  UserRound,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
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
import { formatCurrencyCents, formatDateShort } from '@/lib/format';
import { cn } from '@/lib/utils';

type SortDirection = 'asc' | 'desc';
type SortState = { key: string; direction: SortDirection };
type CellValue = string | number | null;
type PivotRow = Record<string, CellValue>;
type CellFormat = 'text' | 'number' | 'currency' | 'percent';

type PivotColumn = {
  key: string;
  label: string;
  format?: CellFormat;
  align?: 'left' | 'right';
  render?: (row: PivotRow) => ReactNode;
};

function formatPercent(value: number | null): string {
  if (value === null) return '—';
  return `${value.toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  })}%`;
}

function formatCellValue(value: CellValue, format: CellFormat = 'text'): string {
  if (value === null) return '—';
  if (format === 'currency') return formatCurrencyCents(Number(value));
  if (format === 'percent') return formatPercent(Number(value));
  if (format === 'number') return Number(value).toLocaleString('pt-BR');
  return String(value);
}

function compareCellValues(a: CellValue, b: CellValue): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), 'pt-BR', { numeric: true });
}

function sortRows(rows: PivotRow[], sort: SortState): PivotRow[] {
  return [...rows].sort((a, b) => {
    const result = compareCellValues(a[sort.key] ?? null, b[sort.key] ?? null);
    return sort.direction === 'asc' ? result : -result;
  });
}

function SortIndicator({
  active,
  direction,
}: {
  active: boolean;
  direction: SortDirection;
}) {
  if (!active) return <span className="ml-1 text-[10px] text-muted-foreground">↕</span>;
  return direction === 'asc' ? (
    <ArrowUp className="ml-1 inline size-3" />
  ) : (
    <ArrowDown className="ml-1 inline size-3" />
  );
}

function PivotTable({
  columns,
  rows,
  totalRow,
  sort,
  onSort,
  rowKey,
  onRowClick,
}: {
  columns: PivotColumn[];
  rows: PivotRow[];
  totalRow?: PivotRow;
  sort: SortState;
  onSort: (key: string) => void;
  rowKey: (row: PivotRow) => string;
  onRowClick?: (row: PivotRow) => void;
}) {
  const sorted = sortRows(rows, sort);

  return (
    <div className="w-full min-w-0 overflow-x-auto">
      <Table className="min-w-[760px]">
        <TableHeader>
          <TableRow>
            {columns.map((column) => (
              <TableHead
                key={column.key}
                className={column.align === 'right' ? 'text-right' : undefined}
              >
                <button
                  type="button"
                  onClick={() => onSort(column.key)}
                  className={cn(
                    'inline-flex min-h-8 items-center text-xs font-medium whitespace-nowrap',
                    column.align === 'right' ? 'justify-end' : 'justify-start',
                  )}
                >
                  {column.label}
                  <SortIndicator
                    active={sort.key === column.key}
                    direction={sort.direction}
                  />
                </button>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((row) => (
            <TableRow
              key={rowKey(row)}
              className={onRowClick ? 'cursor-pointer hover:bg-muted/40' : undefined}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {columns.map((column) => (
                <TableCell
                  key={column.key}
                  className={cn(
                    'align-top',
                    column.align === 'right' ? 'text-right tabular-nums' : undefined,
                  )}
                >
                  {column.render
                    ? column.render(row)
                    : formatCellValue(row[column.key] ?? null, column.format)}
                </TableCell>
              ))}
            </TableRow>
          ))}
          {sorted.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="h-24 text-center text-sm text-muted-foreground">
                Sem dados no período selecionado.
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
        {totalRow && sorted.length > 0 ? (
          <tfoot>
            <TableRow className="bg-muted/40 font-semibold hover:bg-muted/40">
              {columns.map((column) => (
                <TableCell
                  key={column.key}
                  className={column.align === 'right' ? 'text-right tabular-nums' : undefined}
                >
                  {column.render
                    ? column.key === 'name'
                      ? 'Total geral'
                      : column.render(totalRow)
                    : formatCellValue(totalRow[column.key] ?? null, column.format)}
                </TableCell>
              ))}
            </TableRow>
          </tfoot>
        ) : null}
      </Table>
    </div>
  );
}

function priorityBadge(item: CrmDashboardPriorityLead) {
  if (item.taskStatus === 'OVERDUE') {
    return <Badge variant="destructive">Atrasada</Badge>;
  }
  if (item.taskStatus === 'DUE_SOON') {
    return <Badge variant="warning">Vence em breve</Badge>;
  }
  if (item.stageKind === 'TRIAGE' && !item.ownerName) {
    return <Badge variant="warning">Triagem</Badge>;
  }
  if (item.taskStatus === 'ON_TRACK') {
    return <Badge variant="success">Em dia</Badge>;
  }
  return <Badge variant="muted">Sem tarefa</Badge>;
}

export function PriorityQueueTable({ items }: { items: CrmDashboardPriorityLead[] }) {
  const navigate = useNavigate();

  function openLead(leadId: string) {
    navigate(`/crm?tab=pipeline&leadId=${encodeURIComponent(leadId)}`);
  }

  return (
    <Card className="min-w-0 gap-4">
      <CardHeader className="gap-1.5">
        <CardTitle className="flex items-center gap-2">
          <ClipboardList className="size-4 text-amber-600" />
          Radar de Prioridades
        </CardTitle>
        <CardDescription>
          Tarefas atrasadas, vencendo em breve e leads parados na etapa.
        </CardDescription>
      </CardHeader>
      <CardContent className="min-w-0">
        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-[#faf9f6] p-6 text-center text-sm text-zinc-500">
            Nenhuma ação pendente no momento.
          </div>
        ) : (
          <>
            <div className="space-y-3 md:hidden">
              {items.map((item) => (
                <button
                  key={item.leadId}
                  type="button"
                  onClick={() => openLead(item.leadId)}
                  className="sv-surface sv-surface-interactive w-full min-w-0 rounded-2xl p-4 text-left"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {item.leadCode}
                        </Badge>
                        <span className="line-clamp-2 text-sm font-semibold">
                          {item.eventName}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {item.clientDisplayName}
                      </p>
                    </div>
                    {priorityBadge(item)}
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <Badge
                      variant="outline"
                      style={{ borderColor: item.stageColor, color: item.stageColor }}
                    >
                      {item.stageName}
                    </Badge>
                    <Badge variant="muted">
                      {item.daysInStage} dia{item.daysInStage === 1 ? '' : 's'} na etapa
                    </Badge>
                    <Badge variant="secondary">{formatCurrencyCents(item.valueCents)}</Badge>
                  </div>

                  <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                    <p className="flex items-start gap-1.5">
                      <UserRound className="mt-0.5 size-3.5 shrink-0" />
                      {item.ownerName ?? 'Sem produtor'}
                    </p>
                    <p className="flex items-start gap-1.5">
                      <CalendarClock className="mt-0.5 size-3.5 shrink-0" />
                      {item.nextTaskTitle
                        ? `${item.nextTaskTitle} · ${formatDateShort(item.nextTaskDueAt)}`
                        : 'Sem tarefa aberta'}
                    </p>
                    <p>Evento: {formatDateShort(item.expectedEventAt)}</p>
                  </div>

                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary">
                    Abrir no CRM <ChevronRight className="size-3.5" />
                  </span>
                </button>
              ))}
            </div>

            <div className="hidden min-w-0 overflow-x-auto md:block">
              <Table className="min-w-[980px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Lead</TableHead>
                    <TableHead>Etapa</TableHead>
                    <TableHead>Produtor</TableHead>
                    <TableHead>Próxima tarefa</TableHead>
                    <TableHead>Urgência</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                    <TableHead className="text-right">Dias na etapa</TableHead>
                    <TableHead className="text-right">Ação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow
                      key={item.leadId}
                      className="cursor-pointer hover:bg-muted/40"
                      onClick={() => openLead(item.leadId)}
                    >
                      <TableCell className="align-top">
                        <p className="font-mono text-[10px] text-muted-foreground">
                          {item.leadCode}
                        </p>
                        <p className="mt-0.5 font-semibold">{item.eventName}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {item.clientDisplayName}
                        </p>
                      </TableCell>
                      <TableCell className="align-top">
                        <Badge
                          variant="outline"
                          style={{ borderColor: item.stageColor, color: item.stageColor }}
                        >
                          {item.stageName}
                        </Badge>
                      </TableCell>
                      <TableCell className="align-top text-xs text-muted-foreground">
                        {item.ownerName ?? 'Sem produtor'}
                      </TableCell>
                      <TableCell className="align-top">
                        <p className="text-xs font-medium">
                          {item.nextTaskTitle ?? 'Sem tarefa aberta'}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {formatDateShort(item.nextTaskDueAt)}
                        </p>
                      </TableCell>
                      <TableCell className="align-top">{priorityBadge(item)}</TableCell>
                      <TableCell className="text-right align-top tabular-nums">
                        {formatCurrencyCents(item.valueCents)}
                      </TableCell>
                      <TableCell className="text-right align-top tabular-nums">
                        {item.daysInStage}
                      </TableCell>
                      <TableCell className="text-right align-top">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={(event) => {
                            event.stopPropagation();
                            openLead(item.leadId);
                          }}
                        >
                          Abrir
                          <ArrowUpRight className="size-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

type PivotMode = 'leads' | 'stage' | 'source' | 'eventType' | 'producer';

const MODE_OPTIONS: Array<{ value: PivotMode; label: string }> = [
  { value: 'leads', label: 'Leads (Detalhado)' },
  { value: 'stage', label: 'Por Etapa' },
  { value: 'source', label: 'Por Origem' },
  { value: 'eventType', label: 'Por Tipo de Evento' },
  { value: 'producer', label: 'Por Produtor' },
];

const DEFAULT_SORTS: Record<PivotMode, SortState> = {
  leads: { key: 'leadNumber', direction: 'asc' },
  stage: { key: 'count', direction: 'desc' },
  source: { key: 'totalLeads', direction: 'desc' },
  eventType: { key: 'totalLeads', direction: 'desc' },
  producer: { key: 'pipelineCents', direction: 'desc' },
};

function leadSearchMatches(lead: CrmDashboardLeadRow, search: string): boolean {
  if (!search) return true;
  if (codeSearchMatches(lead.leadCode, search, 'lead')) return true;
  const normalized = search.toLocaleLowerCase('pt-BR');
  return [lead.eventName, lead.clientDisplayName].some((value) =>
    value.toLocaleLowerCase('pt-BR').includes(normalized),
  );
}

export function LeadsPivotTable({
  data,
  stageFilter,
  onStageFilterChange,
  onSelectProducer,
}: {
  data: CrmDashboardResponse;
  stageFilter: string | null;
  onStageFilterChange: (stageId: string | null) => void;
  onSelectProducer: (userId: string) => void;
}) {
  const navigate = useNavigate();
  const [mode, setMode] = useState<PivotMode>('leads');
  const [sort, setSort] = useState<SortState>(DEFAULT_SORTS.leads);
  const [search, setSearch] = useState('');

  const canViewProducer = data.meta.canViewAll;
  const stageOptions = data.funnelByStage;
  const activeStage = stageOptions.find((stage) => stage.stageId === stageFilter);

  useEffect(() => {
    if (!stageFilter) return;
    setMode('leads');
    setSort(DEFAULT_SORTS.leads);
  }, [stageFilter]);

  function changeMode(next: PivotMode) {
    setMode(next);
    setSort(DEFAULT_SORTS[next]);
  }

  function toggleSort(key: string) {
    setSort((current) =>
      current.key === key
        ? {
            key,
            direction: current.direction === 'asc' ? 'desc' : 'asc',
          }
        : { key, direction: 'asc' },
    );
  }

  function openLead(leadId: string) {
    navigate(`/crm?tab=pipeline&leadId=${encodeURIComponent(leadId)}`);
  }

  const filteredLeads = useMemo(() => {
    const term = search.trim();
    const rows = data.leadsTable.filter(
      (lead) =>
        (!stageFilter || lead.stageId === stageFilter) &&
        leadSearchMatches(lead, term),
    );
    if (!term) return rows;
    const normalized = term.toLocaleUpperCase('pt-BR').replace(/\s+/g, '');
    const exactCode = /^(\d+)$/.test(normalized)
      ? `L${normalized.replace(/^0+(?=\d)/, '').padStart(5, '0')}`
      : normalized.replace(/^L-?/, 'L');
    return [...rows].sort((left, right) => {
      const leftExact = left.leadCode.toUpperCase() === exactCode ? 0 : 1;
      const rightExact = right.leadCode.toUpperCase() === exactCode ? 0 : 1;
      return leftExact - rightExact;
    });
  }, [data.leadsTable, search, stageFilter]);

  const leadColumns: PivotColumn[] = [
    { key: 'leadNumber', label: 'Código', format: 'number' },
    { key: 'eventName', label: 'Evento' },
    { key: 'clientDisplayName', label: 'Cliente' },
    {
      key: 'stageName',
      label: 'Etapa',
      render: (row) => {
        const lead = data.leadsTable.find((item) => item.leadCode === row.leadCode);
        return (
          <Badge
            variant="outline"
            style={
              lead
                ? { borderColor: lead.stageColor, color: lead.stageColor }
                : undefined
            }
          >
            {String(row.stageName ?? '—')}
          </Badge>
        );
      },
    },
    { key: 'ownerName', label: 'Produtor' },
    { key: 'valueCents', label: 'Valor', format: 'currency', align: 'right' },
    { key: 'expectedEventAt', label: 'Data do Evento', format: 'text' },
    { key: 'daysInStage', label: 'Dias na Etapa', format: 'number', align: 'right' },
    { key: 'openTasksCount', label: 'Tarefas', format: 'number', align: 'right' },
  ];

  const stageRows: PivotRow[] = data.funnelByStage.map((stage) => ({
    key: stage.stageId,
    name: stage.name,
    count: stage.count,
    sharePct: stage.sharePct,
    totalValueCents: stage.totalValueCents,
    ticketCents: stage.count > 0 ? Math.round(stage.totalValueCents / stage.count) : 0,
  }));
  const stageTotal = stageRows.reduce<PivotRow>(
    (total, row) => {
      total.count = Number(total.count ?? 0) + Number(row.count ?? 0);
      total.totalValueCents =
        Number(total.totalValueCents ?? 0) + Number(row.totalValueCents ?? 0);
      return total;
    },
    { name: 'Total geral', count: 0, sharePct: 100, totalValueCents: 0, ticketCents: 0 },
  );
  stageTotal.ticketCents =
    Number(stageTotal.count) > 0
      ? Math.round(Number(stageTotal.totalValueCents) / Number(stageTotal.count))
      : 0;

  const stageColumns: PivotColumn[] = [
    { key: 'name', label: 'Etapa' },
    { key: 'count', label: 'Leads', format: 'number', align: 'right' },
    { key: 'sharePct', label: '% do Funil', format: 'percent', align: 'right' },
    { key: 'totalValueCents', label: 'Valor Total', format: 'currency', align: 'right' },
    { key: 'ticketCents', label: 'Ticket Médio', format: 'currency', align: 'right' },
  ];

  const sourceRows: PivotRow[] = data.bySource.map((source) => ({
    key: source.sourceId,
    name: source.name,
    totalLeads: source.totalLeads,
    activeLeads: source.activeLeads,
    wonLeads: source.wonLeads,
    lostLeads: source.lostLeads,
    conversionRatePct: source.conversionRatePct,
    pipelineCents: source.pipelineCents,
    wonRevenueCents: source.wonRevenueCents,
  }));
  const sourceTotal = buildPerformanceTotal(sourceRows);

  const sourceColumns: PivotColumn[] = [
    { key: 'name', label: 'Origem' },
    { key: 'totalLeads', label: 'Leads', format: 'number', align: 'right' },
    { key: 'activeLeads', label: 'Ativos', format: 'number', align: 'right' },
    { key: 'wonLeads', label: 'Ganhos', format: 'number', align: 'right' },
    { key: 'lostLeads', label: 'Perdidos', format: 'number', align: 'right' },
    { key: 'conversionRatePct', label: 'Conversão', format: 'percent', align: 'right' },
    { key: 'pipelineCents', label: 'Pipeline', format: 'currency', align: 'right' },
    { key: 'wonRevenueCents', label: 'Receita Fechada', format: 'currency', align: 'right' },
  ];

  const eventTypeRows: PivotRow[] = data.byEventType.map((eventType) => ({
    key: eventType.eventTypeId,
    name: eventType.name,
    totalLeads: eventType.totalLeads,
    activeLeads: eventType.activeLeads,
    wonLeads: eventType.wonLeads,
    lostLeads: eventType.lostLeads,
    conversionRatePct: eventType.conversionRatePct,
    pipelineCents: eventType.pipelineCents,
    wonRevenueCents: eventType.wonRevenueCents,
  }));
  const eventTypeTotal = buildPerformanceTotal(eventTypeRows);

  const producerRows: PivotRow[] = data.byProducer.map((producer) => ({
    key: producer.userId,
    userId: producer.userId,
    name: producer.name,
    activeLeads: producer.activeLeads,
    wonLeads: producer.wonLeads,
    lostLeads: producer.lostLeads,
    conversionRatePct: producer.conversionRatePct,
    pipelineCents: producer.pipelineCents,
    wonRevenueCents: producer.wonRevenueCents,
    averageTicketCents: producer.averageTicketCents,
    overdueTasks: producer.overdueTasks,
  }));
  const producerTotal = buildPerformanceTotal(producerRows);
  producerTotal.overdueTasks = producerRows.reduce(
    (sum, row) => sum + Number(row.overdueTasks ?? 0),
    0,
  );
  producerTotal.averageTicketCents =
    Number(producerTotal.wonLeads) > 0
      ? Math.round(
          Number(producerTotal.wonRevenueCents) / Number(producerTotal.wonLeads),
        )
      : 0;

  const producerColumns: PivotColumn[] = [
    {
      key: 'name',
      label: 'Produtor',
      render: (row) =>
        mode === 'producer' && typeof row.userId === 'string' && canViewProducer ? (
          <button
            type="button"
            onClick={() => onSelectProducer(String(row.userId))}
            className="inline-flex min-h-8 items-center gap-1 text-left font-medium text-primary hover:underline"
          >
            {String(row.name ?? '—')}
            <ChevronRight className="size-3.5" />
          </button>
        ) : (
          String(row.name ?? '—')
        ),
    },
    { key: 'activeLeads', label: 'Ativos', format: 'number', align: 'right' },
    { key: 'wonLeads', label: 'Ganhos', format: 'number', align: 'right' },
    { key: 'lostLeads', label: 'Perdidos', format: 'number', align: 'right' },
    { key: 'conversionRatePct', label: 'Conversão', format: 'percent', align: 'right' },
    { key: 'pipelineCents', label: 'Pipeline', format: 'currency', align: 'right' },
    { key: 'wonRevenueCents', label: 'Receita Fechada', format: 'currency', align: 'right' },
    { key: 'averageTicketCents', label: 'Ticket Médio', format: 'currency', align: 'right' },
    { key: 'overdueTasks', label: 'Tarefas Atrasadas', format: 'number', align: 'right' },
  ];

  const availableModes = MODE_OPTIONS.filter(
    (option) => option.value !== 'producer' || canViewProducer,
  );

  return (
    <Card className="min-w-0 gap-4" id="leads-pivot">
      <CardHeader className="gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2">
              <Table2 className="size-4 text-muted-foreground" />
              Leads e Desempenho
            </CardTitle>
            <CardDescription>
              Busque, ordene e alterne entre as visões detalhadas e agrupadas.
            </CardDescription>
          </div>
          <div className="w-full lg:w-64">
            <Select
              value={mode}
              onChange={(event) => changeMode(event.target.value as PivotMode)}
              aria-label="Visão da tabela dinâmica"
            >
              {availableModes.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {mode === 'leads' ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative min-w-0 flex-1 sm:min-w-56">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar por código (ex.: L00001 ou 1), evento ou cliente..."
                className="pl-9"
                aria-label="Buscar leads no dashboard"
              />
            </div>
            <div className="w-full sm:w-56">
              <Select
                value={stageFilter ?? ''}
                onChange={(event) =>
                  onStageFilterChange(event.target.value || null)
                }
                aria-label="Filtrar por etapa"
              >
                <option value="">Todas as etapas</option>
                {stageOptions.map((stage) => (
                  <option key={stage.stageId} value={stage.stageId}>
                    {stage.name}
                  </option>
                ))}
              </Select>
            </div>
            {activeStage ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onStageFilterChange(null)}
                className="justify-start"
              >
                Filtrado por etapa: {activeStage.name}
              </Button>
            ) : null}
          </div>
        ) : null}
      </CardHeader>
      <CardContent className="min-w-0">
        {mode === 'leads' ? (
          <>
            <div className="space-y-3 md:hidden">
              {filteredLeads.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-6 text-center text-sm text-muted-foreground">
                  Nenhum lead encontrado com os filtros atuais.
                </div>
              ) : (
                filteredLeads.map((lead) => (
                  <button
                    key={lead.leadId}
                    type="button"
                    onClick={() => openLead(lead.leadId)}
                    className="w-full min-w-0 rounded-xl border border-border/70 bg-card p-4 text-left shadow-xs transition-shadow hover:shadow-md"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {lead.leadCode}
                          </Badge>
                          <span className="line-clamp-2 text-sm font-semibold">
                            {lead.eventName}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {lead.clientDisplayName}
                          {lead.isTempClient ? ' · cadastro pendente' : ''}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        style={{ borderColor: lead.stageColor, color: lead.stageColor }}
                      >
                        {lead.stageName}
                      </Badge>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                      <span>{formatCurrencyCents(lead.valueCents)}</span>
                      <span className="text-right">
                        {lead.daysInStage} dia{lead.daysInStage === 1 ? '' : 's'} na etapa
                      </span>
                      <span>Evento: {formatDateShort(lead.expectedEventAt)}</span>
                      <span className="text-right">
                        {lead.openTasksCount} tarefa{lead.openTasksCount === 1 ? '' : 's'}
                      </span>
                    </div>

                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary">
                      Abrir no CRM <ChevronRight className="size-3.5" />
                    </span>
                  </button>
                ))
              )}
            </div>

            <div className="hidden min-w-0 overflow-x-auto md:block">
              <Table className="min-w-[940px]">
                <TableHeader>
                  <TableRow>
                    {leadColumns.map((column) => (
                      <TableHead
                        key={column.key}
                        className={column.align === 'right' ? 'text-right' : undefined}
                      >
                        <button
                          type="button"
                          onClick={() => toggleSort(column.key)}
                          className="inline-flex min-h-8 items-center text-xs font-medium whitespace-nowrap"
                        >
                          {column.label}
                          <SortIndicator
                            active={sort.key === column.key}
                            direction={sort.direction}
                          />
                        </button>
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortLeads(filteredLeads, sort).map((lead) => (
                    <TableRow
                      key={lead.leadId}
                      className="cursor-pointer hover:bg-muted/40"
                      onClick={() => openLead(lead.leadId)}
                    >
                      <TableCell className="align-top font-mono text-xs text-muted-foreground">
                        {lead.leadCode}
                      </TableCell>
                      <TableCell className="align-top">
                        <p className="font-semibold">{lead.eventName}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {lead.isTempClient ? 'Cadastro pendente' : lead.clientDisplayName}
                        </p>
                      </TableCell>
                      <TableCell className="align-top text-xs text-muted-foreground">
                        {lead.clientDisplayName}
                      </TableCell>
                      <TableCell className="align-top">
                        <Badge
                          variant="outline"
                          style={{ borderColor: lead.stageColor, color: lead.stageColor }}
                        >
                          {lead.stageName}
                        </Badge>
                      </TableCell>
                      <TableCell className="align-top text-xs text-muted-foreground">
                        {lead.ownerName ?? 'Sem produtor'}
                      </TableCell>
                      <TableCell className="text-right align-top tabular-nums">
                        {formatCurrencyCents(lead.valueCents)}
                      </TableCell>
                      <TableCell className="align-top text-xs">
                        {formatDateShort(lead.expectedEventAt)}
                      </TableCell>
                      <TableCell className="text-right align-top tabular-nums">
                        {lead.daysInStage}
                      </TableCell>
                      <TableCell className="text-right align-top">
                        <div className="flex items-center justify-end gap-1">
                          <span className="tabular-nums">{lead.openTasksCount}</span>
                          {lead.overdueTasksCount > 0 ? (
                            <Badge variant="destructive">
                              {lead.overdueTasksCount} atrasada
                              {lead.overdueTasksCount === 1 ? '' : 's'}
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredLeads.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={leadColumns.length}
                        className="h-24 text-center text-sm text-muted-foreground"
                      >
                        Nenhum lead encontrado com os filtros atuais.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </div>
          </>
        ) : mode === 'stage' ? (
          <PivotTable
            columns={stageColumns}
            rows={stageRows}
            totalRow={stageTotal}
            sort={sort}
            onSort={toggleSort}
            rowKey={(row) => String(row.key)}
          />
        ) : mode === 'source' ? (
          <PivotTable
            columns={sourceColumns}
            rows={sourceRows}
            totalRow={sourceTotal}
            sort={sort}
            onSort={toggleSort}
            rowKey={(row) => String(row.key)}
          />
        ) : mode === 'eventType' ? (
          <PivotTable
            columns={sourceColumns.map((column) =>
              column.key === 'name' ? { ...column, label: 'Tipo de Evento' } : column,
            )}
            rows={eventTypeRows}
            totalRow={eventTypeTotal}
            sort={sort}
            onSort={toggleSort}
            rowKey={(row) => String(row.key)}
          />
        ) : (
          <PivotTable
            columns={producerColumns}
            rows={producerRows}
            totalRow={producerTotal}
            sort={sort}
            onSort={toggleSort}
            rowKey={(row) => String(row.key)}
          />
        )}
      </CardContent>
    </Card>
  );
}

function buildPerformanceTotal(rows: PivotRow[]): PivotRow {
  const total: PivotRow = {
    name: 'Total geral',
    totalLeads: 0,
    activeLeads: 0,
    wonLeads: 0,
    lostLeads: 0,
    conversionRatePct: 0,
    pipelineCents: 0,
    wonRevenueCents: 0,
  };

  for (const row of rows) {
    total.totalLeads = Number(total.totalLeads ?? 0) + Number(row.totalLeads ?? 0);
    total.activeLeads = Number(total.activeLeads ?? 0) + Number(row.activeLeads ?? 0);
    total.wonLeads = Number(total.wonLeads ?? 0) + Number(row.wonLeads ?? 0);
    total.lostLeads = Number(total.lostLeads ?? 0) + Number(row.lostLeads ?? 0);
    total.pipelineCents =
      Number(total.pipelineCents ?? 0) + Number(row.pipelineCents ?? 0);
    total.wonRevenueCents =
      Number(total.wonRevenueCents ?? 0) + Number(row.wonRevenueCents ?? 0);
  }

  const closed = Number(total.wonLeads) + Number(total.lostLeads);
  total.conversionRatePct =
    closed > 0 ? Math.round((Number(total.wonLeads) / closed) * 1000) / 10 : 0;

  return total;
}

function sortLeads(
  leads: CrmDashboardLeadRow[],
  sort: SortState,
): CrmDashboardLeadRow[] {
  const valueFor = (lead: CrmDashboardLeadRow): CellValue => {
    switch (sort.key) {
      case 'leadNumber':
        return lead.leadCode;
      case 'eventName':
        return lead.eventName;
      case 'stageName':
        return lead.stageName;
      case 'valueCents':
        return lead.valueCents;
      case 'expectedEventAt':
        return lead.expectedEventAt;
      case 'daysInStage':
        return lead.daysInStage;
      case 'openTasksCount':
        return lead.openTasksCount;
      default:
        return lead.eventName;
    }
  };

  return [...leads].sort((a, b) => {
    const result = compareCellValues(valueFor(a), valueFor(b));
    return sort.direction === 'asc' ? result : -result;
  });
}

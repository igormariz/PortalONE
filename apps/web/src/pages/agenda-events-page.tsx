import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  codeSearchMatches,
  normalizeCodeSearch,
  type AgendaRow,
  type AgendaRowTone,
  type AgendaStageStatus,
  type AgendaStageSummary,
  type CrmOptionsResponse,
} from '@portalone/shared';
import {
  CalendarRange,
  Loader2,
  Lock,
  Pencil,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  AgendaEditDialog,
  type AgendaEditTarget,
} from '@/components/agenda/agenda-edit-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { getErrorMessage } from '@/lib/format';
import {
  getCrmOptions,
  listAgendaEvents,
} from '@/lib/resources';
import { useRealtimeSubscription } from '@/lib/realtime';
import { cn } from '@/lib/utils';

const MONTH_OPTIONS = [
  { value: 1, label: 'Janeiro' },
  { value: 2, label: 'Fevereiro' },
  { value: 3, label: 'Março' },
  { value: 4, label: 'Abril' },
  { value: 5, label: 'Maio' },
  { value: 6, label: 'Junho' },
  { value: 7, label: 'Julho' },
  { value: 8, label: 'Agosto' },
  { value: 9, label: 'Setembro' },
  { value: 10, label: 'Outubro' },
  { value: 11, label: 'Novembro' },
  { value: 12, label: 'Dezembro' },
] as const;

type LegendItem = {
  key: string;
  label: string;
  tone: AgendaRowTone | null;
  chipClass: string;
};

const LEGEND_ITEMS: LegendItem[] = [
  {
    key: 'yellow',
    label: 'Reserva e/ou contrato em andamento',
    tone: 'YELLOW_RESERVED',
    chipClass: 'border-[#FACC15] bg-[#FEF08A] text-amber-950',
  },
  {
    key: 'blue',
    label: 'Coordenador com a agenda bloqueada',
    tone: 'BLUE_BLOCKED',
    chipClass: 'border-[#60A5FA] bg-[#3B82F6] text-white',
  },
  {
    key: 'orange',
    label: 'Mudança de data do Evento (7 dias)',
    tone: 'ORANGE_DATE_CHANGED',
    chipClass: 'border-[#F97316] bg-[#FB923C] text-zinc-950',
  },
  {
    key: 'red',
    label: 'Evento cancelado',
    tone: 'RED_CANCELED',
    chipClass: 'border-red-600 bg-[#EF4444] text-white',
  },
  {
    key: 'pink-closed',
    label: 'PINK · Evento fechado',
    tone: 'PINK_CLOSED',
    chipClass: 'border-[#D946EF] bg-[#EC4899] text-white',
  },
  {
    key: 'pink-reserved',
    label: 'PINK · Data Reservada',
    tone: 'PINK_RESERVED',
    chipClass: 'border-[#7E22CE] bg-[#9333EA] text-white',
  },
  {
    key: 'cenica-closed',
    label: 'CÊNICA · Evento fechado',
    tone: 'CENICA_CLOSED',
    chipClass: 'border-[#4ADE80] bg-[#22C55E] text-zinc-950',
  },
  {
    key: 'cenica-reserved',
    label: 'CÊNICA · Data Reservada',
    tone: 'CENICA_RESERVED',
    chipClass: 'border-[#65A30D] bg-[#4D7C0F] text-white',
  },
];

type RowToneAppearance = {
  backgroundClass: string;
  outerBorderClass: string;
  dividerClass: string;
  lastOuterBorderClass: string;
  hoverClass: string;
};

const ROW_TONE_APPEARANCE: Record<AgendaRowTone, RowToneAppearance> = {
  BLUE_BLOCKED: {
    backgroundClass: 'bg-[#2563EB] text-white',
    outerBorderClass: 'border-blue-700/35',
    dividerClass: 'border-r-white/25',
    lastOuterBorderClass: 'last:border-r-blue-700/35',
    hoverClass: 'group-hover:brightness-[0.97]',
  },
  RED_CANCELED: {
    backgroundClass: 'bg-[#DC2626] text-white',
    outerBorderClass: 'border-red-800/40',
    dividerClass: 'border-r-white/25',
    lastOuterBorderClass: 'last:border-r-red-800/40',
    hoverClass: 'group-hover:brightness-[0.97]',
  },
  ORANGE_DATE_CHANGED: {
    backgroundClass: 'bg-[#FB923C] text-zinc-950',
    outerBorderClass: 'border-orange-500/50',
    dividerClass: 'border-r-white/25',
    lastOuterBorderClass: 'last:border-r-orange-500/50',
    hoverClass: 'group-hover:brightness-[0.97]',
  },
  PINK_CLOSED: {
    backgroundClass: 'bg-[#DB2777] text-white',
    outerBorderClass: 'border-pink-700/35',
    dividerClass: 'border-r-white/25',
    lastOuterBorderClass: 'last:border-r-pink-700/35',
    hoverClass: 'group-hover:brightness-[0.97]',
  },
  PINK_RESERVED: {
    backgroundClass: 'bg-[#9333EA] text-white',
    outerBorderClass: 'border-purple-700/35',
    dividerClass: 'border-r-white/25',
    lastOuterBorderClass: 'last:border-r-purple-700/35',
    hoverClass: 'group-hover:brightness-[0.97]',
  },
  CENICA_CLOSED: {
    backgroundClass: 'bg-[#4ADE80] text-emerald-950',
    outerBorderClass: 'border-emerald-700/35',
    dividerClass: 'border-r-white/25',
    lastOuterBorderClass: 'last:border-r-emerald-700/35',
    hoverClass: 'group-hover:brightness-[0.97]',
  },
  CENICA_RESERVED: {
    backgroundClass: 'bg-[#4D7C0F] text-white',
    outerBorderClass: 'border-lime-800/40',
    dividerClass: 'border-r-white/25',
    lastOuterBorderClass: 'last:border-r-lime-800/40',
    hoverClass: 'group-hover:brightness-[0.97]',
  },
  YELLOW_RESERVED: {
    backgroundClass: 'bg-[#FEF08A] text-amber-950',
    outerBorderClass: 'border-amber-500/50',
    dividerClass: 'border-r-slate-900/10',
    lastOuterBorderClass: 'last:border-r-amber-500/50',
    hoverClass: 'group-hover:brightness-[0.97]',
  },
  DEFAULT_CLOSED: {
    backgroundClass: 'bg-white text-zinc-900',
    outerBorderClass: 'border-slate-300/90',
    dividerClass: 'border-r-slate-900/10',
    lastOuterBorderClass: 'last:border-r-slate-300/90',
    hoverClass: 'group-hover:bg-amber-50/50',
  },
};

const ROW_CELL_BASE_CLASS =
  'border-y border-r text-xs leading-4 break-words transition-[filter,background-color] duration-150 first:rounded-l-lg first:border-l last:rounded-r-lg last:border-r';

function rowCellClasses(
  row: AgendaRow,
  rowIndex: number,
  extraClass?: string,
): string {
  const tone = ROW_TONE_APPEARANCE[row.rowTone];
  const isNeutral = row.rowTone === 'DEFAULT_CLOSED';
  const backgroundClass =
    isNeutral && rowIndex % 2 === 1
      ? 'bg-slate-50/75 text-zinc-900'
      : tone.backgroundClass;

  return cn(
    ROW_CELL_BASE_CLASS,
    backgroundClass,
    tone.outerBorderClass,
    tone.dividerClass,
    tone.lastOuterBorderClass,
    tone.hoverClass,
    extraClass,
  );
}

const ACTION_COLUMN_WIDTH = 48;
const TABLE_WEIGHT_TOTAL = 90;

const TABLE_COLUMNS: Array<{
  key: string;
  label: string;
  weight: number;
  headerClass?: string;
}> = [
  {
    key: 'date',
    label: 'DATA DO EVENTO',
    weight: 8.5,
    headerClass: 'bg-amber-100/95 text-amber-950',
  },
  {
    key: 'statusStages',
    label: 'STATUS / ETAPAS',
    weight: 14,
    headerClass: 'bg-sky-100/90 text-sky-950',
  },
  { key: 'complexity', label: 'COMPLEXIDADE', weight: 6 },
  { key: 'contractor', label: 'CONTRATANTE', weight: 7 },
  { key: 'agency', label: 'ASSESSORIA', weight: 6.5 },
  { key: 'event', label: 'EVENTO', weight: 8 },
  { key: 'venue', label: 'LOCAL', weight: 6.5 },
  { key: 'producer', label: 'GERENTE DE PROJETO', weight: 6.5 },
  { key: 'coordinator', label: 'COORDENADOR', weight: 6 },
  {
    key: 'criticalEquipment',
    label: 'EQP. CRÍTICOS',
    weight: 10.5,
    headerClass: 'bg-yellow-100/95 text-yellow-950',
  },
  {
    key: 'artists',
    label: 'ARTISTAS',
    weight: 10.5,
    headerClass: 'bg-orange-100/95 text-orange-950',
  },
];

const EVENT_STATUS_LABELS: Record<string, string> = {
  PLANEJAMENTO: 'Planejamento',
  CONFIRMADO: 'Confirmado',
  EM_EXECUCAO: 'Em execução',
  FINALIZADO: 'Finalizado',
  CANCELADO: 'Cancelado',
};

const STAGE_STATUS_LABELS: Record<AgendaStageStatus, string> = {
  NOT_STARTED: 'Não iniciada',
  IN_PROGRESS: 'Em andamento',
  COMPLETED: 'Finalizada',
};

const STAGE_CHIP_CLASS: Record<AgendaStageStatus, string> = {
  NOT_STARTED: 'border-slate-300 bg-white/90 text-slate-700',
  IN_PROGRESS: 'border-amber-300 bg-amber-50/95 text-amber-950',
  COMPLETED: 'border-emerald-300 bg-emerald-50/95 text-emerald-950',
};

const STAGE_DOT_CLASS: Record<AgendaStageStatus, string> = {
  NOT_STARTED: 'bg-slate-400',
  IN_PROGRESS: 'bg-amber-500',
  COMPLETED: 'bg-emerald-600',
};

function normalizeForSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function formatDateBr(value: string): string {
  const [year, month, day] = value.split('-');
  if (!year || !month || !day) return value || '—';
  return `${day}/${month}/${year}`;
}

function formatAgendaStartDate(row: AgendaRow): string {
  if (!row.eventDate) return '—';
  return formatDateBr(row.eventDate);
}

function formatAgendaDateTitle(row: AgendaRow): string | undefined {
  if (!row.eventDate) return undefined;
  const start = formatDateBr(row.eventDate);
  if (!row.eventEndDate || row.eventEndDate === row.eventDate) {
    return undefined;
  }
  return `${start} – ${formatDateBr(row.eventEndDate)}`;
}

function complexityBadgeClass(name: string | null): string {
  const normalized = normalizeForSearch(name ?? '');
  if (normalized.includes('extrema')) {
    return 'border-purple-300 bg-purple-100 text-purple-950';
  }
  if (normalized.includes('alta')) {
    return 'border-orange-300 bg-orange-100 text-orange-950';
  }
  if (normalized.includes('media')) {
    return 'border-sky-300 bg-sky-100 text-sky-950';
  }
  if (normalized.includes('baixa')) {
    return 'border-lime-300 bg-lime-100 text-lime-950';
  }
  return 'border-zinc-300 bg-zinc-100 text-zinc-800';
}

function cellText(value: string | null | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : '—';
}

function datePillClass(row: AgendaRow): string {
  if (row.rowTone === 'DEFAULT_CLOSED') {
    return 'border-amber-300/90 bg-amber-100 text-amber-950';
  }
  if (row.rowTone === 'YELLOW_RESERVED') {
    return 'border-amber-400/90 bg-white/95 text-amber-950';
  }
  if (row.rowTone === 'ORANGE_DATE_CHANGED') {
    return 'border-white/70 bg-white/95 text-orange-950';
  }
  return 'border-white/60 bg-white/95 text-zinc-950';
}

function agendaStatusLabel(row: AgendaRow): string {
  if (row.sourceType === 'SCHEDULE_BLOCK') return 'Agenda bloqueada';
  const statusLabel = row.statusLabel?.trim();
  if (statusLabel) return statusLabel;
  if (row.sourceType === 'EVENT') {
    return (
      (row.eventStatus ? EVENT_STATUS_LABELS[row.eventStatus] : null) ??
      'Planejamento'
    );
  }
  return 'Reserva / Contrato em andamento';
}

function agendaStatusBadgeClass(row: AgendaRow): string {
  if (row.sourceType === 'LEAD') {
    return 'border-amber-300 bg-amber-50/95 text-amber-950';
  }
  if (row.eventStatus === 'CANCELADO') {
    return 'border-red-300 bg-red-50/95 text-red-800';
  }
  if (row.eventStatus === 'FINALIZADO') {
    return 'border-emerald-300 bg-emerald-50/95 text-emerald-950';
  }
  if (row.eventStatus === 'EM_EXECUCAO') {
    return 'border-amber-300 bg-amber-50/95 text-amber-950';
  }
  if (row.eventStatus === 'CONFIRMADO') {
    return 'border-emerald-300 bg-emerald-50/95 text-emerald-950';
  }
  return 'border-sky-300 bg-sky-50/95 text-sky-950';
}

function stageTooltip(stage: AgendaStageSummary): string {
  const statusLabel = STAGE_STATUS_LABELS[stage.status];
  const dates = stage.datesLabel
    ? `Datas: ${stage.datesLabel}`
    : 'Datas não informadas';
  const days =
    stage.daysCount > 1
      ? `${stage.completedDaysCount}/${stage.daysCount} dias concluídos`
      : null;
  return [`${stage.label} · ${statusLabel}`, dates, days]
    .filter((value): value is string => Boolean(value))
    .join(' · ');
}

type HighlightBlock = {
  key: string;
  label: string;
  value: string;
};

function criticalEquipmentBlocks(row: AgendaRow): HighlightBlock[] {
  if (row.sourceType === 'SCHEDULE_BLOCK') return [];
  return [
    { key: 'video', label: 'Vídeo:', value: row.video.trim() },
    { key: 'pisoLightWay', label: 'Piso Light Way:', value: row.pisoLightWay.trim() },
    { key: 'pixelLine', label: 'Pixel Line:', value: row.pixelLine.trim() },
  ].filter((item) => item.value.length > 0);
}

function artistBlocks(row: AgendaRow): HighlightBlock[] {
  if (row.sourceType === 'SCHEDULE_BLOCK') return [];
  return [
    { key: 'dj', label: 'DJ:', value: row.djName.trim() },
    { key: 'vj', label: 'VJ:', value: row.vjName.trim() },
    { key: 'band', label: 'Banda:', value: row.bandName.trim() },
  ].filter((item) => item.value.length > 0);
}

function HighlightBlocksCell({
  row,
  rowIndex,
  kind,
  cellKey,
  items,
}: {
  row: AgendaRow;
  rowIndex: number;
  kind: 'critical' | 'artist';
  cellKey: 'criticalEquipment' | 'artists';
  items: HighlightBlock[];
}) {
  return (
    <td
      data-agenda-cell={cellKey}
      className={cn(rowCellClasses(row, rowIndex), 'min-w-0 px-1.5 py-1.5 align-top')}
    >
      {items.length === 0 ? (
        <span data-agenda-empty={kind} className="opacity-80">
          —
        </span>
      ) : (
        <div className="min-w-0 space-y-1.5">
          {items.map((item) => (
            <div
              key={item.key}
              data-agenda-highlight-item={`${kind}:${item.key}`}
              className="min-w-0"
            >
              <mark
                data-agenda-highlight-label={`${kind}:${item.key}`}
                className="inline-block rounded bg-[#FDE047] px-1.5 py-0.5 text-[11px] leading-tight font-semibold text-neutral-950"
              >
                {item.label}
              </mark>
              <p
                data-agenda-highlight-value={`${kind}:${item.key}`}
                className="mt-0.5 text-xs leading-snug break-words whitespace-pre-line"
              >
                {item.value}
              </p>
            </div>
          ))}
        </div>
      )}
    </td>
  );
}

export function AgendaEventsPage() {
  const [rows, setRows] = useState<AgendaRow[]>([]);
  const [options, setOptions] = useState<CrmOptionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState('ALL');
  const [lineFilter, setLineFilter] = useState('ALL');
  const [complexityFilter, setComplexityFilter] = useState('ALL');
  const [toneFilter, setToneFilter] = useState<AgendaRowTone | null>(null);
  const [editTarget, setEditTarget] = useState<AgendaEditTarget | null>(null);
  const [tableScrollWidth, setTableScrollWidth] = useState(0);
  const [needsHorizontalScroll, setNeedsHorizontalScroll] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 300);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const topScrollRef = useRef<HTMLDivElement | null>(null);
  const loadSequence = useRef(0);

  const load = useCallback(async (silent = false) => {
    const sequence = ++loadSequence.current;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const nextRows = await listAgendaEvents();
      if (sequence !== loadSequence.current) return;
      setRows(nextRows);
    } catch (caughtError) {
      if (sequence !== loadSequence.current) return;
      setError(getErrorMessage(caughtError));
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let active = true;
    void getCrmOptions()
      .then((response) => {
        if (active) setOptions(response);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useRealtimeSubscription({
    domains: ['events', 'crm', 'logistics_team'],
    debounceMs: 180,
    onEvent: () => {
      void load(true);
    },
  });

  const yearOptions = useMemo(() => {
    const years = new Set<number>([
      new Date().getFullYear() - 2,
      new Date().getFullYear() - 1,
      new Date().getFullYear(),
      new Date().getFullYear() + 1,
      new Date().getFullYear() + 2,
    ]);
    for (const row of rows) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(row.eventDate)) {
        years.add(Number(row.eventDate.slice(0, 4)));
      }
    }
    return [...years].sort((left, right) => right - left);
  }, [rows]);

  const filteredRows = useMemo(() => {
    const rawSearch = debouncedSearch.trim();
    const term = normalizeForSearch(rawSearch);
    const parsedSearch = normalizeCodeSearch(rawSearch);
    const filtered = rows.filter((row) => {
      if (monthFilter !== 'ALL' || yearFilter !== 'ALL') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(row.eventDate)) return false;
        if (yearFilter !== 'ALL' && row.eventDate.slice(0, 4) !== yearFilter) {
          return false;
        }
        if (
          monthFilter !== 'ALL' &&
          String(Number(row.eventDate.slice(5, 7))) !== monthFilter
        ) {
          return false;
        }
      }
      if (lineFilter !== 'ALL' && row.lineCategory !== lineFilter) {
        return false;
      }
      if (
        complexityFilter !== 'ALL' &&
        row.complexityId !== complexityFilter
      ) {
        return false;
      }
      if (toneFilter && row.rowTone !== toneFilter) return false;
      if (term) {
        const codeMatch =
          codeSearchMatches(row.eventCode, rawSearch, 'event') ||
          codeSearchMatches(row.leadCode, rawSearch, 'lead');
        if (!codeMatch) {
          const haystack = normalizeForSearch(
            [
              row.eventCode,
              row.leadCode,
              row.contractorName,
              row.agencyName,
              row.eventName,
              row.venueName,
              row.producerName,
              row.coordinatorName,
              row.djName,
              row.vjName,
              row.bandName,
              row.video,
              row.pisoLightWay,
              row.pixelLine,
            ]
              .filter(Boolean)
              .join(' '),
          );
          if (!haystack.includes(term)) return false;
        }
      }
      return true;
    });
    if (!rawSearch) return filtered;
    const codePriority = (row: AgendaRow) => {
      if (
        (parsedSearch.eventCode && row.eventCode === parsedSearch.eventCode) ||
        (parsedSearch.leadCode && row.leadCode === parsedSearch.leadCode)
      ) {
        return 0;
      }
      return 1;
    };
    return [...filtered].sort(
      (left, right) => codePriority(left) - codePriority(right),
    );
  }, [
    rows,
    monthFilter,
    yearFilter,
    lineFilter,
    complexityFilter,
    toneFilter,
    debouncedSearch,
  ]);

  const hasEditableRows = useMemo(
    () => filteredRows.some((row) => row.canEditInfo),
    [filteredRows],
  );

  useEffect(() => {
    const container = tableScrollRef.current;
    if (!container) return;
    const update = () => {
      const nextScrollWidth = Math.max(container.scrollWidth, 0);
      setTableScrollWidth(nextScrollWidth);
      setNeedsHorizontalScroll(
        container.scrollWidth > container.clientWidth + 1,
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(container);
    if (container.firstElementChild) {
      observer.observe(container.firstElementChild);
    }
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [filteredRows.length, hasEditableRows, loading]);

  function handleTopScroll(value: number) {
    if (tableScrollRef.current) {
      tableScrollRef.current.scrollLeft = value;
    }
  }

  function handleTableScroll(value: number) {
    if (topScrollRef.current) {
      topScrollRef.current.scrollLeft = value;
    }
  }

  return (
    <div
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-2"
      data-agenda-page="true"
    >
      <header
        className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1"
        data-agenda-header="true"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="size-1.5 shrink-0 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.75)]" />
          <h1 className="truncate text-base leading-6 font-bold tracking-tight text-zinc-900 sm:text-lg">
            Agenda de Eventos
          </h1>
          <p className="hidden min-w-0 truncate text-[11px] leading-4 text-zinc-500 md:block">
            Eventos, reservas e bloqueios por linha do evento.
          </p>
        </div>
        <span
          data-agenda-count="true"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-zinc-200/80 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-zinc-600 shadow-2xs"
        >
          <CalendarRange className="size-3.5 text-amber-600" />
          {filteredRows.length} registro(s)
        </span>
      </header>

      {error ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 sm:flex-row sm:items-center sm:justify-between">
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
        className="sv-surface min-w-0 rounded-2xl px-2.5 py-1.5"
        data-agenda-legend="true"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          <span
            className="shrink-0 font-mono text-[9px] leading-none font-semibold tracking-[0.12em] text-[var(--sv-accent-text)] uppercase"
            title="Clique em uma cor para filtrar rapidamente a agenda"
          >
            Legenda:
          </span>
          {LEGEND_ITEMS.map((item) => (
            <button
              key={item.key}
              type="button"
              data-agenda-legend-item={item.key}
              aria-pressed={item.tone === toneFilter}
              title={item.label}
              onClick={() => {
                if (!item.tone) return;
                setToneFilter((current) =>
                  current === item.tone ? null : item.tone ?? null,
                );
              }}
              className={cn(
                'inline-flex h-6 shrink-0 items-center rounded-full border px-1.5 text-[11px] leading-none font-medium tracking-tight whitespace-nowrap transition-all focus-visible:ring-2 focus-visible:ring-amber-400/60 focus-visible:outline-none',
                item.chipClass,
                item.tone === toneFilter &&
                  'ring-2 ring-zinc-900/70 ring-offset-1',
              )}
            >
              {item.label}
            </button>
          ))}
          {toneFilter ? (
            <button
              type="button"
              data-agenda-legend-clear="true"
              className="inline-flex h-5 shrink-0 items-center rounded-full border border-zinc-200 bg-white px-1.5 text-[10px] leading-none font-semibold text-zinc-600 transition-colors hover:border-amber-300 hover:text-amber-800 focus-visible:ring-2 focus-visible:ring-amber-400/60 focus-visible:outline-none"
              onClick={() => setToneFilter(null)}
            >
              Limpar
            </button>
          ) : null}
        </div>
      </section>

      <section
        className="sv-surface min-w-0 rounded-2xl px-2.5 py-2"
        data-agenda-filters="true"
      >
        <div className="grid min-w-0 grid-cols-2 gap-2 lg:grid-cols-[minmax(200px,1fr)_136px_122px_156px_177px_auto] lg:items-center lg:gap-1">
          <div className="relative col-span-2 min-w-0 lg:col-span-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-zinc-400" />
            <Input
              id="agenda-search"
              data-agenda-search="true"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar código (E00001, L00001 ou 1), contratante, evento, local..."
              aria-label="Busca rápida na agenda"
              className="h-11 pr-9 pl-8 text-base md:h-8 md:pr-8 md:pl-8 md:text-xs"
            />
            {search ? (
              <button
                type="button"
                data-agenda-search-clear="true"
                aria-label="Limpar busca"
                title="Limpar busca"
                onClick={() => setSearch('')}
                className="absolute top-1/2 right-1 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 focus-visible:ring-2 focus-visible:ring-amber-400/60 focus-visible:outline-none md:size-6"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
          <div className="min-w-0">
            <Select
              id="agenda-month"
              value={monthFilter}
              onChange={(event) => setMonthFilter(event.target.value)}
              aria-label="Filtrar por mês"
              title="Filtrar por mês"
              className="h-11 text-base md:h-8 md:pr-8 md:pl-2 md:text-xs"
            >
              <option value="ALL">Todos os meses</option>
              {MONTH_OPTIONS.map((option) => (
                <option key={option.value} value={String(option.value)}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Select
              id="agenda-year"
              value={yearFilter}
              onChange={(event) => setYearFilter(event.target.value)}
              aria-label="Filtrar por ano"
              title="Filtrar por ano"
              className="h-11 text-base md:h-8 md:pr-8 md:pl-2 md:text-xs"
            >
              <option value="ALL">Todos os anos</option>
              {yearOptions.map((optionYear) => (
                <option key={optionYear} value={String(optionYear)}>
                  {optionYear}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Select
              id="agenda-line-filter"
              value={lineFilter}
              onChange={(event) => setLineFilter(event.target.value)}
              aria-label="Filtrar por linha do evento"
              title="Filtrar por linha do evento"
              className="h-11 text-base md:h-8 md:pr-8 md:pl-2 md:text-xs"
            >
              <option value="ALL">Linha: Todas</option>
              <option value="ONE_NICE_EXPERIENCE">
                Linha: One Nice Experience
              </option>
              <option value="PINK">Linha: Pink</option>
              <option value="CENICA">Linha: Cênica</option>
            </Select>
          </div>
          <div className="min-w-0">
            <Select
              id="agenda-complexity-filter"
              value={complexityFilter}
              onChange={(event) => setComplexityFilter(event.target.value)}
              aria-label="Filtrar por complexidade"
              title="Filtrar por complexidade"
              className="h-11 text-base md:h-8 md:pr-8 md:pl-2 md:text-xs"
            >
              <option value="ALL">Complexidade: Todas</option>
              {(options?.eventComplexities ?? [])
                .filter((item) => item.isActive)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    Complexidade: {item.name}
                  </option>
                ))}
            </Select>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-agenda-refresh="true"
            className="col-span-2 bg-white px-2.5 text-xs lg:col-span-1"
            onClick={() => void load()}
            disabled={loading}
          >
            {loading ? (
              <Loader2 className="size-3.5 animate-spin text-amber-600" />
            ) : (
              <RefreshCw className="size-3.5" />
            )}
            Atualizar
          </Button>
        </div>
      </section>

      <section
        className="sv-surface flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl"
        data-agenda-table-card="true"
      >
        {needsHorizontalScroll ? (
          <div
            ref={topScrollRef}
            data-agenda-scroll-top="true"
            className="sv-subtle-scroll h-4 w-full shrink-0 overflow-x-auto overflow-y-hidden border-b border-zinc-200/70 bg-[#faf9f6]"
            onScroll={(event) => handleTopScroll(event.currentTarget.scrollLeft)}
            aria-hidden="true"
          >
            <div
              style={{ width: Math.max(tableScrollWidth, 1), height: 1 }}
              className="pointer-events-none"
            />
          </div>
        ) : null}
        <div
          ref={tableScrollRef}
          data-agenda-table-scroll="true"
          className="w-full min-w-0 flex-1 overflow-x-auto overscroll-x-contain bg-slate-100/75"
          onScroll={(event) => handleTableScroll(event.currentTarget.scrollLeft)}
        >
          <table
            data-agenda-table="true"
            className="w-full min-w-[1320px] table-fixed border-separate border-spacing-x-0 border-spacing-y-0.5 text-left text-xs"
          >
            <colgroup>
              {TABLE_COLUMNS.map((column) => {
                const share = column.weight / TABLE_WEIGHT_TOTAL;
                const width = `calc(${(share * 100).toFixed(4)}% - ${(
                  share * ACTION_COLUMN_WIDTH
                ).toFixed(4)}px)`;
                return <col key={column.key} style={{ width }} />;
              })}
              <col style={{ width: `${ACTION_COLUMN_WIDTH}px` }} />
            </colgroup>
            <thead>
              <tr>
                {TABLE_COLUMNS.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    data-agenda-column={column.key}
                    className={cn(
                      'border-r border-r-slate-300/70 border-b-2 border-b-slate-300 bg-[#faf9f6] px-1.5 py-1.5 align-middle font-sans text-[10px] leading-3 font-bold tracking-[0.02em] break-words text-zinc-700 uppercase xl:text-[11px]',
                      column.headerClass,
                    )}
                  >
                    {column.label}
                  </th>
                ))}
                <th
                  scope="col"
                  data-agenda-column="actions"
                  className="sticky right-0 z-20 w-12 max-w-12 border-l border-r border-b-2 border-slate-300 bg-[#faf9f6] p-1 text-center align-middle font-sans text-[9px] leading-3 font-bold tracking-tight whitespace-nowrap text-zinc-700 uppercase"
                >
                  AÇÕES
                </th>
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={TABLE_COLUMNS.length + 1}
                    className="bg-white px-4 py-12 text-center text-sm text-zinc-500"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="size-4 animate-spin text-amber-600" />
                      Carregando agenda...
                    </span>
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={TABLE_COLUMNS.length + 1}
                    className="bg-white px-4 py-12 text-center text-sm leading-6 text-zinc-500"
                  >
                    Nenhum registro encontrado para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, rowIndex) => (
                  <tr
                    key={row.rowKey}
                    data-agenda-row={row.rowKey}
                    data-agenda-row-tone={row.rowTone}
                    data-agenda-source-type={row.sourceType}
                    data-agenda-line-category={row.lineCategory}
                    title={row.lineName ? `Linha ${row.lineName}` : undefined}
                    className="group"
                  >
                    <td
                      data-agenda-cell="date"
                      data-agenda-date-start={row.eventDate || ''}
                      title={formatAgendaDateTitle(row)}
                      className={cn(
                        rowCellClasses(row, rowIndex),
                        'px-1.5 py-1.5 align-top whitespace-nowrap',
                      )}
                    >
                      <span
                        data-agenda-date-pill="true"
                        className={cn(
                          'inline-flex items-center rounded-lg border px-2 py-1 text-sm leading-none font-bold tracking-tight whitespace-nowrap tabular-nums shadow-2xs',
                          datePillClass(row),
                        )}
                      >
                        {formatAgendaStartDate(row)}
                      </span>
                    </td>
                    <td
                      data-agenda-cell="statusStages"
                      data-agenda-status-stages="true"
                      data-agenda-status-label={agendaStatusLabel(row)}
                      className={cn(
                        rowCellClasses(row, rowIndex),
                        'min-w-0 px-1.5 py-1.5 align-top',
                      )}
                    >
                      {row.sourceType === 'SCHEDULE_BLOCK' ? (
                        <span
                          data-agenda-blocked-badge="true"
                          className="inline-flex max-w-full items-center gap-1 rounded-full border border-white/70 bg-white/95 px-2 py-0.5 text-[10px] leading-3 font-bold whitespace-nowrap text-blue-950 shadow-2xs"
                        >
                          <Lock className="size-2.5 shrink-0" aria-hidden="true" />
                          Agenda bloqueada
                        </span>
                      ) : (
                        <div className="min-w-0 space-y-1">
                          <span
                            data-agenda-status-badge="true"
                            data-agenda-status-code={
                              row.eventStatus ??
                              (row.sourceType === 'LEAD' ? 'LEAD' : '')
                            }
                            className={cn(
                              'inline-flex max-w-full items-center rounded-full border px-2 py-0.5 text-[10px] leading-3 font-bold break-words shadow-2xs',
                              agendaStatusBadgeClass(row),
                            )}
                          >
                            {agendaStatusLabel(row)}
                          </span>
                          {row.sourceType === 'EVENT' ? (
                            row.stages.length > 0 ? (
                              <ul
                                data-agenda-stages="true"
                                className="flex min-w-0 flex-col items-start gap-1"
                              >
                                {row.stages.map((stage) => (
                                  <li
                                    key={stage.phase}
                                    data-agenda-stage={stage.phase}
                                    data-agenda-stage-status={stage.status}
                                    title={stageTooltip(stage)}
                                    className={cn(
                                      'inline-flex w-fit max-w-full items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] leading-3 font-semibold whitespace-nowrap shadow-2xs',
                                      STAGE_CHIP_CLASS[stage.status],
                                    )}
                                  >
                                    <span
                                      className={cn(
                                        'size-1.5 shrink-0 rounded-full',
                                        STAGE_DOT_CLASS[stage.status],
                                      )}
                                      aria-hidden="true"
                                    />
                                    <span>
                                      {stage.label}
                                      {stage.daysCount > 1
                                        ? ` (${stage.completedDaysCount}/${stage.daysCount})`
                                        : ''}
                                    </span>
                                    <span className="shrink-0 opacity-80">
                                      · {STAGE_STATUS_LABELS[stage.status]}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <span
                                data-agenda-no-stages="true"
                                className="inline-flex rounded bg-white/85 px-1.5 py-0.5 text-[10px] leading-3 font-medium text-zinc-600"
                              >
                                Sem etapas
                              </span>
                            )
                          ) : null}
                        </div>
                      )}
                    </td>
                    <td className={cn(rowCellClasses(row, rowIndex), 'px-1.5 py-1.5 align-top')}>
                      {row.complexityName ? (
                        <span
                          data-agenda-complexity={row.complexityName}
                          className={cn(
                            'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap shadow-2xs',
                            complexityBadgeClass(row.complexityName),
                          )}
                        >
                          {row.complexityName}
                        </span>
                      ) : (
                        <span className="opacity-70">—</span>
                      )}
                    </td>
                    <td className={cn(rowCellClasses(row, rowIndex), 'px-1.5 py-1.5 align-top font-semibold')}>
                      {cellText(row.contractorName)}
                    </td>
                    <td className={cn(rowCellClasses(row, rowIndex), 'px-1.5 py-1.5 align-top')}>
                      {cellText(row.agencyName)}
                    </td>
                    <td className={cn(rowCellClasses(row, rowIndex), 'px-1.5 py-1.5 align-top font-semibold')}>
                      <div className="flex min-w-0 flex-col gap-0.5">
                        {row.eventCode || row.leadCode ? (
                          <span
                            data-agenda-code={row.eventCode ?? row.leadCode ?? ''}
                            className="sv-stencil text-[10px] font-bold tracking-wide opacity-80"
                          >
                            {row.eventCode ?? row.leadCode}
                          </span>
                        ) : null}
                        <span>{cellText(row.eventName)}</span>
                      </div>
                    </td>
                    <td className={cn(rowCellClasses(row, rowIndex), 'px-1.5 py-1.5 align-top')}>
                      {cellText(row.venueName)}
                    </td>
                    <td className={cn(rowCellClasses(row, rowIndex), 'px-1.5 py-1.5 align-top')}>
                      {cellText(row.producerName)}
                    </td>
                    <td className={cn(rowCellClasses(row, rowIndex), 'px-1.5 py-1.5 align-top')}>
                      {cellText(row.coordinatorName)}
                    </td>
                    <HighlightBlocksCell
                      row={row}
                      rowIndex={rowIndex}
                      kind="critical"
                      cellKey="criticalEquipment"
                      items={criticalEquipmentBlocks(row)}
                    />
                    <HighlightBlocksCell
                      row={row}
                      rowIndex={rowIndex}
                      kind="artist"
                      cellKey="artists"
                      items={artistBlocks(row)}
                    />
                    <td
                      className={cn(
                        rowCellClasses(row, rowIndex),
                        'sticky right-0 z-10 w-12 max-w-12 px-0.5 py-1 text-center align-middle shadow-[-8px_0_12px_-12px_rgba(0,0,0,0.35)]',
                      )}
                    >
                      {row.canEditInfo &&
                      (row.sourceType === 'EVENT' ||
                        row.sourceType === 'LEAD') ? (
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          data-agenda-edit-button={row.rowKey}
                          data-agenda-edit-source={row.sourceType}
                          aria-label="Editar informações do evento"
                          title="Editar informações do evento"
                          className="size-8 h-8 min-h-8 min-w-8 w-8 rounded-xl border-zinc-300/90 bg-white p-0 text-zinc-900 shadow-2xs hover:border-amber-300 hover:bg-amber-50 md:size-8 md:h-8 md:w-8 md:min-h-8 md:min-w-8"
                          onClick={() =>
                            setEditTarget({
                              sourceType: row.sourceType as 'EVENT' | 'LEAD',
                              sourceId:
                                row.sourceType === 'EVENT'
                                  ? (row.eventId ?? row.sourceId)
                                  : (row.leadId ?? row.sourceId),
                              rowKey: row.rowKey,
                            })
                          }
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                      ) : (
                        <span className="text-[10px] opacity-70">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-zinc-200/80 bg-[#faf9f6] px-3 py-1.5 text-[11px] leading-4 text-zinc-500">
          <span>
            {hasEditableRows
              ? 'Use a coluna AÇÕES para editar os itens disponíveis para o seu perfil.'
              : 'Você não possui itens editáveis nesta visão.'}
          </span>
          {loading ? (
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="size-3.5 animate-spin text-amber-600" />
              Sincronizando...
            </span>
          ) : null}
        </div>
      </section>

      <AgendaEditDialog
        open={Boolean(editTarget)}
        target={editTarget}
        options={options}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setEditTarget(null);
        }}
        onSaved={() => {
          void load(true);
        }}
      />
    </div>
  );
}

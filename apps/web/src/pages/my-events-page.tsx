import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MyEventsResponse } from '@portalone/shared';
import { ChevronRight, Loader2, RefreshCw } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { MyEventEarningsDialog } from '@/components/events/my-event-earnings-dialog';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatCurrencyCents, getErrorMessage } from '@/lib/format';
import { getMyEvents } from '@/lib/resources';
import { useRealtimeSubscription } from '@/lib/realtime';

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

function formatDateBrFromIsoDate(value: string): string {
  const [year, month, day] = value.split('-');
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}

function formatBrlCents(value: number): string {
  // Normaliza o espaço não separável do Intl para um espaço comum.
  return formatCurrencyCents(value).replace(/\u00a0/g, ' ');
}

export function MyEventsPage() {
  const [currentYear] = useState(() => new Date().getFullYear());
  const [currentMonth] = useState(() => new Date().getMonth() + 1);
  const [year, setYear] = useState(currentYear);
  const [month, setMonth] = useState<number | null>(currentMonth);
  const [result, setResult] = useState<MyEventsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const requestSequence = useRef(0);

  const load = useCallback(
    async (options: { silent?: boolean } = {}) => {
      const sequence = ++requestSequence.current;
      if (!options.silent) {
        setLoading(true);
      }
      setError(null);

      try {
        const response = await getMyEvents({
          year,
          month: month ?? undefined,
        });
        if (sequence !== requestSequence.current) return;
        setResult(response);
      } catch (caughtError) {
        if (sequence !== requestSequence.current) return;
        setError(getErrorMessage(caughtError));
      } finally {
        if (sequence === requestSequence.current) {
          setLoading(false);
        }
      }
    },
    [year, month],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useRealtimeSubscription({
    domains: ['my_events'],
    onEvent: () => {
      void load({ silent: true });
    },
  });

  const yearOptions = useMemo(() => {
    const years = new Set<number>(result?.availableYears ?? []);
    years.add(currentYear);
    years.add(year);
    return [...years].sort((left, right) => right - left);
  }, [result?.availableYears, currentYear, year]);

  const items = result?.items ?? [];
  const summary = result?.summary ?? { eventsCount: 0, totalEarnedCents: 0 };
  const isInitialLoading = loading && result === null;
  const selectedEvent =
    items.find((item) => item.eventId === selectedEventId) ?? null;

  function openEventDetails(eventId: string) {
    setSelectedEventId(eventId);
  }

  function closeEventDetails() {
    setSelectedEventId(null);
  }

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        eyebrow="MINHA AGENDA"
        title="Meus Eventos"
        description="Eventos em que você atuou e o valor total ganho no período."
        actions={
          loading && result ? (
            <span className="inline-flex items-center gap-2 text-xs font-medium text-zinc-500">
              <Loader2 className="size-4 animate-spin text-amber-600" />
              Atualizando...
            </span>
          ) : null
        }
      />

      {error ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 sm:flex-row sm:items-center sm:justify-between">
          <span>{error}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 border-rose-200 bg-white/80"
            onClick={() => void load()}
          >
            <RefreshCw className="size-4" />
            Tentar novamente
          </Button>
        </div>
      ) : null}

      <section className="sv-glass-bar rounded-3xl p-4">
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <div className="min-w-0 space-y-1.5">
            <label
              htmlFor="my-events-month"
              className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase"
            >
              Mês
            </label>
            <Select
              id="my-events-month"
              value={month === null ? 'all' : String(month)}
              onChange={(event) => {
                const value = event.target.value;
                setMonth(value === 'all' ? null : Number(value));
              }}
              aria-label="Filtrar por mês"
            >
              <option value="all">Todos os meses</option>
              {MONTH_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="min-w-0 space-y-1.5">
            <label
              htmlFor="my-events-year"
              className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase"
            >
              Ano
            </label>
            <Select
              id="my-events-year"
              value={String(year)}
              onChange={(event) => setYear(Number(event.target.value))}
              aria-label="Filtrar por ano"
            >
              {yearOptions.map((optionYear) => (
                <option key={optionYear} value={optionYear}>
                  {optionYear}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </section>

      {/* Desktop: tabela com linhas clicáveis. */}
      <section
        className="sv-surface hidden min-w-0 overflow-hidden rounded-3xl md:block"
        aria-busy={loading}
      >
        <Table className="table-fixed text-xs sm:text-sm">
          <TableHeader>
            <TableRow>
              <TableHead className="w-[31%] px-2 py-3 text-[10px] leading-tight tracking-normal whitespace-normal normal-case sm:w-[24%] sm:px-4 sm:text-xs">
                Data do evento
              </TableHead>
              <TableHead className="px-2 py-3 text-[10px] leading-tight tracking-normal whitespace-normal normal-case sm:px-4 sm:text-xs">
                Nome do evento
              </TableHead>
              <TableHead className="w-[32%] px-2 py-3 text-right text-[10px] leading-tight tracking-normal whitespace-normal normal-case sm:w-[24%] sm:px-4 sm:text-xs">
                Valor total ganho
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isInitialLoading ? (
              <TableRow>
                <TableCell
                  colSpan={3}
                  className="px-4 py-10 text-center text-sm text-zinc-500"
                >
                  <span className="inline-flex items-center justify-center gap-2">
                    <Loader2 className="size-4 animate-spin text-amber-600" />
                    Carregando eventos...
                  </span>
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={3}
                  className="px-4 py-10 text-center text-sm leading-6 text-zinc-500"
                >
                  Nenhum evento encontrado para este período.
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => (
                <TableRow
                  key={item.eventId}
                  data-my-event-row={item.eventId}
                  role="button"
                  tabIndex={0}
                  aria-haspopup="dialog"
                  aria-label={`Abrir detalhamento de ganhos do evento ${item.eventName}`}
                  onClick={() => openEventDetails(item.eventId)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      openEventDetails(item.eventId);
                    }
                  }}
                  className="group cursor-pointer transition-colors hover:bg-amber-50/55 focus-visible:bg-amber-50/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-400/60 focus-visible:outline-none"
                >
                  <TableCell className="px-2 py-3 whitespace-nowrap tabular-nums sm:px-4">
                    {formatDateBrFromIsoDate(item.eventDate)}
                  </TableCell>
                  <TableCell className="px-2 py-3 font-medium break-words text-zinc-900 sm:px-4">
                    {item.eventName}
                  </TableCell>
                  <TableCell className="px-2 py-3 text-right font-semibold whitespace-nowrap tabular-nums text-zinc-900 sm:px-4">
                    <span className="inline-flex items-center justify-end gap-1.5">
                      <span className="tabular-nums">
                        {formatBrlCents(item.totalEarnedCents)}
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-amber-600" />
                    </span>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={2} className="px-2 py-3 sm:px-4">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-xs font-normal text-zinc-500">
                    {summary.eventsCount}{' '}
                    {summary.eventsCount === 1 ? 'evento' : 'eventos'}
                  </span>
                  <span className="font-semibold text-zinc-800">
                    Total no período
                  </span>
                </span>
              </TableCell>
              <TableCell className="px-2 py-3 text-right font-bold whitespace-nowrap tabular-nums text-zinc-900 sm:px-4">
                {formatBrlCents(summary.totalEarnedCents)}
              </TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </section>

      {/* Mobile: cards clicáveis com a mesma informação e rodapé do período. */}
      <section className="min-w-0 space-y-2.5 md:hidden" aria-busy={loading}>
        {isInitialLoading ? (
          <div className="sv-surface flex min-h-40 items-center justify-center gap-2 rounded-3xl text-sm text-zinc-500">
            <Loader2 className="size-4 animate-spin text-amber-600" />
            Carregando eventos...
          </div>
        ) : items.length === 0 ? (
          <div className="sv-surface rounded-3xl px-4 py-10 text-center text-sm leading-6 text-zinc-500">
            Nenhum evento encontrado para este período.
          </div>
        ) : (
          <div className="space-y-2.5">
            {items.map((item) => (
              <button
                key={item.eventId}
                type="button"
                data-my-event-card={item.eventId}
                aria-haspopup="dialog"
                aria-label={`Abrir detalhamento de ganhos do evento ${item.eventName}`}
                onClick={() => openEventDetails(item.eventId)}
                className="sv-surface-interactive group flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-2xl p-4 text-left hover:border-amber-200/90 hover:bg-amber-50/30 focus-visible:border-amber-400 focus-visible:ring-2 focus-visible:ring-amber-400/40 focus-visible:outline-none"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[11px] font-semibold tabular-nums text-zinc-500">
                    {formatDateBrFromIsoDate(item.eventDate)}
                  </p>
                  <p className="text-sm font-semibold break-words text-zinc-900">
                    {item.eventName}
                  </p>
                  <p className="text-base font-bold tabular-nums text-zinc-900">
                    {formatBrlCents(item.totalEarnedCents)}
                  </p>
                </div>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-zinc-200/90 bg-[#faf9f6] text-zinc-400 transition-colors group-hover:border-amber-200 group-hover:bg-amber-50 group-hover:text-amber-700">
                  <ChevronRight className="size-4" />
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="sv-surface rounded-2xl px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-xs normal-case text-zinc-500">
                {summary.eventsCount}{' '}
                {summary.eventsCount === 1 ? 'evento' : 'eventos'}
              </span>
              <span className="text-sm font-semibold normal-case text-zinc-800">
                Total no período
              </span>
            </span>
            <span className="text-sm font-bold tabular-nums text-zinc-900">
              {formatBrlCents(summary.totalEarnedCents)}
            </span>
          </div>
        </div>
      </section>

      <MyEventEarningsDialog
        event={selectedEvent}
        onClose={closeEventDetails}
      />
    </div>
  );
}

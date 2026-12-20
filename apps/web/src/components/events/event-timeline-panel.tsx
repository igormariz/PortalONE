import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Clock3,
  History,
  Loader2,
  RefreshCw,
  UserRound,
} from 'lucide-react';
import {
  EVENT_STATUS_LOG_CATEGORY_LABELS,
  type EventStatusLog,
  type EventStatusLogCategory,
} from '@portalone/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import { getEventStatusLogs } from '@/lib/resources';
import { cn } from '@/lib/utils';

const CATEGORY_STYLES: Record<EventStatusLogCategory, string> = {
  EQUIPMENT_LIST: 'border-amber-300/90 bg-amber-50 text-amber-950',
  WAREHOUSE: 'border-violet-300/90 bg-violet-50 text-violet-900',
  FIELD_STATUS: 'border-purple-300/90 bg-purple-50 text-purple-900',
  SYSTEM: 'border-zinc-300/90 bg-zinc-100 text-zinc-700',
};

const PREVIEW_LIMIT = 5;

function formatShortDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
    .format(date)
    .replace(',', '');
}

export function EventTimelinePanel({
  eventId,
  refreshKey = 0,
  className,
  providedLogs,
  onRefresh,
}: {
  eventId: string;
  refreshKey?: number | string;
  className?: string;
  providedLogs?: EventStatusLog[];
  onRefresh?: () => void;
}) {
  const [logs, setLogs] = useState<EventStatusLog[]>(providedLogs ?? []);
  const [loading, setLoading] = useState(!providedLogs);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (providedLogs) {
      setLogs(providedLogs);
      setLoading(false);
      setError(null);
      return;
    }
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const response = await getEventStatusLogs(eventId);
      setLogs(response.items ?? response.logs ?? []);
    } catch (caught) {
      if (!silent) setError(getErrorMessage(caught));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [eventId, providedLogs]);

  useEffect(() => {
    if (providedLogs) {
      setLogs(providedLogs);
      setLoading(false);
      setError(null);
      return;
    }
    void load();
  }, [load, providedLogs]);

  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  const refreshMountedRef = useRef(false);
  useEffect(() => {
    if (!refreshMountedRef.current) {
      refreshMountedRef.current = true;
      return;
    }
    if (providedLogs) return;
    void loadRef.current(true);
  }, [refreshKey, providedLogs]);

  const visibleLogs = useMemo(
    () => (expanded ? logs : logs.slice(0, PREVIEW_LIMIT)),
    [logs, expanded],
  );

  return (
    <section
      data-event-timeline="true"
      className={cn(
        'sv-surface min-w-0 space-y-3 rounded-3xl p-4 sm:p-5',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="sv-eyebrow flex items-center gap-1.5">
            <History className="size-3.5 text-amber-600" />
            TIMELINE DE STATUS DO EVENTO
          </p>
          <h2 className="mt-0.5 text-base font-bold text-zinc-900 sm:text-lg">
            Histórico de status
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Registros da Logística, do Armazém, do status de campo e das
            transições automáticas.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full"
          onClick={() => {
            if (providedLogs) {
              onRefresh?.();
            } else {
              void load();
            }
          }}
          disabled={loading}
        >
          <RefreshCw
            className={cn('size-3.5', loading && 'animate-spin')}
          />
          Atualizar
        </Button>
      </div>

      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800">
          <span className="flex min-w-0 items-center gap-1.5">
            <AlertTriangle className="size-3.5 shrink-0" />
            <span className="break-words">{error}</span>
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full border-rose-200 bg-white"
            onClick={() => void load()}
          >
            Tentar novamente
          </Button>
        </div>
      ) : null}

      {loading && logs.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-zinc-500">
          <Loader2 className="size-4 animate-spin text-amber-600" />
          Carregando histórico de status...
        </div>
      ) : logs.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] px-4 py-6 text-center text-xs text-zinc-500">
          Nenhum registro de status para este evento ainda.
        </p>
      ) : (
        <div className="space-y-2.5">
          {visibleLogs.map((log) => (
            <article
              key={log.id}
              data-status-log-entry="true"
              data-status-log-category={log.category}
              data-status-log-code={log.statusCode}
              className="min-w-0 rounded-2xl border border-zinc-200/85 bg-white p-3 shadow-2xs sm:p-3.5"
            >
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                        CATEGORY_STYLES[log.category],
                      )}
                    >
                      {EVENT_STATUS_LOG_CATEGORY_LABELS[log.category]}
                    </span>
                    {log.listLabel ? (
                      <Badge variant="outline" className="sv-stencil text-[10px]">
                        {log.listLabel}
                      </Badge>
                    ) : null}
                    {log.isManualDatetime ? (
                      <Badge variant="warning" className="text-[10px]">
                        Horário manual
                      </Badge>
                    ) : null}
                    <span className="sv-stencil truncate text-[10px] font-semibold text-zinc-400">
                      {log.statusCode}
                    </span>
                  </div>
                  <h3 className="break-words text-sm font-bold text-zinc-900">
                    {log.title}
                  </h3>
                  {log.description ? (
                    <p className="break-words text-xs leading-5 text-zinc-600">
                      {log.description}
                    </p>
                  ) : null}
                  {log.isManualDatetime ? (
                    <p
                      data-manual-datetime-info="true"
                      className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-amber-200/90 bg-amber-50/80 px-2 py-1 text-[11px] leading-4 font-semibold text-amber-950"
                    >
                      <CalendarClock className="size-3 shrink-0 text-amber-600" />
                      <span>
                        {`Informado: ${formatShortDateTime(log.occurredAt)} · Registrado: ${formatShortDateTime(log.recordedAt)}`}
                      </span>
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1 text-[11px] text-zinc-500">
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <Clock3 className="size-3 text-amber-600" />
                    {formatDateTime(log.occurredAt)}
                  </span>
                  {!log.isManualDatetime && log.occurredAt !== log.recordedAt ? (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap text-[10px] text-zinc-400">
                      <CalendarClock className="size-3" />
                      Registrado {formatDateTime(log.recordedAt)}
                    </span>
                  ) : null}
                  {log.recordedBy ? (
                    <span className="inline-flex max-w-44 items-center gap-1 truncate">
                      <UserRound className="size-3 shrink-0 text-amber-600" />
                      <span className="truncate">{log.recordedBy.name}</span>
                    </span>
                  ) : null}
                </div>
              </div>
            </article>
          ))}

          {logs.length > PREVIEW_LIMIT ? (
            <div className="flex justify-center pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={() => setExpanded((current) => !current)}
                aria-expanded={expanded}
              >
                {expanded ? (
                  <ChevronUp className="size-3.5" />
                ) : (
                  <ChevronDown className="size-3.5" />
                )}
                {expanded
                  ? 'Mostrar menos'
                  : `Ver histórico completo (${logs.length})`}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

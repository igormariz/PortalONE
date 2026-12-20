import type { EventTeamAgendaWarning, EventTeamStageType } from '@portalone/shared';
import { cn } from '@/lib/utils';

export type CoordinatorStageTheme = {
  frame: string;
  header: string;
  body: string;
  icon: string;
  count: string;
  footer: string;
};

export const COORDINATOR_STAGE_THEME: Record<
  EventTeamStageType,
  CoordinatorStageTheme
> = {
  MONTAGEM: {
    frame: 'border-amber-300/90 border-l-4 border-l-amber-500',
    header: 'bg-amber-100/75 border-b border-amber-200/80',
    body: 'bg-amber-50/40',
    icon: 'border-amber-200/80 bg-amber-100/80 text-amber-800',
    count: 'border-amber-200/80 bg-white/75 text-amber-900',
    footer: 'border-amber-200/70 bg-amber-100/35 text-amber-900/75',
  },
  EXECUCAO: {
    frame: 'border-blue-300/90 border-l-4 border-l-blue-500',
    header: 'bg-blue-100/75 border-b border-blue-200/80',
    body: 'bg-blue-50/40',
    icon: 'border-blue-200/80 bg-blue-100/80 text-blue-800',
    count: 'border-blue-200/80 bg-white/75 text-blue-900',
    footer: 'border-blue-200/70 bg-blue-100/35 text-blue-900/75',
  },
  DESMONTAGEM: {
    frame: 'border-violet-300/90 border-l-4 border-l-violet-500',
    header: 'bg-violet-100/75 border-b border-violet-200/80',
    body: 'bg-violet-50/40',
    icon: 'border-violet-200/80 bg-violet-100/80 text-violet-800',
    count: 'border-violet-200/80 bg-white/75 text-violet-900',
    footer: 'border-violet-200/70 bg-violet-100/35 text-violet-900/75',
  },
};

export const WARNING_TAG_CLASS: Record<string, string> = {
  IN_TRAVEL: 'border-amber-300/80 bg-amber-50 text-amber-900',
  RECENT_SHIFT_UNDER_12H: 'border-rose-200 bg-rose-50 text-rose-700',
  WORKED_PREVIOUS_DAY: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  SAME_DAY_EXECUTION_OR_DISMANTLING: 'border-rose-200 bg-rose-50 text-rose-700',
  SAME_DAY_OTHER_EVENT: 'border-rose-200 bg-rose-50 text-rose-700',
};

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function formatDateBr(workDate: string): string {
  const [year, month, day] = workDate.split('-');
  return year && month && day ? `${day}/${month}/${year}` : workDate;
}

export function formatWeekdayDate(isoDateTime: string): string {
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return 'Data inválida';
  const weekday = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
  }).format(date);
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${formatDateBr(
    isoDateLocal(date),
  )}`;
}

export function formatDateTimePlain(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
    .format(date)
    .replace(',', '');
}

export function isoDateLocal(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function currentTimeLocal(date: Date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(
    date.getMinutes(),
  ).padStart(2, '0')}`;
}

export function maskTimeInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

export function parseTimeInput(
  value: string,
): { ok: true; value: string | null } | { ok: false } {
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: null };
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed)) {
    return { ok: true, value: trimmed };
  }
  return { ok: false };
}

export function AgendaWarningTags({
  warnings,
  className,
}: {
  warnings: EventTeamAgendaWarning[];
  className?: string;
}) {
  if (warnings.length === 0) return null;

  return (
    <span
      data-agenda-warnings="true"
      className={cn(
        'inline-flex min-w-0 max-w-full flex-wrap items-center gap-1',
        className,
      )}
    >
      {warnings.map((warning) => (
        <span
          key={`${warning.code}-${warning.label}-${warning.details}`}
          data-agenda-warning={warning.code}
          data-agenda-warning-label={warning.label}
          title={warning.details}
          className={cn(
            'inline-flex max-w-full items-center rounded-full border px-1.5 py-0.5 text-[10px] leading-3 font-semibold',
            WARNING_TAG_CLASS[warning.code] ??
              'border-zinc-200 bg-zinc-50 text-zinc-700',
          )}
        >
          {warning.label}
        </span>
      ))}
    </span>
  );
}

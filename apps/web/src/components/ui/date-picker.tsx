import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { useFocusScopeBranch } from '@radix-ui/react-focus-scope';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './button';
import { cn } from '@/lib/utils';

type PickerMode = 'date' | 'datetime';

type DateParts = {
  year: number;
  month: number;
  day: number;
};

type TimeParts = {
  hour: number;
  minute: number;
};

type DatePickerBaseProps = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  required?: boolean;
  allowClear?: boolean;
  className?: string;
  'aria-label'?: string;
};

export type DatePickerProps = DatePickerBaseProps;
export type DateTimePickerProps = DatePickerBaseProps;

type Position = {
  left: number;
  top?: number;
  bottom?: number;
  width: number;
  maxHeight: number;
  mobile: boolean;
};

const MONTHS = [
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

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function isValidDateParts(value: DateParts): boolean {
  const date = new Date(value.year, value.month - 1, value.day);
  return (
    date.getFullYear() === value.year &&
    date.getMonth() === value.month - 1 &&
    date.getDate() === value.day
  );
}

function parseDateValue(value: string): DateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;

  const parsed = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
  return isValidDateParts(parsed) ? parsed : null;
}

function parseDateTimeValue(
  value: string,
): { date: DateParts; time: TimeParts } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!match) return null;

  const date = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
  const time = {
    hour: Number(match[4]),
    minute: Number(match[5]),
  };

  if (
    !isValidDateParts(date) ||
    time.hour < 0 ||
    time.hour > 23 ||
    time.minute < 0 ||
    time.minute > 59
  ) {
    return null;
  }

  return { date, time };
}

function dateToValue(date: DateParts): string {
  return `${date.year}-${pad(date.month)}-${pad(date.day)}`;
}

function dateTimeToValue(date: DateParts, time: TimeParts): string {
  return `${dateToValue(date)}T${pad(time.hour)}:${pad(time.minute)}`;
}

function datePartsFromDate(date: Date): DateParts {
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  };
}

function timePartsFromDate(date: Date): TimeParts {
  return { hour: date.getHours(), minute: date.getMinutes() };
}

function formatDateValue(value: string): string {
  const date = parseDateValue(value);
  if (!date) return value;
  return `${pad(date.day)}/${pad(date.month)}/${date.year}`;
}

function formatDateTimeValue(value: string): string {
  const parsed = parseDateTimeValue(value);
  if (!parsed) return value;
  return `${pad(parsed.date.day)}/${pad(parsed.date.month)}/${
    parsed.date.year
  } ${pad(parsed.time.hour)}:${pad(parsed.time.minute)}`;
}

function sameDate(left: DateParts | null, right: DateParts | null): boolean {
  return Boolean(
    left &&
      right &&
      left.year === right.year &&
      left.month === right.month &&
      left.day === right.day,
  );
}

function monthCells(year: number, month: number) {
  const first = new Date(year, month - 1, 1);
  const offset = first.getDay();
  const start = new Date(year, month - 1, 1 - offset);

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(
      start.getFullYear(),
      start.getMonth(),
      start.getDate() + index,
    );
    return {
      date: datePartsFromDate(date),
      inMonth: date.getFullYear() === year && date.getMonth() === month - 1,
    };
  });
}

function TimeColumn({
  title,
  values,
  selected,
  onSelect,
  listRef,
  dataAttribute,
}: {
  title: string;
  values: number[];
  selected: number;
  onSelect: (value: number) => void;
  listRef: RefObject<HTMLDivElement | null>;
  dataAttribute: 'data-time-hour' | 'data-time-minute';
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </span>
      <div
        ref={listRef}
        className="max-h-32 w-full overflow-y-auto overscroll-contain rounded-lg border border-border/70 bg-background p-1 sm:max-h-56"
      >
        {values.map((value) => {
          const active = value === selected;
          return (
            <button
              key={value}
              type="button"
              {...{ [dataAttribute]: value }}
              aria-label={`${value} ${title.toLowerCase()}`}
              aria-pressed={active}
              onClick={() => onSelect(value)}
              className={cn(
                'flex h-8 w-full items-center justify-center rounded-md text-xs tabular-nums transition-colors',
                active
                  ? 'bg-primary font-semibold text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {pad(value)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const DatePickerBase = forwardRef<HTMLButtonElement, DatePickerBaseProps & {
  mode: PickerMode;
}>(function DatePickerBase(
  {
    id,
    value,
    onChange,
    placeholder,
    disabled = false,
    invalid = false,
    required = false,
    allowClear = true,
    className,
    'aria-label': ariaLabel,
    mode,
  },
  ref,
) {
  const generatedId = useId();
  const triggerId = id ?? `${mode}-picker-${generatedId}`;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const portalRef = useRef<HTMLDivElement | null>(null);
  const [portalNode, setPortalNode] = useState<HTMLDivElement | null>(null);
  const setPortalRef = useCallback((node: HTMLDivElement | null) => {
    portalRef.current = node;
    setPortalNode(node);
  }, []);
  useFocusScopeBranch(portalNode);

  const hourListRef = useRef<HTMLDivElement | null>(null);
  const minuteListRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<Position | null>(null);
  const [draftDate, setDraftDate] = useState<DateParts | null>(null);
  const [draftHour, setDraftHour] = useState(0);
  const [draftMinute, setDraftMinute] = useState(0);
  const [viewYear, setViewYear] = useState(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => new Date().getMonth() + 1);

  useImperativeHandle(
    ref,
    () => triggerRef.current as HTMLButtonElement,
    [],
  );

  const today = useMemo(() => datePartsFromDate(new Date()), []);
  const displayValue = useMemo(
    () =>
      value
        ? mode === 'date'
          ? formatDateValue(value)
          : formatDateTimeValue(value)
        : '',
    [mode, value],
  );

  const yearOptions = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const start = Math.min(1900, viewYear);
    const end = Math.max(currentYear + 30, viewYear);
    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
  }, [viewYear]);

  const cells = useMemo(
    () => monthCells(viewYear, viewMonth),
    [viewMonth, viewYear],
  );

  function resetDraftFromValue() {
    const now = new Date();
    if (mode === 'date') {
      const parsed = parseDateValue(value);
      setDraftDate(parsed);
      setDraftHour(timePartsFromDate(now).hour);
      setDraftMinute(timePartsFromDate(now).minute);
      setViewYear(parsed?.year ?? now.getFullYear());
      setViewMonth(parsed?.month ?? now.getMonth() + 1);
      return;
    }

    const parsed = parseDateTimeValue(value);
    const time = parsed?.time ?? timePartsFromDate(now);
    setDraftDate(parsed?.date ?? null);
    setDraftHour(time.hour);
    setDraftMinute(time.minute);
    setViewYear(parsed?.date.year ?? now.getFullYear());
    setViewMonth(parsed?.date.month ?? now.getMonth() + 1);
  }

  function closeAndRestoreFocus() {
    setOpen(false);
    window.setTimeout(() => triggerRef.current?.focus(), 0);
  }

  function cancelDraft() {
    setOpen(false);
    window.setTimeout(() => triggerRef.current?.focus(), 0);
  }

  function confirmDraft() {
    const nextValue =
      mode === 'date'
        ? draftDate
          ? dateToValue(draftDate)
          : ''
        : draftDate
          ? dateTimeToValue(draftDate, {
              hour: draftHour,
              minute: draftMinute,
            })
          : '';

    onChange(nextValue);
    closeAndRestoreFocus();
  }

  function chooseToday() {
    const now = new Date();
    setDraftDate(datePartsFromDate(now));
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth() + 1);
    if (mode === 'datetime') {
      const time = timePartsFromDate(now);
      setDraftHour(time.hour);
      setDraftMinute(time.minute);
    }
  }

  function chooseDay(day: DateParts) {
    setDraftDate(day);
    setViewYear(day.year);
    setViewMonth(day.month);
  }

  function changeViewMonth(delta: number) {
    const next = new Date(viewYear, viewMonth - 1 + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth() + 1);
  }

  function updatePosition() {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const rect = trigger.getBoundingClientRect();
    const mobile = viewportWidth < 640;
    const desiredWidth =
      mode === 'datetime' ? (mobile ? viewportWidth - 24 : 470) : 340;
    const width = Math.max(
      240,
      Math.min(desiredWidth, viewportWidth - 16),
    );
    const left = mobile
      ? Math.max(8, (viewportWidth - width) / 2)
      : Math.max(8, Math.min(rect.left, viewportWidth - width - 8));
    const desiredMaxHeight = Math.min(
      mobile ? viewportHeight * 0.85 : 560,
      viewportHeight - 16,
    );
    const estimatedHeight =
      mode === 'datetime' ? (mobile ? 640 : 390) : mobile ? 480 : 420;
    const spaceBelow = viewportHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const usableBelow = viewportHeight - rect.bottom - 14;
    const usableAbove = rect.top - 14;

    let top: number | undefined;
    let bottom: number | undefined;
    let maxHeight = desiredMaxHeight;

    if (mobile) {
      if (spaceBelow >= Math.min(estimatedHeight, desiredMaxHeight)) {
        top = rect.bottom + 6;
        maxHeight = Math.min(desiredMaxHeight, Math.max(120, usableBelow));
      } else if (spaceAbove >= Math.min(estimatedHeight, desiredMaxHeight)) {
        bottom = viewportHeight - rect.top + 6;
        maxHeight = Math.min(desiredMaxHeight, Math.max(120, usableAbove));
      } else {
        maxHeight = desiredMaxHeight;
        top = Math.max(8, (viewportHeight - maxHeight) / 2);
      }
    } else if (
      spaceBelow >= Math.min(estimatedHeight, desiredMaxHeight) ||
      (spaceBelow >= spaceAbove && usableBelow >= 180)
    ) {
      top = rect.bottom + 6;
      maxHeight = Math.min(desiredMaxHeight, Math.max(120, usableBelow));
    } else if (usableAbove >= 180) {
      bottom = viewportHeight - rect.top + 6;
      maxHeight = Math.min(desiredMaxHeight, Math.max(120, usableAbove));
    } else {
      top = 8;
      maxHeight = viewportHeight - 16;
    }

    setPosition({ left, top, bottom, width, maxHeight, mobile });
  }

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }

    updatePosition();
    const handle = () => updatePosition();
    window.addEventListener('resize', handle);
    window.addEventListener('scroll', handle, true);
    return () => {
      window.removeEventListener('resize', handle);
      window.removeEventListener('scroll', handle, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode]);

  useLayoutEffect(() => {
    if (!open) return;
    document.body.setAttribute('data-date-picker-open', 'true');
    return () => {
      // Keep the marker until the current pointer event finishes so a modal's
      // interact-outside handler can see that only the calendar should close.
      window.setTimeout(() => {
        if (!document.querySelector('[data-date-picker-portal="true"]')) {
          document.body.removeAttribute('data-date-picker-open');
        }
      }, 0);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    resetDraftFromValue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      portalRef.current?.focus({ preventScroll: true });
      const hourList = hourListRef.current;
      const minuteList = minuteListRef.current;
      const selectedHour = hourList?.querySelector<HTMLElement>(
        `[data-time-hour="${draftHour}"]`,
      );
      const selectedMinute = minuteList?.querySelector<HTMLElement>(
        `[data-time-minute="${draftMinute}"]`,
      );
      if (hourList && selectedHour) {
        const listRect = hourList.getBoundingClientRect();
        const itemRect = selectedHour.getBoundingClientRect();
        hourList.scrollTop +=
          itemRect.top -
          listRect.top -
          hourList.clientHeight / 2 +
          itemRect.height / 2;
      }
      if (minuteList && selectedMinute) {
        const listRect = minuteList.getBoundingClientRect();
        const itemRect = selectedMinute.getBoundingClientRect();
        minuteList.scrollTop +=
          itemRect.top -
          listRect.top -
          minuteList.clientHeight / 2 +
          itemRect.height / 2;
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, draftHour, draftMinute]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (triggerRef.current?.contains(target)) return;
      if (target.closest('[data-date-picker-portal="true"]')) return;
      setOpen(false);
    };

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' && !open) {
      event.preventDefault();
      setOpen(true);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      cancelDraft();
    }
  }

  const selectedHour = draftHour;
  const selectedMinute = draftMinute;
  const modeLabel =
    mode === 'date' ? 'Selecionar data' : 'Selecionar data e hora';

  return (
    <div className={cn('relative min-w-0', className)}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        data-date-picker-trigger="true"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={invalid || undefined}
        aria-required={required || undefined}
        disabled={disabled}
        onClick={() => {
          if (open) {
            cancelDraft();
          } else {
            setOpen(true);
          }
        }}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          'flex h-11 w-full min-w-0 items-center gap-2 rounded-md border border-input bg-transparent px-3 py-1 text-left text-base shadow-xs outline-none transition-[color,box-shadow] selection:bg-primary selection:text-primary-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:h-9 md:text-sm dark:bg-input/30',
          'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
          invalid && 'border-destructive ring-destructive/20',
        )}
      >
        <span
          className={cn(
            'min-w-0 flex-1 truncate',
            !displayValue && 'text-muted-foreground',
          )}
        >
          {displayValue ||
            placeholder ||
            (mode === 'date'
              ? 'Selecione a data'
              : 'Selecione data e hora')}
        </span>
        <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
      </button>

      {open && position
        ? createPortal(
            <div
              ref={setPortalRef}
              data-date-picker-portal="true"
              data-date-picker-mode={mode}
              role="dialog"
              aria-label={modeLabel}
              tabIndex={-1}
              onPointerDown={(event) => event.stopPropagation()}
              onWheel={(event) => event.stopPropagation()}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault();
                  event.stopPropagation();
                  cancelDraft();
                }
              }}
              className="pointer-events-auto fixed z-[90] flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl outline-none"
              style={{
                left: position.left,
                width: position.width,
                maxHeight: position.maxHeight,
                ...(position.top !== undefined ? { top: position.top } : {}),
                ...(position.bottom !== undefined
                  ? { bottom: position.bottom }
                  : {}),
              }}
            >
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
                <div
                  className={cn(
                    'min-w-0',
                    mode === 'datetime' &&
                      !position.mobile &&
                      'flex items-start gap-3',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label="Mês anterior"
                        onClick={() => changeViewMonth(-1)}
                        className="flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <ChevronLeft className="size-4" />
                      </button>
                      <select
                        aria-label="Mês"
                        value={viewMonth}
                        onChange={(event) =>
                          setViewMonth(Number(event.target.value))
                        }
                        className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      >
                        {MONTHS.map((month, index) => (
                          <option key={month} value={index + 1}>
                            {month}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Ano"
                        value={viewYear}
                        onChange={(event) =>
                          setViewYear(Number(event.target.value))
                        }
                        className="h-9 w-[5.5rem] shrink-0 rounded-md border border-input bg-background px-2 text-xs tabular-nums outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      >
                        {yearOptions.map((year) => (
                          <option key={year} value={year}>
                            {year}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        aria-label="Próximo mês"
                        onClick={() => changeViewMonth(1)}
                        className="flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <ChevronRight className="size-4" />
                      </button>
                    </div>

                    <div className="mt-3 grid grid-cols-7 gap-1">
                      {WEEKDAYS.map((weekday, index) => (
                        <span
                          key={`${weekday}-${index}`}
                          aria-hidden="true"
                          className="flex h-6 items-center justify-center text-[10px] font-semibold uppercase text-muted-foreground"
                        >
                          {weekday}
                        </span>
                      ))}
                      {cells.map((cell) => {
                        const isSelected = sameDate(draftDate, cell.date);
                        const isToday = sameDate(today, cell.date);
                        return (
                          <button
                            key={`${cell.date.year}-${cell.date.month}-${cell.date.day}`}
                            type="button"
                            aria-label={`${cell.date.day} de ${
                              MONTHS[cell.date.month - 1]
                            } de ${cell.date.year}`}
                            aria-current={isToday ? 'date' : undefined}
                            aria-pressed={isSelected}
                            onClick={() => chooseDay(cell.date)}
                            className={cn(
                              'flex h-10 w-full min-w-0 items-center justify-center rounded-md text-xs font-medium tabular-nums transition-colors sm:h-8',
                              isSelected
                                ? 'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90'
                                : isToday
                                  ? 'border border-primary/50 text-primary hover:bg-primary/10'
                                  : cell.inMonth
                                    ? 'text-foreground hover:bg-muted'
                                    : 'text-muted-foreground/45 hover:bg-muted/60',
                            )}
                          >
                            {cell.date.day}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {mode === 'datetime' ? (
                    <div
                      className={cn(
                        'mt-3 flex min-w-0 gap-2 border-t border-border/70 pt-3',
                        !position.mobile && 'mt-0 border-t-0 pt-0',
                      )}
                    >
                      <TimeColumn
                        title="Hora"
                        values={Array.from({ length: 24 }, (_, index) => index)}
                        selected={selectedHour}
                        onSelect={setDraftHour}
                        listRef={hourListRef}
                        dataAttribute="data-time-hour"
                      />
                      <TimeColumn
                        title="Minuto"
                        values={Array.from({ length: 60 }, (_, index) => index)}
                        selected={selectedMinute}
                        onSelect={setDraftMinute}
                        listRef={minuteListRef}
                        dataAttribute="data-time-minute"
                      />
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="flex shrink-0 flex-col gap-2 border-t border-border/70 bg-background p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center justify-between gap-2 sm:justify-start">
                  {allowClear ? (
                    <button
                      type="button"
                      onClick={() => setDraftDate(null)}
                      className="min-h-9 rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      Limpar
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={chooseToday}
                    className="min-h-9 rounded-md px-2 text-xs font-medium text-primary hover:bg-primary/10"
                  >
                    Hoje
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:flex">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={cancelDraft}
                  >
                    Voltar
                  </Button>
                  <Button type="button" size="sm" onClick={confirmDraft}>
                    OK
                  </Button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
});

export const DatePicker = forwardRef<HTMLButtonElement, DatePickerProps>(
  function DatePicker(props, ref) {
    return <DatePickerBase {...props} mode="date" ref={ref} />;
  },
);

export const DateTimePicker = forwardRef<HTMLButtonElement, DateTimePickerProps>(
  function DateTimePicker(props, ref) {
    return <DatePickerBase {...props} mode="datetime" ref={ref} />;
  },
);

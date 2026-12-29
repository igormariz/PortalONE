import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  EVENT_TEAM_STAGE_LABELS,
  EVENT_TEAM_STAGE_TYPES,
  evaluateLogisticsTeamPlan,
  formatAttendanceLateLabel,
  type EventTeamAgendaWarning,
  type EventTeamAssignmentUpdateRequest,
  type EventTeamBoardAssignment,
  type EventTeamBoardDay,
  type EventTeamBoardEvent,
  type EventTeamCandidate,
  type EventTeamCoordinator,
  type EventTeamDayCreateRequest,
  type EventTeamDayUpdateRequest,
  type EventTeamEligibleFunction,
  type EventTeamEventLineOption,
  type EventTeamPickerCandidate,
  type EventTeamPickerResponse,
  type EventTeamPickerStageStatus,
  type EventTeamStageType,
  type EventTeamTechnicalExecutionUser,
  type LogisticsTeamPlanEvaluation,
  type LogisticsTeamPlanSelectedPerson,
} from '@portalone/shared';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  UserRound,
  UsersRound,
  UserX,
  Wrench,
  X,
} from 'lucide-react';
import { usePermission } from '@/auth/use-permission';
import { ActionConfirmDialog } from '@/components/ui/action-confirm-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useValidationAlert } from '@/components/ui/floating-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  ScheduleBlockedBadge,
  ScheduleBlockedDetails,
} from '@/components/schedule/schedule-blocked';
import { StudioEmptyState } from '@/components/warehouse/studio-primitives';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import {
  scheduleBlocksForDate,
  scheduleBlocksTooltip,
} from '@/lib/schedule-blocks';
import {
  formatCurrencyCents,
  getErrorMessage,
  initials,
  sortByPtBrName,
} from '@/lib/format';
import { centsFromCurrencyInput, digitsOnly } from '@/lib/masks';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  createEventTeamAssignment,
  createEventTeamDay,
  deleteEventTeamAssignment,
  deleteEventTeamDay,
  getEventTeamBoard,
  getEventTeamCandidates,
  getEventTeamPicker,
  getEventTeamTechnicalExecutionUsers,
  getLogisticsEventLines,
  syncEventTechnicalExecutionTeam,
  updateEventTeamAssignment,
  updateEventTeamCoordinator,
  updateEventTeamDay,
  updateLogisticsEventTravel,
} from '@/lib/resources';
import { TeamFunctionPickerDialog } from './team-function-picker-dialog';
import {
  TeamPlanConfirmDialog,
  TeamSuggestedPlanBox,
} from './team-suggested-plan';
import { cn } from '@/lib/utils';

type QuickFilter = 'ALL' | 'NO_TEAM' | 'TRAVEL';

const QUICK_FILTERS: Array<{ value: QuickFilter; label: string }> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'NO_TEAM', label: 'Sem equipe' },
  { value: 'TRAVEL', label: 'Viagem' },
];

const WARNING_TAG_CLASS: Record<string, string> = {
  IN_TRAVEL: 'border-amber-300/80 bg-amber-50 text-amber-900',
  RECENT_SHIFT_UNDER_12H: 'border-rose-200 bg-rose-50 text-rose-700',
  WORKED_PREVIOUS_DAY: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  SAME_DAY_EXECUTION_OR_DISMANTLING: 'border-rose-200 bg-rose-50 text-rose-700',
  SAME_DAY_OTHER_EVENT: 'border-rose-200 bg-rose-50 text-rose-700',
};

const PAN_THRESHOLD = 6;
const PAN_CLICK_BLOCK_MS = 220;
const PAN_IGNORE_SELECTOR = [
  'input',
  'textarea',
  'select',
  'button',
  'a',
  'label',
  '[role="button"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="textbox"]',
  '[role="combobox"]',
  '[role="option"]',
  '[role="menu"]',
  '[role="dialog"]',
  '[contenteditable="true"]',
  '[data-no-pan="true"]',
  '[data-date-picker-portal="true"]',
  '[data-searchable-select-portal="true"]',
].join(', ');

type StageTheme = {
  frame: string;
  header: string;
  body: string;
  icon: string;
  count: string;
  footer: string;
};

const STAGE_THEME: Record<EventTeamStageType, StageTheme> = {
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

function findVerticalScrollElement(boardElement: HTMLElement): HTMLElement {
  let current = boardElement.parentElement;
  while (
    current &&
    current !== document.body &&
    current !== document.documentElement
  ) {
    const style = window.getComputedStyle(current);
    if (
      (style.overflowY === 'auto' ||
        style.overflowY === 'scroll' ||
        style.overflowY === 'overlay') &&
      current.scrollHeight > current.clientHeight + 1
    ) {
      return current;
    }
    current = current.parentElement;
  }
  const scrollingElement = document.scrollingElement;
  return scrollingElement instanceof HTMLElement
    ? scrollingElement
    : document.documentElement;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function centsToInput(cents: number | null): string {
  if (cents === null) return '';
  return (cents / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDateBr(workDate: string): string {
  const [year, month, day] = workDate.split('-');
  return year && month && day ? `${day}/${month}/${year}` : workDate;
}

function formatShortDateBr(workDate: string): string {
  const [year, month, day] = workDate.split('-');
  return year && month && day ? `${day}/${month}` : workDate;
}

function planPersonFromFunctions(
  userId: string,
  name: string,
  functions: EventTeamEligibleFunction[],
  selectedTechnicalJobRoleId?: string | null,
): LogisticsTeamPlanSelectedPerson {
  return {
    userId,
    name,
    selectedTechnicalJobRoleId: selectedTechnicalJobRoleId ?? null,
    functions: functions.map((fn) => ({
      jobFunctionId: fn.id,
      roleId: fn.roleId,
      roleName: fn.roleName,
      isTechnicalExecution: fn.roleIsTechnicalExecution,
      level: fn.level,
    })),
  };
}

function mergePlanEvaluations(
  evaluations: LogisticsTeamPlanEvaluation[],
): LogisticsTeamPlanEvaluation {
  return {
    items: [],
    selectedPeopleCount: evaluations.reduce(
      (total, evaluation) => total + evaluation.selectedPeopleCount,
      0,
    ),
    plannedPeopleCount: Math.max(
      0,
      ...evaluations.map((evaluation) => evaluation.plannedPeopleCount),
    ),
    fulfilledCount: evaluations.reduce(
      (total, evaluation) => total + evaluation.fulfilledCount,
      0,
    ),
    pendingCount: evaluations.reduce(
      (total, evaluation) => total + evaluation.pendingCount,
      0,
    ),
    isBelowPlannedLevel: evaluations.some(
      (evaluation) => evaluation.isBelowPlannedLevel,
    ),
    isAbovePlannedCount: evaluations.some(
      (evaluation) => evaluation.isAbovePlannedCount,
    ),
    belowPlannedLevelDetails: evaluations.flatMap(
      (evaluation) => evaluation.belowPlannedLevelDetails,
    ),
    abovePlannedCountDetails: evaluations.flatMap(
      (evaluation) => evaluation.abovePlannedCountDetails,
    ),
  };
}

function formatWeekdayDate(isoDateTime: string): string {
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return 'Data inválida';
  const weekday = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    timeZone: 'America/Sao_Paulo',
  }).format(date);
  const dateLabel = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Sao_Paulo',
  }).format(date);
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${dateLabel}`;
}

function isoDateSaoPaulo(isoDateTime: string): string {
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function formatTimeSaoPaulo(isoDateTime: string | null): string | null {
  if (!isoDateTime) return null;
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(date);
}

function maskTimeInput(value: string): string {
  const digits = digitsOnly(value).slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

function parseTimeInput(
  value: string,
): { ok: true; value: string | null } | { ok: false } {
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: null };
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed)) {
    return { ok: true, value: trimmed };
  }
  return { ok: false };
}

function pickCoordinatorFunction(
  candidate: EventTeamCandidate,
  current: EventTeamCoordinator | null,
): EventTeamEligibleFunction | null {
  if (current?.userId === candidate.userId && current.jobFunctionId) {
    const currentFunction = candidate.eligibleFunctions.find(
      (fn) => fn.id === current.jobFunctionId,
    );
    if (currentFunction) return currentFunction;
  }
  return (
    candidate.eligibleFunctions.find((fn) => fn.roleSlug === 'coordenador') ??
    candidate.eligibleFunctions[0] ??
    null
  );
}

function AgendaWarningTags({
  warnings,
}: {
  warnings: EventTeamAgendaWarning[];
}) {
  if (warnings.length === 0) return null;

  return (
    <span
      data-agenda-warnings="true"
      className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1"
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

function InlineMoneyField({
  id,
  valueCents,
  onCommit,
  disabled = false,
  placeholder = '0,00',
}: {
  id: string;
  valueCents: number | null;
  onCommit: (cents: number | null) => Promise<boolean>;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [text, setText] = useState(() => centsToInput(valueCents));
  const [focused, setFocused] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(centsToInput(valueCents));
    }
  }, [valueCents, focused]);

  async function commit() {
    if (saving || disabled) return;
    const parsed = centsFromCurrencyInput(text);
    if (parsed === valueCents) {
      setText(centsToInput(valueCents));
      return;
    }

    setSaving(true);
    try {
      const ok = await onCommit(parsed);
      if (!ok) {
        setText(centsToInput(valueCents));
      } else {
        setText(centsToInput(parsed));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="relative min-w-0">
      <span className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-[10px] text-muted-foreground">
        R$
      </span>
      <Input
        id={id}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onFocus={(event) => {
          setFocused(true);
          event.currentTarget.select();
        }}
        onBlur={() => {
          setFocused(false);
          void commit();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        disabled={disabled || saving}
        inputMode="numeric"
        placeholder={placeholder}
        className="h-9 min-w-0 pl-7 text-xs md:h-8"
      />
      {saving ? (
        <Loader2 className="absolute top-1/2 right-2 size-3 -translate-y-1/2 animate-spin text-amber-600" />
      ) : null}
    </div>
  );
}

function InlineNotesField({
  id,
  value,
  onCommit,
  disabled = false,
}: {
  id: string;
  value: string;
  onCommit: (notes: string) => Promise<boolean>;
  disabled?: boolean;
}) {
  const [text, setText] = useState(value);
  const [focused, setFocused] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(value);
    }
  }, [value, focused]);

  async function commit() {
    if (saving || disabled) return;
    if (text === value) return;

    setSaving(true);
    try {
      const ok = await onCommit(text);
      if (!ok) setText(value);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="relative min-w-0">
      <Textarea
        id={id}
        rows={2}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          void commit();
        }}
        disabled={disabled || saving}
        maxLength={2000}
        placeholder="Observação..."
        className="min-h-9 resize-y px-2 py-1.5 text-xs md:text-xs"
      />
      {saving ? (
        <Loader2 className="absolute top-2 right-2 size-3 animate-spin text-amber-600" />
      ) : null}
    </div>
  );
}

function CoordinatorSelectDialog({
  open,
  onOpenChange,
  event,
  canEdit,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event: EventTeamBoardEvent;
  canEdit: boolean;
  onConfirm: (
    event: EventTeamBoardEvent,
    selection: { userId: string | null; jobFunctionId: string | null },
  ) => Promise<boolean>;
}) {
  const [candidates, setCandidates] = useState<EventTeamCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(
    event.coordinator?.userId ?? null,
  );
  const [saving, setSaving] = useState(false);
  const firstDayDate = event.days[0]?.workDate ?? isoDateSaoPaulo(event.eventDate);

  const loadCandidates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await getEventTeamCandidates({
        eventId: event.eventId,
        mode: 'COORDINATOR',
        workDate: firstDayDate || undefined,
      });
      setCandidates(list);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [event.eventId, firstDayDate]);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setSelectedUserId(event.coordinator?.userId ?? null);
    setError(null);
    void loadCandidates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, event.eventId]);

  const filteredCandidates = useMemo(() => {
    const normalized = normalizeText(search);
    if (!normalized) return candidates;
    return candidates.filter((candidate) =>
      normalizeText(
        `${candidate.name} ${candidate.email} ${candidate.eligibleFunctions
          .map((fn) => fn.label)
          .join(' ')}`,
      ).includes(normalized),
    );
  }, [candidates, search]);

  async function handleConfirm() {
    if (!canEdit || saving) return;
    if (!selectedUserId) {
      setSaving(true);
      try {
        const ok = await onConfirm(event, {
          userId: null,
          jobFunctionId: null,
        });
        if (ok) onOpenChange(false);
      } finally {
        setSaving(false);
      }
      return;
    }

    const candidate = candidates.find(
      (item) => item.userId === selectedUserId,
    );
    if (!candidate) return;
    const selectedFunction = pickCoordinatorFunction(
      candidate,
      event.coordinator,
    );

    setSaving(true);
    try {
      const ok = await onConfirm(event, {
        userId: candidate.userId,
        jobFunctionId: selectedFunction?.id ?? null,
      });
      if (ok) onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" data-coordinator-dialog="true">
        <DialogHeader>
          <DialogTitle>Selecionar coordenador</DialogTitle>
          <DialogDescription>
            {event.code} · {event.name}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
              value={search}
              onChange={(eventInput) => setSearch(eventInput.target.value)}
              placeholder="Buscar coordenador por nome ou função..."
              aria-label="Buscar coordenador"
              className="bg-white pl-9"
            />
          </div>

          {error ? (
            <div className="flex flex-col gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 sm:flex-row sm:items-center sm:justify-between">
              <span>{error}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl"
                onClick={() => void loadCandidates()}
              >
                Tentar novamente
              </Button>
            </div>
          ) : null}

          <button
            type="button"
            data-coordinator-remove-option="true"
            aria-pressed={selectedUserId === null}
            onClick={() => setSelectedUserId(null)}
            disabled={!canEdit || saving}
            className={cn(
              'flex min-h-12 w-full items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left transition-colors',
              selectedUserId === null
                ? 'border-amber-300 bg-amber-50/80 text-amber-950'
                : 'border-zinc-200/80 bg-white text-zinc-700 hover:border-amber-200',
            )}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-zinc-500">
                <X className="size-3.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold">
                  Sem coordenador
                </span>
                <span className="block text-[11px] text-zinc-500">
                  Remover a coordenação deste evento
                </span>
              </span>
            </span>
            <SelectionDot selected={selectedUserId === null} />
          </button>

          {loading && candidates.length === 0 ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-6 text-xs text-zinc-500">
              <Loader2 className="size-4 animate-spin text-amber-600" />
              Carregando coordenadores...
            </div>
          ) : filteredCandidates.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-5 text-center text-xs text-zinc-500">
              Nenhum usuário ativo com função Coordenador encontrado para esta
              busca.
            </p>
          ) : (
            <div className="max-h-[48dvh] space-y-2 overflow-y-auto pr-0.5">
              {filteredCandidates.map((candidate) => {
                const selected = selectedUserId === candidate.userId;
                const fn = pickCoordinatorFunction(candidate, event.coordinator);
                return (
                  <button
                    key={candidate.userId}
                    type="button"
                    data-coordinator-candidate={candidate.userId}
                    data-selected={selected ? 'true' : 'false'}
                    aria-pressed={selected}
                    onClick={() => setSelectedUserId(candidate.userId)}
                    disabled={!canEdit || saving}
                    className={cn(
                      'flex min-h-14 w-full items-start justify-between gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-colors',
                      selected
                        ? 'border-amber-400 bg-amber-50/80 shadow-2xs'
                        : 'border-zinc-200/80 bg-white hover:border-amber-200 hover:bg-[#fdfbf7]',
                    )}
                  >
                    <span className="flex min-w-0 flex-1 items-start gap-2.5">
                      <span
                        className={cn(
                          'flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                          selected
                            ? 'bg-amber-500 text-amber-950'
                            : 'bg-[#efede7] text-zinc-700',
                        )}
                      >
                        {initials(candidate.name)}
                      </span>
                      <span className="min-w-0 flex-1 space-y-1">
                        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold break-words text-zinc-900">
                            {candidate.name}
                          </span>
                          <AgendaWarningTags
                            warnings={candidate.agendaWarnings}
                          />
                        </span>
                        <span className="block text-[11px] text-zinc-500">
                          {fn?.label ?? 'Coordenador'}
                          {fn
                            ? ` · Cachê padrão ${formatCurrencyCents(fn.fixedFeeCents)}`
                            : ''}
                        </span>
                      </span>
                    </span>
                    <SelectionDot selected={selected} />
                  </button>
                );
              })}
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={!canEdit || saving || loading}
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : null}
            OK
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SelectionDot({ selected }: { selected: boolean }) {
  return (
    <span
      className={cn(
        'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border',
        selected
          ? 'border-amber-500 bg-amber-500 text-white'
          : 'border-zinc-300 bg-white text-transparent',
      )}
    >
      <Check className="size-3" />
    </span>
  );
}

function TravelConfirmDialog({
  open,
  onOpenChange,
  event,
  nextIsTravel,
  busy,
  error,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event: EventTeamBoardEvent;
  nextIsTravel: boolean;
  busy: boolean;
  error: string | null;
  onConfirm: () => Promise<void>;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) onOpenChange(false);
      }}
    >
      <DialogContent className="max-w-xl" data-travel-confirm-dialog="true">
        <DialogHeader>
          <DialogTitle>
            {nextIsTravel
              ? 'Marcar evento como viagem'
              : 'Desmarcar evento como viagem'}
          </DialogTitle>
          <DialogDescription>
            {event.code} · {event.name}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {error ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              {error}
            </div>
          ) : null}

          <div className="flex gap-2 rounded-2xl border border-amber-200/80 bg-amber-50/80 p-3.5 text-xs leading-5 text-amber-950">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <p>
              {event.venue
                ? 'Esta alteração também será aplicada ao cadastro do local do evento.'
                : 'Este evento não possui local vinculado. A alteração será aplicada apenas ao evento.'}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-200/90 bg-[#faf9f6] p-4">
            {event.venue ? (
              <>
                <p className="font-mono text-[10px] font-bold tracking-wider text-zinc-500 uppercase">
                  Local do evento
                </p>
                <p
                  data-travel-venue-name="true"
                  className="mt-1 text-2xl font-bold leading-tight text-zinc-900"
                >
                  {event.venue.name}
                </p>
                <p
                  data-travel-venue-address="true"
                  className="mt-2 text-sm leading-6 text-zinc-600"
                >
                  {event.venue.addressFormatted}
                </p>
              </>
            ) : (
              <p className="text-sm text-zinc-500">
                Local não vinculado a este evento.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-zinc-200/90 bg-white p-3.5">
            <p className="font-mono text-[10px] font-bold tracking-wider text-zinc-500 uppercase">
              Novo estado
            </p>
            <p className="mt-1 text-sm font-semibold text-zinc-900">
              Passará a ser:{' '}
              <span
                className={
                  nextIsTravel ? 'text-amber-800' : 'text-zinc-800'
                }
              >
                {nextIsTravel ? 'Local de viagem' : 'Não é viagem'}
              </span>
            </p>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={() => void onConfirm()}
            disabled={busy}
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            OK
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TeamPickerDialog({
  open,
  onOpenChange,
  event,
  canEdit,
  onAssign,
  onUnassign,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event: EventTeamBoardEvent;
  canEdit: boolean;
  onAssign: (
    event: EventTeamBoardEvent,
    candidate: EventTeamPickerCandidate,
    dayId: string,
  ) => Promise<boolean>;
  onUnassign: (
    event: EventTeamBoardEvent,
    dayId: string,
    userId: string,
  ) => Promise<boolean>;
}) {
  const [data, setData] = useState<EventTeamPickerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [activePlanDayId, setActivePlanDayId] = useState<string | null>(null);
  const [pendingConfirmEvaluation, setPendingConfirmEvaluation] =
    useState<LogisticsTeamPlanEvaluation | null>(null);
  const [blockedNotice, setBlockedNotice] = useState<string | null>(null);
  const initialAssignedRef = useRef<Record<string, string[]>>({});
  const dataRef = useRef<EventTeamPickerResponse | null>(null);
  dataRef.current = data;
  const technicalOccupiedPairs = useMemo(() => {
    const pairs = new Set<string>();
    for (const day of event.days) {
      for (const assignment of day.assignments) {
        if (assignment.isTechnicalExecution) {
          pairs.add(`${assignment.userId}|${day.id}`);
        }
      }
    }
    return pairs;
  }, [event.days]);

  const loadPicker = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const response = await getEventTeamPicker(event.eventId);
        if (!silent) {
          initialAssignedRef.current = Object.fromEntries(
            response.candidates.map((candidate) => [
              candidate.userId,
              [...candidate.assignedDayIds],
            ]),
          );
          setData(response);
          setBlockedNotice(null);
          return;
        }

        const previous = dataRef.current;
        const removedMessages: string[] = [];
        let merged = response;
        if (previous) {
          const initial = initialAssignedRef.current;
          const mergedCandidates = response.candidates.map((candidate) => {
            const previousCandidate = previous.candidates.find(
              (item) => item.userId === candidate.userId,
            );
            const initiallySavedDays = new Set(
              initial[candidate.userId] ?? [],
            );
            const assignedDayIds: string[] = [];
            const stageStatuses = candidate.stageStatuses.map((status) => {
              const previousStatus = previousCandidate?.stageStatuses.find(
                (item) => item.dayId === status.dayId,
              );
              const initiallySaved = initiallySavedDays.has(status.dayId);
              let isAssigned = status.isAssigned;

              if (initiallySaved) {
                if (previousStatus && previousStatus.isAssigned === false) {
                  isAssigned = false;
                }
              } else if (previousStatus?.isAssigned) {
                if (status.isScheduleBlocked) {
                  removedMessages.push(
                    `${candidate.name} foi desmarcado(a) de ${
                      EVENT_TEAM_STAGE_LABELS[status.stageType]
                    } / ${formatDateBr(status.workDate)} porque a agenda foi bloqueada.`,
                  );
                  isAssigned = false;
                } else {
                  isAssigned = true;
                }
              }

              if (isAssigned) assignedDayIds.push(status.dayId);
              return { ...status, isAssigned };
            });
            return { ...candidate, assignedDayIds, stageStatuses };
          });
          merged = {
            ...response,
            candidates: mergedCandidates,
            items: mergedCandidates,
          };
        }
        setData(merged);
        setBlockedNotice(
          removedMessages.length > 0 ? removedMessages.join(' ') : null,
        );
      } catch (caught) {
        if (!silent) setError(getErrorMessage(caught));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [event.eventId],
  );

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setExpandedUserId(null);
    setError(null);
    setData(null);
    setSaving(false);
    setBlockedNotice(null);
    setPendingConfirmEvaluation(null);
    setActivePlanDayId(event.days[0]?.id ?? null);
    initialAssignedRef.current = {};
    void loadPicker(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, event.eventId]);

  useRealtimeSubscription({
    domains: ['events', 'logistics_team'],
    debounceMs: 180,
    onEvent: (envelope) => {
      if (!open) return;
      if (
        envelope.action === 'resync' ||
        envelope.action.startsWith('agenda.schedule_block')
      ) {
        void loadPicker(true);
      }
    },
  });

  const filteredCandidates = useMemo(() => {
    const normalized = normalizeText(search);
    const list = data?.candidates ?? [];
    if (!normalized) return list;
    return list.filter((candidate) =>
      normalizeText(
        `${candidate.name} ${candidate.email} ${candidate.eligibleFunctions
          .map((fn) => fn.label)
          .join(' ')}`,
      ).includes(normalized),
    );
  }, [data, search]);

  const regularPlanItems = event.suggestedTeam?.regularItems ?? [];
  const planDayOptions = useMemo(
    () =>
      event.days.map((day) => ({
        id: day.id,
        label: `${EVENT_TEAM_STAGE_LABELS[day.stageType]} · Dia ${day.dayNumber} · ${formatShortDateBr(day.workDate)}`,
      })),
    [event.days],
  );
  const effectivePlanDayId =
    activePlanDayId && event.days.some((day) => day.id === activePlanDayId)
      ? activePlanDayId
      : event.days[0]?.id ?? null;

  function buildSelectedPeopleForDay(
    source: EventTeamPickerResponse | null,
    dayId: string,
  ): LogisticsTeamPlanSelectedPerson[] {
    if (!source) return [];
    const people: LogisticsTeamPlanSelectedPerson[] = [];
    for (const candidate of source.candidates) {
      const status = candidate.stageStatuses.find(
        (item) => item.dayId === dayId,
      );
      if (status?.isAssigned) {
        people.push(
          planPersonFromFunctions(
            candidate.userId,
            candidate.name,
            candidate.eligibleFunctions,
          ),
        );
      }
    }
    return people;
  }

  const activePlanEvaluation = useMemo(
    () =>
      evaluateLogisticsTeamPlan({
        items: regularPlanItems,
        people: effectivePlanDayId
          ? buildSelectedPeopleForDay(data, effectivePlanDayId)
          : [],
      }),
    [data, effectivePlanDayId, regularPlanItems],
  );

  function handleToggle(
    candidate: EventTeamPickerCandidate,
    status: EventTeamPickerStageStatus,
    checked: boolean,
  ) {
    if (!canEdit || saving) return;
    if (status.isScheduleBlocked) {
      if (checked) return;
      const initiallySaved = (
        initialAssignedRef.current[candidate.userId] ?? []
      ).includes(status.dayId);
      if (!initiallySaved) return;
    }
    setData((current) =>
      current
        ? {
            ...current,
            candidates: current.candidates.map((item) =>
              item.userId === candidate.userId
                ? {
                    ...item,
                    assignedDayIds: checked
                      ? [...new Set([...item.assignedDayIds, status.dayId])]
                      : item.assignedDayIds.filter(
                          (dayId) => dayId !== status.dayId,
                        ),
                    stageStatuses: item.stageStatuses.map((stage) =>
                      stage.dayId === status.dayId
                        ? { ...stage, isAssigned: checked }
                        : stage,
                    ),
                  }
                : item,
            ),
          }
        : current,
    );
  }

  function buildPendingDiffs(source: EventTeamPickerResponse | null) {
    const creates: Array<{
      candidate: EventTeamPickerCandidate;
      dayId: string;
    }> = [];
    const removes: Array<{ dayId: string; userId: string }> = [];
    if (!source) return { creates, removes };
    for (const candidate of source.candidates) {
      const initial = new Set(
        initialAssignedRef.current[candidate.userId] ?? [],
      );
      for (const status of candidate.stageStatuses) {
        const wasAssigned = initial.has(status.dayId);
        const nowAssigned = status.isAssigned;
        if (!wasAssigned && nowAssigned) {
          creates.push({ candidate, dayId: status.dayId });
        } else if (wasAssigned && !nowAssigned) {
          removes.push({ dayId: status.dayId, userId: candidate.userId });
        }
      }
    }
    return { creates, removes };
  }

  async function applyPendingDiffs(diffs: {
    creates: Array<{ candidate: EventTeamPickerCandidate; dayId: string }>;
    removes: Array<{ dayId: string; userId: string }>;
  }) {
    setSaving(true);
    setError(null);
    try {
      for (const remove of diffs.removes) {
        const ok = await onUnassign(
          event,
          remove.dayId,
          remove.userId,
        );
        if (!ok) {
          setError('Não foi possível salvar a equipe. Tente novamente.');
          return;
        }
      }
      for (const create of diffs.creates) {
        const ok = await onAssign(event, create.candidate, create.dayId);
        if (!ok) {
          setError('Não foi possível salvar a equipe. Tente novamente.');
          return;
        }
      }
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveClick() {
    if (!canEdit || saving || !data) return;
    const diffs = buildPendingDiffs(data);
    if (diffs.creates.length === 0 && diffs.removes.length === 0) {
      onOpenChange(false);
      return;
    }
    if (regularPlanItems.length > 0) {
      const modifiedDayIds = [
        ...new Set([
          ...diffs.creates.map((item) => item.dayId),
          ...diffs.removes.map((item) => item.dayId),
        ]),
      ];
      const evaluations = modifiedDayIds.map((dayId) =>
        evaluateLogisticsTeamPlan({
          items: regularPlanItems,
          people: buildSelectedPeopleForDay(data, dayId),
        }),
      );
      const merged = mergePlanEvaluations(evaluations);
      if (merged.isBelowPlannedLevel || merged.isAbovePlannedCount) {
        setPendingConfirmEvaluation(merged);
        return;
      }
    }
    await applyPendingDiffs(diffs);
  }

  async function handleConfirmPlanSave() {
    if (saving) return;
    const diffs = buildPendingDiffs(data);
    setPendingConfirmEvaluation(null);
    await applyPendingDiffs(diffs);
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next && saving) return;
          onOpenChange(next);
        }}
      >
        <DialogContent className="max-w-3xl" data-team-picker-dialog="true">
          <DialogHeader>
            <DialogTitle>Definir equipe</DialogTitle>
            <DialogDescription>
              {event.code} · {event.name} — marque as etapas de cada pessoa.
              Avisos de agenda são informativos; pessoas com agenda bloqueada
              no período da etapa não podem ser incluídas.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            {regularPlanItems.length > 0 ? (
              <TeamSuggestedPlanBox
                items={regularPlanItems}
                evaluation={activePlanEvaluation}
                days={planDayOptions}
                activeDayId={effectivePlanDayId}
                onSelectDay={setActivePlanDayId}
                contextLabel={`${event.eventTypeName}${
                  event.eventComplexityName
                    ? ` · ${event.eventComplexityName}`
                    : ''
                }`}
              />
            ) : null}

            <div className="relative min-w-0">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
              <Input
                value={search}
                onChange={(eventInput) => setSearch(eventInput.target.value)}
                placeholder="Buscar por nome ou função..."
                aria-label="Buscar pessoa na equipe"
                className="bg-white pl-9"
              />
            </div>

            {event.days.length === 0 ? (
              <div className="flex items-start gap-2 rounded-2xl border border-amber-200/80 bg-amber-50/80 p-3 text-xs leading-5 text-amber-950">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                <p>
                  Crie ao menos uma etapa antes de definir a equipe. Feche este
                  popup e use os botões Montagem, Execução ou Desmontagem na
                  coluna do evento.
                </p>
              </div>
            ) : null}

            {error ? (
              <div className="flex flex-col gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 sm:flex-row sm:items-center sm:justify-between">
                <span>{error}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-xl"
                  onClick={() => void loadPicker(false)}
                >
                  Tentar novamente
                </Button>
              </div>
            ) : null}

            {blockedNotice ? (
              <p
                role="status"
                data-team-picker-blocked-notice="true"
                className="rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium leading-5 text-amber-900"
              >
                {blockedNotice}
              </p>
            ) : null}

            {loading && !data ? (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-8 text-xs text-zinc-500">
                <Loader2 className="size-4 animate-spin text-amber-600" />
                Carregando pessoas elegíveis...
              </div>
            ) : filteredCandidates.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-6 text-center text-xs text-zinc-500">
                Nenhuma pessoa elegível encontrada para esta busca.
              </p>
            ) : (
              <div className="space-y-2">
                {filteredCandidates.map((candidate) => {
                  const assigned = candidate.assignedDayIds.length > 0;
                  const expanded = expandedUserId === candidate.userId;
                  const blockedStageStatuses = candidate.stageStatuses.filter(
                    (status) => status.isScheduleBlocked,
                  );
                  const anyStageBlocked = blockedStageStatuses.length > 0;
                  const allStagesBlocked =
                    candidate.stageStatuses.length > 0 &&
                    blockedStageStatuses.length ===
                      candidate.stageStatuses.length;
                  const candidateBlockedBlocks = candidate.scheduleBlocks;
                  return (
                    <div
                      key={candidate.userId}
                      data-team-picker-person={candidate.userId}
                      data-assigned={assigned ? 'true' : 'false'}
                      data-schedule-blocked={
                        anyStageBlocked ? 'true' : 'false'
                      }
                      data-all-stages-blocked={
                        allStagesBlocked ? 'true' : 'false'
                      }
                      className={cn(
                        'min-w-0 overflow-hidden rounded-2xl border shadow-2xs transition-colors',
                        allStagesBlocked
                          ? 'border-red-300 bg-red-50'
                          : assigned
                            ? 'border-emerald-300/80 bg-emerald-50/70'
                            : 'border-zinc-200/80 bg-white',
                      )}
                    >
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() =>
                          setExpandedUserId(expanded ? null : candidate.userId)
                        }
                        className="flex min-h-14 w-full items-start gap-2.5 px-3 py-2.5 text-left"
                      >
                        <span
                          className={cn(
                            'flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                            allStagesBlocked
                              ? 'bg-red-100 text-red-800'
                              : assigned
                                ? 'bg-emerald-600 text-white'
                                : 'bg-amber-100 text-amber-900',
                          )}
                        >
                          {initials(candidate.name)}
                        </span>
                        <span className="min-w-0 flex-1 space-y-0.5">
                          <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                'text-sm font-semibold break-words',
                                anyStageBlocked
                                  ? 'text-red-800'
                                  : 'text-zinc-900',
                              )}
                            >
                              {candidate.name}
                            </span>
                            {anyStageBlocked ? (
                              <ScheduleBlockedBadge
                                blocks={candidateBlockedBlocks}
                              />
                            ) : null}
                            <AgendaWarningTags
                              warnings={candidate.overallWarnings}
                            />
                          </span>
                          <span className="block text-[11px] leading-4 text-zinc-500">
                            {candidate.eligibleFunctions
                              .map((fn) => fn.label)
                              .join(' · ') || 'Sem função elegível'}
                          </span>
                        </span>
                        {expanded ? (
                          <ChevronUp className="mt-1 size-4 shrink-0 text-zinc-500" />
                        ) : (
                          <ChevronDown className="mt-1 size-4 shrink-0 text-zinc-500" />
                        )}
                      </button>

                      {expanded ? (
                        <div className="space-y-1.5 border-t border-zinc-200/70 bg-white/85 px-3 py-3">
                          {candidate.stageStatuses.length === 0 ? (
                            <p className="rounded-xl border border-dashed border-zinc-200 bg-[#faf9f6] px-3 py-3 text-xs text-zinc-500">
                              Crie uma etapa no evento antes de vincular esta
                              pessoa.
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              {candidate.stageStatuses.map((status) => {
                                const key = `${candidate.userId}|${status.dayId}`;
                                const occupiedByTechnical =
                                  technicalOccupiedPairs.has(key);
                                const stageLabel =
                                  EVENT_TEAM_STAGE_LABELS[status.stageType];
                                const label = `${stageLabel} / ${formatDateBr(
                                  status.workDate,
                                )}`;
                                const blocked = status.isScheduleBlocked;
                                const initiallySaved = (
                                  initialAssignedRef.current[
                                    candidate.userId
                                  ] ?? []
                                ).includes(status.dayId);
                                const canRemoveBlocked =
                                  blocked && status.isAssigned && initiallySaved;
                                const checkboxDisabled =
                                  !canEdit ||
                                  saving ||
                                  occupiedByTechnical ||
                                  (blocked && !canRemoveBlocked);
                                return (
                                  <label
                                    key={status.dayId}
                                    data-team-picker-stage={status.dayId}
                                    data-picker-stage-label={label}
                                    data-stage-type={status.stageType}
                                    data-work-date={status.workDate}
                                    data-schedule-blocked={
                                      blocked ? 'true' : 'false'
                                    }
                                    data-team-picker-technical-occupied={
                                      occupiedByTechnical ? 'true' : undefined
                                    }
                                    aria-disabled={blocked ? 'true' : undefined}
                                    title={
                                      blocked
                                        ? scheduleBlocksTooltip(
                                            status.scheduleBlocks,
                                          )
                                        : undefined
                                    }
                                    className={cn(
                                      'flex min-h-11 items-start gap-2.5 rounded-xl border px-2.5 py-2 transition-colors',
                                      blocked
                                        ? canRemoveBlocked
                                          ? 'cursor-pointer border-red-300 bg-red-50 text-red-800'
                                          : 'cursor-not-allowed border-red-300 bg-red-50 text-red-800'
                                        : occupiedByTechnical
                                          ? 'cursor-default border-blue-200/80 bg-blue-50/60 text-blue-950'
                                          : status.isAssigned
                                            ? 'cursor-pointer border-emerald-300 bg-emerald-50 text-emerald-950'
                                            : 'cursor-pointer border-zinc-200/80 bg-white text-zinc-800 hover:border-amber-200',
                                    )}
                                  >
                                    <Checkbox
                                      checked={status.isAssigned}
                                      disabled={checkboxDisabled}
                                      aria-disabled={
                                        checkboxDisabled ? 'true' : undefined
                                      }
                                      onCheckedChange={(checked) =>
                                        handleToggle(
                                          candidate,
                                          status,
                                          checked === true,
                                        )
                                      }
                                      aria-label={`${label}${
                                        status.startTime
                                          ? ` · ${status.startTime}`
                                          : ''
                                      }`}
                                      className="mt-0.5"
                                    />
                                    <span className="min-w-0 flex-1 space-y-1">
                                      <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                                        <span
                                          className={cn(
                                            'text-xs font-semibold',
                                            blocked
                                              ? 'text-red-800'
                                              : 'text-zinc-900',
                                          )}
                                        >
                                          {stageLabel} /{' '}
                                          {formatDateBr(status.workDate)}
                                          {status.startTime ? (
                                            <span
                                              className={cn(
                                                'font-normal',
                                                blocked
                                                  ? 'text-red-700'
                                                  : 'text-zinc-500',
                                              )}
                                            >
                                              {' '}
                                              · {status.startTime}
                                            </span>
                                          ) : null}
                                        </span>
                                        {blocked ? (
                                          <ScheduleBlockedBadge
                                            blocks={status.scheduleBlocks}
                                          />
                                        ) : null}
                                        <AgendaWarningTags
                                          warnings={status.warnings}
                                        />
                                        {occupiedByTechnical ? (
                                          <span
                                            data-team-picker-technical-occupied-tag="true"
                                            className="inline-flex max-w-full items-center gap-1 rounded-full border border-blue-300/80 bg-blue-100/70 px-2 py-0.5 text-[10px] leading-3 font-semibold text-blue-950"
                                          >
                                            <Wrench className="size-2.5 shrink-0" />
                                            Equipe técnica de execução
                                          </span>
                                        ) : null}
                                      </span>
                                      {blocked ? (
                                        <>
                                          <ScheduleBlockedDetails
                                            blocks={status.scheduleBlocks}
                                          />
                                          {canRemoveBlocked ? (
                                            <span className="block text-[10px] leading-4 font-medium text-red-700">
                                              Vínculo já salvo: desmarque para
                                              remover.
                                            </span>
                                          ) : null}
                                        </>
                                      ) : null}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </DialogBody>
          <DialogFooter className="sm:items-center sm:justify-between">
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => onOpenChange(false)}
                disabled={saving}
              >
                Fechar
              </Button>
              <Button
                type="button"
                data-team-picker-save="true"
                className="min-h-11 bg-amber-500 text-amber-950 hover:bg-amber-400"
                onClick={() => void handleSaveClick()}
                disabled={!canEdit || saving || loading}
              >
                {saving ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Check className="size-4" />
                )}
                Salvar equipe
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <TeamPlanConfirmDialog
        open={Boolean(pendingConfirmEvaluation)}
        eventTypeName={
          event.eventTypeName ||
          event.suggestedTeam?.eventTypeName ||
          'Tipo de evento'
        }
        eventComplexityName={
          event.eventComplexityName ??
          event.suggestedTeam?.eventComplexityName ??
          'Não informada'
        }
        evaluation={pendingConfirmEvaluation}
        saving={saving}
        onBackToAdjust={() => setPendingConfirmEvaluation(null)}
        onConfirmSave={() => void handleConfirmPlanSave()}
      />
    </>
  );
}

function ExecutionTeamDialog({
  open,
  onOpenChange,
  event,
  canEdit,
  onCreateDay,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event: EventTeamBoardEvent;
  canEdit: boolean;
  onCreateDay: (
    event: EventTeamBoardEvent,
    input: EventTeamDayCreateRequest,
  ) => Promise<boolean>;
  onSave: (
    event: EventTeamBoardEvent,
    members: Array<{
      userId: string;
      dayIds: string[];
      technicalJobRoleId?: string | null;
    }>,
  ) => Promise<boolean>;
}) {
  const [users, setUsers] = useState<EventTeamTechnicalExecutionUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string[]>([]);
  const [selections, setSelections] = useState<
    Record<string, { dayIds: string[]; technicalJobRoleId: string }>
  >({});
  const [roleChoices, setRoleChoices] = useState<Record<string, string>>({});
  const [quickDate, setQuickDate] = useState(() =>
    isoDateSaoPaulo(event.eventDate),
  );
  const [creatingDay, setCreatingDay] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blockedNotice, setBlockedNotice] = useState<string | null>(null);
  const [activePlanDayId, setActivePlanDayId] = useState<string | null>(null);
  const [pendingConfirmEvaluation, setPendingConfirmEvaluation] =
    useState<LogisticsTeamPlanEvaluation | null>(null);
  const initialSelectionsRef = useRef<
    Record<string, { dayIds: string[]; technicalJobRoleId: string }>
  >({});
  const selectionsRef = useRef<
    Record<string, { dayIds: string[]; technicalJobRoleId: string }>
  >({});
  selectionsRef.current = selections;

  const loadUsers = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoadingUsers(true);
        setUsersError(null);
      }
      try {
        const list = await getEventTeamTechnicalExecutionUsers(
          event.eventId,
        );
        setUsers(list);
        if (silent) {
          const initial = initialSelectionsRef.current;
          const currentSelections = selectionsRef.current;
          const executionDaysList = event.days.filter(
            (day) => day.stageType === 'EXECUCAO',
          );
          const removedNames = new Set<string>();
          let changed = false;
          const next: Record<
            string,
            { dayIds: string[]; technicalJobRoleId: string }
          > = {};
          for (const [userId, selection] of Object.entries(
            currentSelections,
          )) {
            const user = list.find((item) => item.userId === userId);
            if (!user) {
              changed = true;
              continue;
            }
            const keptDays = selection.dayIds.filter((dayId) => {
              const day = executionDaysList.find((item) => item.id === dayId);
              if (!day) return true;
              const blocked =
                scheduleBlocksForDate(user.scheduleBlocks, day.workDate)
                  .length > 0;
              const initiallySaved = (
                initial[userId]?.dayIds ?? []
              ).includes(dayId);
              if (blocked && !initiallySaved) {
                removedNames.add(user.name);
                changed = true;
                return false;
              }
              return true;
            });
            if (keptDays.length === 0) {
              if (selection.dayIds.length > 0) changed = true;
              continue;
            }
            if (keptDays.length !== selection.dayIds.length) changed = true;
            next[userId] = { ...selection, dayIds: keptDays };
          }
          if (changed) setSelections(next);
          setBlockedNotice(
            removedNames.size > 0
              ? `${[...removedNames].join(', ')} ${
                  removedNames.size === 1
                    ? 'foi desmarcado(a)'
                    : 'foram desmarcados(as)'
                } da equipe de execução porque a agenda foi bloqueada no período da etapa.`
              : null,
          );
        }
      } catch (caught) {
        if (!silent) setUsersError(getErrorMessage(caught));
      } finally {
        if (!silent) setLoadingUsers(false);
      }
    },
    [event.eventId, event.days],
  );

  useEffect(() => {
    if (!open) return;

    setSearch('');
    setSelectedRoleFilter([]);
    setError(null);
    setSaving(false);
    setBlockedNotice(null);
    setPendingConfirmEvaluation(null);
    setQuickDate(isoDateSaoPaulo(event.eventDate));
    const initialExecutionDay = event.days.find(
      (day) => day.stageType === 'EXECUCAO',
    );
    setActivePlanDayId(initialExecutionDay?.id ?? null);

    const initialSelections: Record<
      string,
      { dayIds: string[]; technicalJobRoleId: string }
    > = {};
    const initialRoleChoices: Record<string, string> = {};
    for (const day of event.days) {
      if (day.stageType !== 'EXECUCAO') continue;
      for (const assignment of day.assignments) {
        if (!assignment.isTechnicalExecution) continue;
        const existing = initialSelections[assignment.userId] ?? {
          dayIds: [],
          technicalJobRoleId: assignment.technicalJobRoleId ?? '',
        };
        if (!existing.dayIds.includes(day.id)) {
          existing.dayIds.push(day.id);
        }
        if (
          !existing.technicalJobRoleId &&
          assignment.technicalJobRoleId
        ) {
          existing.technicalJobRoleId = assignment.technicalJobRoleId;
        }
        initialSelections[assignment.userId] = existing;
        if (assignment.technicalJobRoleId) {
          initialRoleChoices[assignment.userId] =
            assignment.technicalJobRoleId;
        }
      }
    }
    setSelections(initialSelections);
    selectionsRef.current = initialSelections;
    initialSelectionsRef.current = JSON.parse(
      JSON.stringify(initialSelections),
    ) as Record<string, { dayIds: string[]; technicalJobRoleId: string }>;
    setRoleChoices(initialRoleChoices);
    void loadUsers(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, event.eventId]);

  useRealtimeSubscription({
    domains: ['logistics_team'],
    debounceMs: 200,
    onEvent: () => {
      if (open) void loadUsers(true);
    },
  });

  const executionDays = useMemo(
    () => event.days.filter((day) => day.stageType === 'EXECUCAO'),
    [event.days],
  );

  const regularOccupiedPairs = useMemo(() => {
    const pairs = new Set<string>();
    for (const day of event.days) {
      for (const assignment of day.assignments) {
        if (!assignment.isTechnicalExecution) {
          pairs.add(`${assignment.userId}|${day.id}`);
        }
      }
    }
    return pairs;
  }, [event.days]);

  const roleOptions = useMemo(() => {
    const byId = new Map<string, string>();
    for (const user of users) {
      for (const role of user.technicalJobRoles) {
        if (!byId.has(role.id)) byId.set(role.id, role.name);
      }
    }
    return [...byId.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((left, right) =>
        left.name.localeCompare(right.name, 'pt-BR', {
          sensitivity: 'base',
        }),
      );
  }, [users]);

  const filteredUsers = useMemo(() => {
    const normalizedSearch = normalizeText(search);
    return users.filter((user) => {
      if (
        selectedRoleFilter.length > 0 &&
        !user.technicalJobRoles.some((role) =>
          selectedRoleFilter.includes(role.id),
        )
      ) {
        return false;
      }
      if (!normalizedSearch) return true;
      return normalizeText(
        `${user.name} ${user.email} ${user.technicalJobRoles
          .map((role) => role.name)
          .join(' ')}`,
      ).includes(normalizedSearch);
    });
  }, [users, search, selectedRoleFilter]);

  function resolveChosenRole(
    user: EventTeamTechnicalExecutionUser,
    selection?: { technicalJobRoleId: string },
  ): string {
    const requested =
      selection?.technicalJobRoleId || roleChoices[user.userId] || '';
    if (requested && user.technicalJobRoles.some((role) => role.id === requested)) {
      return requested;
    }
    return user.technicalJobRoleId;
  }

  function toggleUserDay(
    user: EventTeamTechnicalExecutionUser,
    dayId: string,
    checked: boolean,
  ) {
    if (!canEdit || saving) return;
    setSelections((current) => {
      const existing = current[user.userId] ?? {
        dayIds: [],
        technicalJobRoleId: resolveChosenRole(user, current[user.userId]),
      };
      const nextDays = checked
        ? [...new Set([...existing.dayIds, dayId])]
        : existing.dayIds.filter((id) => id !== dayId);
      if (nextDays.length === 0) {
        const next = { ...current };
        delete next[user.userId];
        return next;
      }
      return {
        ...current,
        [user.userId]: {
          ...existing,
          dayIds: nextDays,
          technicalJobRoleId: existing.technicalJobRoleId || user.technicalJobRoleId,
        },
      };
    });
  }

  function changeUserRole(
    user: EventTeamTechnicalExecutionUser,
    roleId: string,
  ) {
    if (!canEdit || saving) return;
    setRoleChoices((current) => ({ ...current, [user.userId]: roleId }));
    setSelections((current) => {
      const existing = current[user.userId];
      if (!existing) return current;
      return {
        ...current,
        [user.userId]: {
          ...existing,
          technicalJobRoleId: roleId,
        },
      };
    });
  }

  async function handleQuickCreateDay() {
    if (!canEdit || creatingDay) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(quickDate)) {
      setError('Informe a data do dia de Execução.');
      return;
    }
    setCreatingDay(true);
    setError(null);
    try {
      const ok = await onCreateDay(event, {
        stageType: 'EXECUCAO',
        workDate: quickDate,
        startTime: null,
        endTime: null,
      });
      if (!ok) {
        setError('Não foi possível criar o dia de Execução.');
      }
    } finally {
      setCreatingDay(false);
    }
  }

  const technicalPlanItems = event.suggestedTeam?.technicalExecutionItems ?? [];
  const effectivePlanDayId =
    activePlanDayId &&
    executionDays.some((day) => day.id === activePlanDayId)
      ? activePlanDayId
      : executionDays[0]?.id ?? null;

  function buildTechnicalPlanPeopleForDay(
    dayId: string,
    sourceSelections: Record<
      string,
      { dayIds: string[]; technicalJobRoleId: string }
    >,
  ): LogisticsTeamPlanSelectedPerson[] {
    const people: LogisticsTeamPlanSelectedPerson[] = [];
    for (const [userId, selection] of Object.entries(sourceSelections)) {
      if (!selection.dayIds.includes(dayId)) continue;
      const user = users.find((item) => item.userId === userId);
      if (!user) continue;
      const chosenRoleId =
        selection.technicalJobRoleId ||
        roleChoices[userId] ||
        user.technicalJobRoleId;
      people.push(
        planPersonFromFunctions(
          user.userId,
          user.name,
          user.eligibleFunctions,
          chosenRoleId,
        ),
      );
    }
    return people;
  }

  const activePlanEvaluation = useMemo(
    () =>
      evaluateLogisticsTeamPlan({
        items: technicalPlanItems,
        people: effectivePlanDayId
          ? buildTechnicalPlanPeopleForDay(
              effectivePlanDayId,
              selections,
            )
          : [],
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      technicalPlanItems,
      effectivePlanDayId,
      selections,
      users,
      roleChoices,
    ],
  );

  function buildMembers() {
    return Object.entries(selections)
      .filter(([, selection]) => selection.dayIds.length > 0)
      .map(([userId, selection]) => {
        const user = users.find((item) => item.userId === userId);
        return {
          userId,
          dayIds: selection.dayIds,
          technicalJobRoleId: user
            ? resolveChosenRole(user, selection)
            : selection.technicalJobRoleId || null,
        };
      });
  }

  function getModifiedExecutionDayIds(): string[] {
    const initial = initialSelectionsRef.current;
    const initialPairs = new Map<string, string>();
    const currentPairs = new Map<string, string>();
    for (const [userId, selection] of Object.entries(initial)) {
      for (const dayId of selection.dayIds) {
        initialPairs.set(`${userId}|${dayId}`, selection.technicalJobRoleId);
      }
    }
    for (const [userId, selection] of Object.entries(selections)) {
      for (const dayId of selection.dayIds) {
        const user = users.find((item) => item.userId === userId);
        const roleId = user
          ? resolveChosenRole(user, selection)
          : selection.technicalJobRoleId;
        currentPairs.set(`${userId}|${dayId}`, roleId);
      }
    }
    const modified = new Set<string>();
    for (const day of executionDays) {
      const prefix = `|${day.id}`;
      const initialForDay = [...initialPairs.entries()].filter(([key]) =>
        key.endsWith(prefix),
      );
      const currentForDay = [...currentPairs.entries()].filter(([key]) =>
        key.endsWith(prefix),
      );
      if (initialForDay.length !== currentForDay.length) {
        modified.add(day.id);
        continue;
      }
      for (const [key, roleId] of currentForDay) {
        if (!initialPairs.has(key) || initialPairs.get(key) !== roleId) {
          modified.add(day.id);
          break;
        }
      }
    }
    return [...modified];
  }

  async function performSave(
    members: Array<{
      userId: string;
      dayIds: string[];
      technicalJobRoleId?: string | null;
    }>,
  ) {
    if (!canEdit || saving) return;
    setSaving(true);
    setError(null);
    try {
      const ok = await onSave(event, members);
      if (ok) onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleSave() {
    if (!canEdit || saving) return;
    const members = buildMembers();
    if (technicalPlanItems.length > 0) {
      const modifiedDayIds = getModifiedExecutionDayIds();
      if (modifiedDayIds.length > 0) {
        const evaluations = modifiedDayIds.map((dayId) =>
          evaluateLogisticsTeamPlan({
            items: technicalPlanItems,
            people: buildTechnicalPlanPeopleForDay(dayId, selections),
          }),
        );
        const merged = mergePlanEvaluations(evaluations);
        if (merged.isBelowPlannedLevel || merged.isAbovePlannedCount) {
          setPendingConfirmEvaluation(merged);
          return;
        }
      }
    }
    await performSave(members);
  }

  async function handleConfirmPlanSave() {
    if (saving) return;
    const members = buildMembers();
    setPendingConfirmEvaluation(null);
    await performSave(members);
  }

  const selectedPeopleCount = Object.values(selections).filter(
    (selection) => selection.dayIds.length > 0,
  ).length;

  function toggleRoleFilter(roleId: string) {
    if (saving) return;
    setSelectedRoleFilter((current) =>
      current.includes(roleId)
        ? current.filter((id) => id !== roleId)
        : [...current, roleId],
    );
  }

  function renderExecutionDayOption(
    user: EventTeamTechnicalExecutionUser,
    day: EventTeamBoardDay,
    selectedDayIds: string[],
    compact: boolean,
  ) {
    const key = `${user.userId}|${day.id}`;
    const occupiedRegular = regularOccupiedPairs.has(key);
    const checked = selectedDayIds.includes(day.id);
    const blockedBlocks = scheduleBlocksForDate(
      user.scheduleBlocks,
      day.workDate,
    );
    const blocked = blockedBlocks.length > 0;
    const initiallySaved = (
      initialSelectionsRef.current[user.userId]?.dayIds ?? []
    ).includes(day.id);
    const blockedLocked = blocked && !(checked && initiallySaved);
    const disabled =
      !canEdit || saving || occupiedRegular || blockedLocked;
    const label = compact
      ? `Dia ${day.dayNumber} · ${formatShortDateBr(day.workDate)}`
      : `Execução · Dia ${day.dayNumber} · ${formatDateBr(day.workDate)}`;

    return (
      <button
        key={day.id}
        type="button"
        role="checkbox"
        aria-checked={checked}
        aria-label={`${user.name} em Execução dia ${day.dayNumber} (${formatDateBr(day.workDate)})${
          blocked
            ? ` — agenda bloqueada: ${scheduleBlocksTooltip(blockedBlocks)}`
            : occupiedRegular
              ? ' — já está na equipe regular'
              : ''
        }`}
        aria-disabled={disabled ? 'true' : undefined}
        data-execution-team-day-option={key}
        data-regular-occupied={occupiedRegular ? 'true' : undefined}
        data-schedule-blocked={blocked ? 'true' : 'false'}
        disabled={disabled}
        onClick={() => {
          if (blockedLocked || (blocked && !checked)) return;
          toggleUserDay(user, day.id, !checked);
        }}
        className={cn(
          'inline-flex min-w-0 items-center gap-2 rounded-xl border text-left text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-blue-400/60 focus-visible:outline-none disabled:cursor-not-allowed',
          compact
            ? 'min-h-10 flex-1 basis-[calc(50%-0.25rem)] px-2.5 py-1.5 sm:flex-none sm:basis-auto sm:px-3'
            : 'min-h-11 w-full justify-center px-3 sm:w-auto sm:shrink-0 sm:justify-start',
          blocked
            ? blockedLocked
              ? 'cursor-not-allowed border-red-300 bg-red-50 text-red-800'
              : 'cursor-pointer border-red-300 bg-red-50 text-red-800'
            : occupiedRegular
              ? 'border-zinc-200/80 bg-zinc-50 text-zinc-500'
              : checked
                ? 'border-blue-300 bg-blue-50 text-blue-950'
                : 'border-zinc-200/90 bg-white text-zinc-700 hover:border-blue-200 hover:bg-blue-50/40',
        )}
      >
        <span
          data-slot="checkbox"
          className={cn(
            'flex size-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors',
            blocked
              ? checked
                ? 'border-red-500 bg-red-500 text-white'
                : 'border-red-400 bg-red-50 text-transparent'
              : checked
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-zinc-300 bg-white text-transparent',
          )}
        >
          <Check className="size-3" strokeWidth={3} />
        </span>
        <span className="min-w-0">
          <span
            className={cn(
              'block leading-4 font-semibold break-words',
              blocked && 'text-red-800',
            )}
          >
            {label}
          </span>
          {blocked ? (
            <span className="mt-1 block space-y-0.5">
              <ScheduleBlockedBadge blocks={blockedBlocks} />
              <ScheduleBlockedDetails blocks={blockedBlocks} />
              {checked && initiallySaved ? (
                <span className="block text-[10px] leading-3 font-medium text-red-700">
                  Vínculo já salvo: clique para remover.
                </span>
              ) : null}
            </span>
          ) : occupiedRegular ? (
            <span
              data-execution-team-regular-occupied="true"
              className="mt-0.5 block text-[10px] leading-3 font-medium text-zinc-500"
            >
              Já está na equipe regular
            </span>
          ) : null}
        </span>
      </button>
    );
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next && saving) return;
          onOpenChange(next);
        }}
      >
        <DialogContent className="max-w-2xl" data-execution-team-dialog="true">
        <DialogHeader className="px-5 py-3.5 sm:px-6">
          <DialogTitle className="flex items-center gap-2 text-base font-bold tracking-tight text-zinc-900">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-blue-200/80 bg-blue-50 text-blue-700">
              <Wrench className="size-4" />
            </span>
            Equipe de execução
          </DialogTitle>
          <DialogDescription className="text-xs text-zinc-500">
            {event.code} · {event.name}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3.5">
          {error ? (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
            >
              {error}
            </div>
          ) : null}

          {blockedNotice ? (
            <p
              role="status"
              data-execution-team-blocked-notice="true"
              className="rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium leading-5 text-amber-900"
            >
              {blockedNotice}
            </p>
          ) : null}

          {executionDays.length === 0 ? (
            <div
              data-execution-team-empty="true"
              className="space-y-3 rounded-2xl border border-dashed border-blue-200/80 bg-blue-50/40 p-4"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-blue-200/80 bg-white text-blue-800">
                  <CalendarDays className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold break-words text-blue-950">
                    Nenhum dia de Execução neste evento
                  </p>
                  <p className="mt-0.5 text-xs leading-5 break-words text-blue-900/75">
                    Crie o primeiro dia da etapa Execução para montar a Equipe
                    técnica de execução deste evento.
                  </p>
                </div>
              </div>

              {canEdit ? (
                <div className="space-y-2.5 rounded-2xl border border-blue-200/70 bg-white/85 p-3">
                  <div className="space-y-1">
                    <Label
                      htmlFor={`execution-quick-date-${event.eventId}`}
                      className="text-[11px] text-zinc-600"
                    >
                      Data do dia de Execução *
                    </Label>
                    <DatePicker
                      id={`execution-quick-date-${event.eventId}`}
                      value={quickDate}
                      onChange={setQuickDate}
                      placeholder="Selecionar data"
                      allowClear={false}
                      disabled={creatingDay}
                      aria-label="Data do dia de Execução"
                    />
                  </div>
                  <Button
                    type="button"
                    data-execution-quick-create="true"
                    className="min-h-11 w-full rounded-xl bg-blue-600 text-sm font-bold text-white hover:bg-blue-700"
                    disabled={creatingDay}
                    onClick={() => void handleQuickCreateDay()}
                  >
                    {creatingDay ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Plus className="size-4" />
                    )}
                    Criar dia de Execução
                  </Button>
                </div>
              ) : (
                <p className="text-xs text-blue-900/75">
                  Peça à Logística para cadastrar um dia de Execução.
                </p>
              )}
            </div>
          ) : loadingUsers && users.length === 0 ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-8 text-xs text-zinc-500">
              <Loader2 className="size-4 animate-spin text-blue-600" />
              Carregando pessoas com cargo técnico de execução...
            </div>
          ) : (
            <>
              {technicalPlanItems.length > 0 ? (
                <TeamSuggestedPlanBox
                  items={technicalPlanItems}
                  evaluation={activePlanEvaluation}
                  days={executionDays.map((day) => ({
                    id: day.id,
                    label: `Dia ${day.dayNumber} · ${formatShortDateBr(day.workDate)}`,
                  }))}
                  activeDayId={effectivePlanDayId}
                  onSelectDay={setActivePlanDayId}
                  contextLabel={`${event.eventTypeName}${
                    event.eventComplexityName
                      ? ` · ${event.eventComplexityName}`
                      : ''
                  }`}
                />
              ) : null}
              <div className="min-w-0 space-y-2.5">
                <div className="relative min-w-0">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
                  <Input
                    value={search}
                    onChange={(eventInput) =>
                      setSearch(eventInput.target.value)
                    }
                    placeholder="Buscar por nome ou cargo..."
                    aria-label="Buscar pessoa na equipe de execução"
                    className="h-10 bg-white pr-10 pl-9 text-sm"
                  />
                  {search ? (
                    <button
                      type="button"
                      aria-label="Limpar busca"
                      title="Limpar busca"
                      data-execution-team-search-clear="true"
                      onClick={() => setSearch('')}
                      className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-lg leading-none text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 focus-visible:ring-2 focus-visible:ring-blue-400/50 focus-visible:outline-none"
                    >
                      <span aria-hidden="true">×</span>
                    </button>
                  ) : null}
                </div>

                <div className="min-w-0 space-y-1.5">
                  <p className="text-[11px] font-semibold text-zinc-500">
                    Filtrar por cargo
                  </p>
                  <div
                    data-execution-team-role-filter="true"
                    role="group"
                    aria-label="Filtrar por cargo"
                    className="flex flex-wrap items-center gap-2"
                  >
                    <button
                      type="button"
                      data-execution-team-role-chip="ALL"
                      data-active={
                        selectedRoleFilter.length === 0 ? 'true' : 'false'
                      }
                      aria-pressed={selectedRoleFilter.length === 0}
                      aria-label={`Todos os cargos (${users.length})`}
                      disabled={saving}
                      onClick={() => setSelectedRoleFilter([])}
                      className={cn(
                        'inline-flex min-h-10 max-w-full items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-blue-400/60 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
                        selectedRoleFilter.length === 0
                          ? 'border-blue-600 bg-blue-600 text-white shadow-[0_4px_12px_-4px_rgba(37,99,235,0.45)]'
                          : 'border-zinc-200/90 bg-white text-zinc-600 hover:border-blue-200 hover:bg-blue-50/40 hover:text-blue-800',
                      )}
                    >
                      {selectedRoleFilter.length === 0 ? (
                        <Check className="size-3.5 shrink-0" />
                      ) : null}
                      Todos ({users.length})
                    </button>

                    {roleOptions.map((role) => {
                      const active = selectedRoleFilter.includes(role.id);
                      return (
                        <button
                          key={role.id}
                          type="button"
                          data-execution-team-role-chip={role.id}
                          data-active={active ? 'true' : 'false'}
                          aria-pressed={active}
                          disabled={saving}
                          onClick={() => toggleRoleFilter(role.id)}
                          className={cn(
                            'inline-flex min-h-10 max-w-full items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-blue-400/60 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
                            active
                              ? 'border-blue-300 bg-blue-50 text-blue-800'
                              : 'border-zinc-200/90 bg-white text-zinc-600 hover:border-blue-200 hover:bg-blue-50/40 hover:text-blue-800',
                          )}
                        >
                          {active ? (
                            <Check className="size-3.5 shrink-0" />
                          ) : null}
                          <span className="min-w-0 break-words">
                            {role.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {usersError ? (
                <div className="flex flex-col gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 sm:flex-row sm:items-center sm:justify-between">
                  <span>{usersError}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-xl"
                    onClick={() => void loadUsers(false)}
                  >
                    Tentar novamente
                  </Button>
                </div>
              ) : users.length === 0 ? (
                <p
                  data-execution-team-no-users="true"
                  className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-5 text-center text-xs leading-5 text-zinc-500"
                >
                  Nenhum usuário ativo possui cargo técnico de execução. Marque a
                  opção “Técnico de execução” em Configurações → Usuários →
                  Cargos e vincule a função a um usuário.
                </p>
              ) : filteredUsers.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-5 text-center text-xs text-zinc-500">
                  Nenhuma pessoa encontrada para esta busca ou filtro de cargos.
                </p>
              ) : (
                <div className="sv-subtle-scroll max-h-[46dvh] space-y-2.5 overflow-y-auto overscroll-contain pr-1.5">
                  {filteredUsers.map((user) => {
                    const selection = selections[user.userId];
                    const selectedDayIds = selection?.dayIds ?? [];
                    const chosenRoleId = resolveChosenRole(user, selection);
                    const isSelected = selectedDayIds.length > 0;
                    const singleExecutionDay = executionDays.length === 1;
                    const onlyExecutionDay = singleExecutionDay
                      ? (executionDays[0] ?? null)
                      : null;
                    const blockedBlocksById = new Map<
                      string,
                      (typeof user.scheduleBlocks)[number]
                    >();
                    for (const day of executionDays) {
                      for (const block of scheduleBlocksForDate(
                        user.scheduleBlocks,
                        day.workDate,
                      )) {
                        blockedBlocksById.set(block.id, block);
                      }
                    }
                    const userBlockedBlocks = [...blockedBlocksById.values()];
                    const userBlocked = userBlockedBlocks.length > 0;

                    return (
                      <article
                        key={user.userId}
                        data-execution-team-user={user.userId}
                        data-selected={isSelected ? 'true' : 'false'}
                        data-execution-team-selected-count={
                          selectedDayIds.length
                        }
                        data-schedule-blocked={
                          userBlocked ? 'true' : 'false'
                        }
                        className={cn(
                          'min-w-0 rounded-2xl border p-3 transition-colors',
                          userBlocked
                            ? 'border-red-300 bg-red-50'
                            : isSelected
                              ? 'border-blue-300 bg-blue-50/40 shadow-[0_2px_10px_-6px_rgba(37,99,235,0.35)]'
                              : 'border-zinc-200/80 bg-white hover:border-blue-200/80',
                        )}
                      >
                        <div
                          className={cn(
                            'flex min-w-0 gap-2.5',
                            singleExecutionDay
                              ? 'flex-col sm:flex-row sm:items-center sm:justify-between'
                              : 'items-start',
                          )}
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-2.5">
                            <span
                              className={cn(
                                'flex size-8 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold transition-colors',
                                userBlocked
                                  ? 'border-red-300 bg-red-100 text-red-800'
                                  : isSelected
                                    ? 'border-blue-600 bg-blue-600 text-white'
                                    : 'border-blue-200/80 bg-blue-50 text-blue-800',
                              )}
                            >
                              {initials(user.name)}
                            </span>
                            <div className="min-w-0 flex-1 space-y-1">
                              <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                                <span
                                  className={cn(
                                    'text-sm leading-4 font-bold break-words',
                                    userBlocked
                                      ? 'text-red-800'
                                      : 'text-zinc-900',
                                  )}
                                >
                                  {user.name}
                                </span>
                                {userBlocked ? (
                                  <ScheduleBlockedBadge
                                    blocks={userBlockedBlocks}
                                  />
                                ) : null}
                              </span>
                              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                {user.technicalJobRoles.map((role) => (
                                  <span
                                    key={role.id}
                                    data-execution-team-role-tag={role.id}
                                    data-selected-role={
                                      role.id === chosenRoleId
                                        ? 'true'
                                        : 'false'
                                    }
                                    className={cn(
                                      'inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] leading-4 font-semibold',
                                      role.id === chosenRoleId
                                        ? 'border-blue-300/90 bg-blue-100/70 text-blue-800'
                                        : 'border-blue-200/80 bg-blue-50 text-blue-700',
                                    )}
                                  >
                                    <Wrench className="size-3 shrink-0" />
                                    <span className="min-w-0 break-words">
                                      {role.name}
                                    </span>
                                  </span>
                                ))}
                              </div>
                              {user.technicalJobRoles.length > 1 ? (
                                <div className="flex min-w-0 flex-wrap items-center gap-1.5 pt-0.5">
                                  <span className="shrink-0 text-[10px] font-semibold tracking-wide text-zinc-400 uppercase">
                                    Cargo
                                  </span>
                                  <div className="min-w-0 max-w-[220px] flex-1 sm:flex-none">
                                    <Select
                                      id={`execution-role-${user.userId}`}
                                      value={chosenRoleId}
                                      onChange={(eventInput) =>
                                        changeUserRole(
                                          user,
                                          eventInput.target.value,
                                        )
                                      }
                                      disabled={!canEdit || saving}
                                      aria-label={`Cargo de ${user.name} na equipe de execução`}
                                      className="h-8 min-h-8 w-full rounded-lg py-0 pr-7 text-[11px] md:h-8 md:text-[11px]"
                                    >
                                      {user.technicalJobRoles.map((role) => (
                                        <option key={role.id} value={role.id}>
                                          {role.name}
                                        </option>
                                      ))}
                                    </Select>
                                  </div>
                                </div>
                              ) : null}
                            </div>
                          </div>

                          {singleExecutionDay && onlyExecutionDay
                            ? renderExecutionDayOption(
                                user,
                                onlyExecutionDay,
                                selectedDayIds,
                                false,
                              )
                            : null}
                        </div>

                        {!singleExecutionDay ? (
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            {executionDays.map((day) =>
                              renderExecutionDayOption(
                                user,
                                day,
                                selectedDayIds,
                                true,
                              ),
                            )}
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </DialogBody>

        <DialogFooter className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p
            data-execution-team-selected-summary="true"
            className="min-w-0 text-xs font-semibold text-zinc-500"
          >
            {selectedPeopleCount === 0
              ? 'Nenhuma pessoa selecionada'
              : `${selectedPeopleCount} pessoa(s) selecionada(s)`}
          </p>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-full sm:w-auto"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancelar
            </Button>
            {executionDays.length > 0 ? (
              <Button
                type="button"
                data-execution-team-save="true"
                className="min-h-11 w-full bg-blue-600 text-white hover:bg-blue-700 sm:w-auto"
                disabled={
                  !canEdit || saving || loadingUsers || users.length === 0
                }
                onClick={() => void handleSave()}
              >
                {saving ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Check className="size-4" />
                )}
                Salvar equipe de execução
              </Button>
            ) : null}
          </div>
        </DialogFooter>
      </DialogContent>
      </Dialog>

      <TeamPlanConfirmDialog
        open={Boolean(pendingConfirmEvaluation)}
        eventTypeName={
          event.eventTypeName ||
          event.suggestedTeam?.eventTypeName ||
          'Tipo de evento'
        }
        eventComplexityName={
          event.eventComplexityName ??
          event.suggestedTeam?.eventComplexityName ??
          'Não informada'
        }
        evaluation={pendingConfirmEvaluation}
        saving={saving}
        onBackToAdjust={() => setPendingConfirmEvaluation(null)}
        onConfirmSave={() => void handleConfirmPlanSave()}
      />
    </>
  );
}

function AssignmentCard({
  assignment,
  isTravel,
  canEdit,
  onUpdate,
  onOpenFunctionPicker,
  onRemove,
}: {
  assignment: EventTeamBoardAssignment;
  isTravel: boolean;
  canEdit: boolean;
  onUpdate: (
    assignment: EventTeamBoardAssignment,
    patch: EventTeamAssignmentUpdateRequest,
  ) => Promise<boolean>;
  onOpenFunctionPicker: () => void;
  onRemove: (assignment: EventTeamBoardAssignment) => void;
}) {
  const currentFunction =
    assignment.eligibleFunctions.find(
      (fn) => fn.id === assignment.jobFunctionId,
    ) ?? null;
  const roleLabel =
    assignment.roleLabel || currentFunction?.label || 'Sem função';
  const technicalRoleLabel =
    assignment.technicalJobRoleName ?? 'Técnico de execução';
  const isAbsent =
    assignment.isAbsent || assignment.attendanceStatus === 'ABSENT';
  const isLate =
    !isAbsent &&
    assignment.attendanceStatus === 'PRESENT' &&
    assignment.isLate &&
    assignment.lateMinutes >= 1;
  const lateLabel = isLate
    ? formatAttendanceLateLabel(assignment.lateMinutes)
    : null;

  return (
    <div
      data-team-person-card={assignment.id}
      data-assignment-id={assignment.id}
      data-user-id={assignment.userId}
      data-team-technical-assignment={
        assignment.isTechnicalExecution ? 'true' : undefined
      }
      data-team-attendance-absent={isAbsent ? 'true' : 'false'}
      data-team-attendance-late={isLate ? 'true' : 'false'}
      data-late-minutes={isLate ? assignment.lateMinutes : undefined}
      className={cn(
        'min-w-0 rounded-2xl border p-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]',
        isAbsent
          ? 'border-red-300 bg-red-50/40'
          : assignment.isTechnicalExecution
            ? 'border-blue-200/80 bg-blue-50/40'
            : 'border-black/[0.08] bg-white',
      )}
    >
      <div className="flex min-w-0 items-start gap-2">
        <span
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold',
            isAbsent
              ? 'border-red-300 bg-red-100 text-red-800'
              : 'border-amber-200/80 bg-amber-50 text-amber-900',
          )}
        >
          {initials(assignment.userName)}
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span
              className={cn(
                'text-xs font-bold break-words',
                isAbsent ? 'text-red-800' : 'text-zinc-900',
              )}
            >
              {assignment.userName}
            </span>
            <AgendaWarningTags warnings={assignment.agendaWarnings} />
            {assignment.addedByCoordinator ? (
              <span
                data-team-assignment-added-by-coordinator="true"
                className="inline-flex items-center rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10px] leading-3 font-semibold text-violet-900"
              >
                Adicionado em campo
              </span>
            ) : null}
            {assignment.attendanceStatus === 'PRESENT' ? (
              <span
                data-team-attendance-status="PRESENT"
                className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] leading-3 font-bold text-emerald-800"
              >
                Presente
              </span>
            ) : isAbsent ? (
              <span
                data-team-attendance-status="ABSENT"
                className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-100 px-2 py-0.5 text-[10px] leading-3 font-bold text-red-800"
              >
                <UserX className="size-2.5 shrink-0" aria-hidden="true" />
                Faltou
              </span>
            ) : null}
            {isLate && lateLabel ? (
              <span
                data-team-attendance-late-badge="true"
                title={`Presença marcada com atraso de ${assignment.lateMinutes} minuto(s).`}
                className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] leading-3 font-bold text-amber-900"
              >
                <Clock className="size-2.5 shrink-0" aria-hidden="true" />
                {lateLabel}
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {canEdit ? (
              <button
                type="button"
                onClick={onOpenFunctionPicker}
                title="Clique para selecionar a função"
                aria-label={`Alterar função de ${assignment.userName}`}
                aria-haspopup="dialog"
                data-team-role-label="true"
                className="inline-flex min-h-6 cursor-pointer items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] leading-3 font-bold tracking-wide text-amber-950 uppercase transition-colors hover:bg-amber-100 focus-visible:ring-2 focus-visible:ring-amber-400/50 focus-visible:outline-none"
              >
                {roleLabel.toUpperCase()}
                <RefreshCw className="size-2.5" />
              </button>
            ) : (
              <span
                data-team-role-label="true"
                className="inline-flex items-center rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] leading-3 font-bold tracking-wide text-zinc-600 uppercase"
              >
                {roleLabel.toUpperCase()}
              </span>
            )}
            {assignment.isTechnicalExecution ? (
              <span
                data-team-technical-role-tag="true"
                data-technical-job-role-name={technicalRoleLabel}
                className="inline-flex max-w-full items-center gap-1 rounded-full border border-blue-300/80 bg-blue-100/70 px-2 py-0.5 text-[10px] leading-3 font-bold whitespace-normal text-blue-950"
              >
                <Wrench className="size-2.5 shrink-0" />
                {technicalRoleLabel}
              </span>
            ) : null}
          </div>
        </div>
        {canEdit ? (
          <button
            type="button"
            onClick={() => onRemove(assignment)}
            aria-label={`Remover ${assignment.userName} da etapa`}
            title="Remover pessoa da etapa"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-rose-50 hover:text-rose-700"
          >
            <X className="size-3.5" />
          </button>
        ) : null}
      </div>

      {isAbsent ? (
        <div
          data-team-attendance-absent-alert="true"
          className="mt-2.5 flex min-w-0 items-start gap-1.5 rounded-xl border border-red-300 bg-red-50 px-2.5 py-2 text-[11px] leading-4 font-bold text-red-800"
        >
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">
            Faltou nesta etapa — valores zerados
          </span>
        </div>
      ) : null}

      <div
        data-team-values-grid="true"
        data-team-values-zeroed={isAbsent ? 'true' : 'false'}
        className={cn(
          'mt-2.5 grid min-w-0 gap-2',
          isTravel ? 'grid-cols-3' : 'grid-cols-2',
        )}
      >
        <div className="min-w-0 space-y-1">
          <Label
            htmlFor={`assignment-fee-${assignment.id}`}
            className={cn(
              'text-[10px] font-semibold tracking-wide uppercase',
              isAbsent ? 'text-red-700' : 'text-zinc-500',
            )}
          >
            Cachê
          </Label>
          <InlineMoneyField
            id={`assignment-fee-${assignment.id}`}
            valueCents={isAbsent ? 0 : assignment.feeCents}
            onCommit={(cents) => onUpdate(assignment, { feeCents: cents })}
            disabled={!canEdit || isAbsent}
          />
        </div>
        {isTravel ? (
          <div className="min-w-0 space-y-1" data-team-travel-field="true">
            <Label
              htmlFor={`assignment-travel-${assignment.id}`}
              className={cn(
                'text-[10px] font-semibold tracking-wide uppercase',
                isAbsent ? 'text-red-700' : 'text-zinc-500',
              )}
            >
              Viagem
            </Label>
            <InlineMoneyField
              id={`assignment-travel-${assignment.id}`}
              valueCents={isAbsent ? 0 : assignment.travelExtraCents}
              onCommit={(cents) =>
                onUpdate(assignment, { travelExtraCents: cents })
              }
              disabled={!canEdit || isAbsent}
            />
          </div>
        ) : null}
        <div className="min-w-0 space-y-1">
          <Label
            htmlFor={`assignment-other-${assignment.id}`}
            className={cn(
              'text-[10px] font-semibold tracking-wide uppercase',
              isAbsent ? 'text-red-700' : 'text-zinc-500',
            )}
          >
            Variável
          </Label>
          <InlineMoneyField
            id={`assignment-other-${assignment.id}`}
            valueCents={isAbsent ? 0 : assignment.otherExtraCents}
            onCommit={(cents) =>
              onUpdate(assignment, { otherExtraCents: cents })
            }
            disabled={!canEdit || isAbsent}
          />
        </div>
      </div>

      <div className="mt-2 space-y-1">
        <Label
          htmlFor={`assignment-notes-${assignment.id}`}
          className="text-[10px] font-semibold tracking-wide text-zinc-500 uppercase"
        >
          OBS.:
        </Label>
        <InlineNotesField
          id={`assignment-notes-${assignment.id}`}
          value={assignment.notes}
          onCommit={(notes) => onUpdate(assignment, { notes })}
          disabled={!canEdit}
        />
      </div>
    </div>
  );
}

function StageDayCard({
  day,
  isTravel,
  canEdit,
  onSaveDay,
  onDeleteDay,
  onUpdateAssignment,
  onOpenAssignmentFunctionPicker,
  onRemoveAssignment,
}: {
  day: EventTeamBoardDay;
  isTravel: boolean;
  canEdit: boolean;
  onSaveDay: (
    day: EventTeamBoardDay,
    patch: EventTeamDayUpdateRequest,
  ) => Promise<boolean>;
  onDeleteDay: (day: EventTeamBoardDay) => Promise<boolean>;
  onUpdateAssignment: (
    assignment: EventTeamBoardAssignment,
    patch: EventTeamAssignmentUpdateRequest,
  ) => Promise<boolean>;
  onOpenAssignmentFunctionPicker: (
    assignment: EventTeamBoardAssignment,
  ) => void;
  onRemoveAssignment: (assignment: EventTeamBoardAssignment) => Promise<boolean>;
}) {
  const { showValidationAlert } = useValidationAlert();
  const [editing, setEditing] = useState(false);
  const [editDate, setEditDate] = useState(day.workDate);
  const [editStart, setEditStart] = useState(day.startTime ?? '');
  const [editEnd, setEditEnd] = useState(day.endTime ?? '');
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const stageLabel = EVENT_TEAM_STAGE_LABELS[day.stageType];
  const dateLabel = formatDateBr(day.workDate);

  function startEditing() {
    setEditDate(day.workDate);
    setEditStart(day.startTime ?? '');
    setEditEnd(day.endTime ?? '');
    setEditError(null);
    setEditing(true);
  }

  async function handleSave() {
    if (!canEdit || saving) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(editDate)) {
      setEditError('Informe a data da etapa.');
      return;
    }
    const parsedStart = parseTimeInput(editStart);
    if (!parsedStart.ok) {
      setEditError('Use o formato HH:MM para o horário de início.');
      return;
    }
    const parsedEnd = parseTimeInput(editEnd);
    if (!parsedEnd.ok) {
      setEditError('Use o formato HH:MM para o horário de fim.');
      return;
    }

    setSaving(true);
    setEditError(null);
    try {
      const ok = await onSaveDay(day, {
        workDate: editDate,
        startTime: parsedStart.value,
        endTime: parsedEnd.value,
      });
      if (ok) setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  async function performDelete() {
    if (!canEdit || deleting) return;
    setDeleting(true);
    try {
      await onDeleteDay(day);
    } finally {
      setDeleting(false);
    }
  }

  async function handleDelete() {
    if (!canEdit || deleting) return;
    if (day.assignments.length > 0) {
      setConfirmDeleteOpen(true);
      return;
    }
    await performDelete();
  }

  const theme = STAGE_THEME[day.stageType];
  const peopleCountLabel = `${day.assignments.length} ${
    day.assignments.length === 1 ? 'pessoa' : 'pessoas'
  }`;
  const regularAssignments = day.assignments.filter(
    (assignment) => !assignment.isTechnicalExecution,
  );
  const technicalAssignments = day.assignments.filter(
    (assignment) => assignment.isTechnicalExecution,
  );
  const stageSubtotalCents = day.assignments.reduce(
    (sum, assignment) =>
      sum +
      (assignment.feeCents ?? 0) +
      (assignment.travelExtraCents ?? 0) +
      (assignment.otherExtraCents ?? 0),
    0,
  );
  const timeLabel = day.startTime
    ? `${day.startTime}${day.endTime ? ` – ${day.endTime}` : ''}`
    : day.endTime
      ? `até ${day.endTime}`
      : '';

  return (
    <>
    <article
      data-team-day-card={day.id}
      data-stage-type={day.stageType}
      data-work-date={day.workDate}
      className={cn(
        'min-w-0 overflow-hidden rounded-2xl border bg-white shadow-xs',
        theme.frame,
      )}
    >
      <header
        data-team-stage-header={day.stageType}
        className={cn(
          'flex min-w-0 flex-wrap items-start justify-between gap-2 px-3 py-2.5',
          theme.header,
        )}
      >
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <span
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-xl border',
              theme.icon,
            )}
          >
            <CalendarDays className="size-4" />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <p className="text-sm font-bold break-words text-zinc-900">
                {stageLabel}
              </p>
              <span
                data-team-stage-people-count="true"
                className={cn(
                  'sv-stencil inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] leading-3 font-bold',
                  theme.count,
                )}
              >
                {peopleCountLabel}
              </span>
              {day.addedByCoordinator ? (
                <span
                  data-team-day-added-by-coordinator="true"
                  className="inline-flex items-center rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10px] leading-3 font-semibold text-violet-900"
                >
                  Adicionado em campo
                </span>
              ) : null}
              {day.finishedAt ? (
                <span
                  data-team-stage-status="FINISHED"
                  className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] leading-3 font-bold text-emerald-800"
                >
                  Finalizada
                </span>
              ) : day.startedAt ? (
                <span
                  data-team-stage-status="STARTED"
                  className="inline-flex items-center rounded-full border border-sky-300 bg-sky-50 px-2 py-0.5 text-[10px] leading-3 font-bold text-sky-800"
                >
                  Iniciada
                </span>
              ) : null}
            </div>
            <p className="flex flex-wrap items-center gap-1 text-xs font-semibold text-zinc-700">
              <Clock className="size-3.5 shrink-0" />
              <span>{dateLabel}</span>
              {timeLabel ? (
                <span className="font-bold text-zinc-900">· {timeLabel}</span>
              ) : null}
            </p>
          </div>
        </div>
        {canEdit ? (
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={startEditing}
              disabled={saving || deleting || editing}
              aria-label={`Editar ${stageLabel} de ${dateLabel}`}
              title="Editar data/horário da etapa"
              className="flex size-8 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-white/80 hover:text-zinc-900 disabled:opacity-40"
            >
              <Edit3 className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void handleDelete()}
              disabled={saving || deleting}
              aria-label={`Excluir ${stageLabel} de ${dateLabel}`}
              title="Excluir etapa"
              className="flex size-8 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-white/80 hover:text-rose-700 disabled:opacity-40"
            >
              {deleting ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Trash2 className="size-3.5" />
              )}
            </button>
          </div>
        ) : null}
      </header>

      <div
        data-team-stage-body={day.stageType}
        className={cn('space-y-2.5 p-3', theme.body)}
      >
      {editing ? (
        <div
          data-team-day-edit-form={day.id}
          className="space-y-2 rounded-xl border border-black/[0.06] bg-white/90 p-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
        >
          <div className="space-y-1">
            <Label
              htmlFor={`edit-day-date-${day.id}`}
              className="text-[11px] text-zinc-600"
            >
              Data *
            </Label>
            <DatePicker
              id={`edit-day-date-${day.id}`}
              value={editDate}
              onChange={setEditDate}
              placeholder="Selecionar data"
              allowClear={false}
              disabled={!canEdit || saving}
              aria-label="Data da etapa *"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="min-w-0 space-y-1">
              <Label
                htmlFor={`edit-day-start-${day.id}`}
                className="text-[11px] text-zinc-600"
              >
                Início
              </Label>
              <Input
                id={`edit-day-start-${day.id}`}
                value={editStart}
                onChange={(event) =>
                  setEditStart(maskTimeInput(event.target.value))
                }
                onBlur={() => {
                  const parsed = parseTimeInput(editStart);
                  if (!parsed.ok) {
                    showValidationAlert({
                      tone: 'error',
                      title: 'Horário inválido',
                      messages: ['Use o formato HH:MM.'],
                    });
                  }
                }}
                placeholder="HH:MM"
                inputMode="numeric"
                maxLength={5}
                disabled={!canEdit || saving}
                className="h-9 min-w-0 text-xs"
              />
            </div>
            <div className="min-w-0 space-y-1">
              <Label
                htmlFor={`edit-day-end-${day.id}`}
                className="text-[11px] text-zinc-600"
              >
                Fim
              </Label>
              <Input
                id={`edit-day-end-${day.id}`}
                value={editEnd}
                onChange={(event) =>
                  setEditEnd(maskTimeInput(event.target.value))
                }
                placeholder="HH:MM"
                inputMode="numeric"
                maxLength={5}
                disabled={!canEdit || saving}
                className="h-9 min-w-0 text-xs"
              />
            </div>
          </div>
          {editError ? (
            <p className="text-[11px] text-rose-700">{editError}</p>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-xl bg-white"
              onClick={() => setEditing(false)}
              disabled={saving}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              className="rounded-xl"
              onClick={() => void handleSave()}
              disabled={saving}
            >
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : null}
              Salvar etapa
            </Button>
          </div>
        </div>
      ) : null}

      {day.assignments.length === 0 ? (
        <p className="rounded-xl border border-dashed border-black/[0.08] bg-white/75 px-3 py-3 text-center text-[11px] text-zinc-500">
          Nenhuma pessoa vinculada nesta etapa.
        </p>
      ) : (
        <div className="space-y-2.5">
          {regularAssignments.length > 0 ? (
            <div
              data-team-regular-section={day.id}
              className="space-y-2.5"
            >
              {regularAssignments.map((assignment) => (
                <AssignmentCard
                  key={assignment.id}
                  assignment={assignment}
                  isTravel={isTravel}
                  canEdit={canEdit}
                  onUpdate={onUpdateAssignment}
                  onOpenFunctionPicker={() =>
                    onOpenAssignmentFunctionPicker(assignment)
                  }
                  onRemove={(item) => void onRemoveAssignment(item)}
                />
              ))}
            </div>
          ) : null}

          {technicalAssignments.length > 0 ? (
            <section
              data-team-technical-section={day.id}
              className="space-y-2.5 border-t border-black/[0.08] pt-2.5"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <h4 className="text-[11px] font-bold tracking-wide text-blue-950">
                  Equipe técnica de execução
                </h4>
                <span
                  data-team-technical-count={technicalAssignments.length}
                  className="sv-stencil inline-flex items-center rounded-full border border-blue-200/80 bg-blue-100/70 px-2 py-0.5 text-[10px] leading-3 font-bold text-blue-900"
                >
                  {technicalAssignments.length}
                </span>
              </div>
              {technicalAssignments.map((assignment) => (
                <AssignmentCard
                  key={assignment.id}
                  assignment={assignment}
                  isTravel={isTravel}
                  canEdit={canEdit}
                  onUpdate={onUpdateAssignment}
                  onOpenFunctionPicker={() =>
                    onOpenAssignmentFunctionPicker(assignment)
                  }
                  onRemove={(item) => void onRemoveAssignment(item)}
                />
              ))}
            </section>
          ) : null}
        </div>
      )}
      </div>

      <footer
        data-team-stage-footer={day.stageType}
        className={cn(
          'flex min-w-0 flex-wrap items-center justify-between gap-2 border-t px-3 py-1.5 text-[10px]',
          theme.footer,
        )}
      >
        <span className="font-mono font-semibold tracking-wider uppercase">
          Fim da etapa
        </span>
        <span className="font-medium">
          {peopleCountLabel}
          {day.assignments.length > 0
            ? ` · Subtotal ${formatCurrencyCents(stageSubtotalCents)}`
            : ''}
        </span>
      </footer>
    </article>
    <ActionConfirmDialog
      open={confirmDeleteOpen}
      onOpenChange={setConfirmDeleteOpen}
      title={`Excluir ${stageLabel} de ${dateLabel}?`}
      description={`Esta etapa possui ${day.assignments.length} pessoa(s) vinculada(s). A exclusão remove a etapa e seus vínculos.`}
      confirmLabel="Excluir etapa"
      tone="destructive"
      onConfirm={performDelete}
    />
    </>
  );
}

function EventTeamColumn({
  event,
  canEdit,
  onOpenCoordinator,
  onSaveCoordinatorFee,
  onToggleTravel,
  onCreateDay,
  onUpdateDay,
  onDeleteDay,
  onOpenTeamPicker,
  onOpenExecutionTeam,
  onUpdateAssignment,
  onOpenAssignmentFunctionPicker,
  onRemoveAssignment,
}: {
  event: EventTeamBoardEvent;
  canEdit: boolean;
  onOpenCoordinator: (event: EventTeamBoardEvent) => void;
  onSaveCoordinatorFee: (
    event: EventTeamBoardEvent,
    cents: number | null,
  ) => Promise<boolean>;
  onToggleTravel: (event: EventTeamBoardEvent, next: boolean) => void;
  onCreateDay: (
    event: EventTeamBoardEvent,
    input: EventTeamDayCreateRequest,
  ) => Promise<boolean>;
  onUpdateDay: (
    event: EventTeamBoardEvent,
    day: EventTeamBoardDay,
    patch: EventTeamDayUpdateRequest,
  ) => Promise<boolean>;
  onDeleteDay: (
    event: EventTeamBoardEvent,
    day: EventTeamBoardDay,
  ) => Promise<boolean>;
  onOpenTeamPicker: (event: EventTeamBoardEvent) => void;
  onOpenExecutionTeam: (event: EventTeamBoardEvent) => void;
  onUpdateAssignment: (
    event: EventTeamBoardEvent,
    assignment: EventTeamBoardAssignment,
    patch: EventTeamAssignmentUpdateRequest,
  ) => Promise<boolean>;
  onOpenAssignmentFunctionPicker: (
    event: EventTeamBoardEvent,
    day: EventTeamBoardDay,
    assignment: EventTeamBoardAssignment,
  ) => void;
  onRemoveAssignment: (
    event: EventTeamBoardEvent,
    assignment: EventTeamBoardAssignment,
  ) => Promise<boolean>;
}) {
  const [selectedStage, setSelectedStage] =
    useState<EventTeamStageType | null>(null);
  const [stageDate, setStageDate] = useState('');
  const [stageStartTime, setStageStartTime] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [creatingDay, setCreatingDay] = useState(false);

  const stageTotalCents =
    event.summary.stageFeesCents +
    event.summary.travelExtrasCents +
    event.summary.otherExtrasCents;
  const loadingTime = formatTimeSaoPaulo(event.loadingAt);
  const unloadingTime = formatTimeSaoPaulo(event.unloadingAt);

  async function handleAddStage() {
    if (!canEdit || !selectedStage || creatingDay) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(stageDate)) {
      setAddError('Informe a data da etapa.');
      return;
    }
    const parsedTime = parseTimeInput(stageStartTime);
    if (!parsedTime.ok) {
      setAddError('Use o formato HH:MM para a hora de início.');
      return;
    }

    setCreatingDay(true);
    setAddError(null);
    try {
      const ok = await onCreateDay(event, {
        stageType: selectedStage,
        workDate: stageDate,
        startTime: parsedTime.value,
      });
      if (ok) {
        setSelectedStage(null);
        setStageDate('');
        setStageStartTime('');
      }
    } finally {
      setCreatingDay(false);
    }
  }

  return (
    <article
      data-team-event-column={event.eventId}
      data-event-code={event.code}
      data-event-name={event.name}
      data-has-team={event.summary.hasTeam ? 'true' : 'false'}
      data-is-travel={event.isTravel ? 'true' : 'false'}
      className={cn(
        'flex w-[340px] min-w-[340px] shrink-0 flex-col overflow-hidden rounded-3xl border bg-white shadow-sm sm:w-[360px] sm:min-w-[360px]',
        event.isTravel
          ? 'border-amber-300/80 ring-1 ring-amber-200/50'
          : !event.summary.hasTeam
            ? 'border-amber-200/90 bg-gradient-to-b from-amber-50/20 via-white to-white'
            : 'border-emerald-200/80',
      )}
    >
      <header
        data-team-event-header="true"
        className="space-y-2.5 border-b border-zinc-200/80 bg-gradient-to-br from-amber-50/60 via-white to-white p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
            {event.code}
          </span>
          <span className="text-[11px] font-semibold text-zinc-600">
            {formatWeekdayDate(event.eventDate)}
          </span>
        </div>

        <h3 className="text-base leading-snug font-bold break-words text-zinc-900">
          {event.name}
        </h3>

        {event.eventLineName ? (
          <div className="min-w-0">
            <span
              data-event-line-pill="true"
              title="Linha do evento"
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-amber-200/80 bg-white/85 px-2 py-0.5 text-[10px] leading-4 font-semibold text-amber-900 shadow-2xs"
            >
              <Tag className="size-3 shrink-0 text-amber-600" />
              <span className="truncate">{event.eventLineName}</span>
            </span>
          </div>
        ) : null}

        <div className="space-y-1 text-xs text-zinc-600">
          <p className="flex min-w-0 items-start gap-1.5">
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
            <span className="min-w-0 break-words">{event.eventTypeName}</span>
          </p>
          <p className="flex min-w-0 items-start gap-1.5">
            <MapPin className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
            <span
              className="min-w-0 break-words"
              title={event.venue?.addressFormatted}
            >
              {event.venue?.name ?? 'Local não vinculado'}
            </span>
          </p>
        </div>

        <div className="flex min-w-0 items-center gap-2 rounded-xl border border-zinc-200/80 bg-white/80 px-2.5 py-2">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-amber-200/70 bg-amber-50 text-amber-700">
            <UserRound className="size-3.5" />
          </span>
          <p className="min-w-0 text-xs text-zinc-600">
            <span className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Produtor:{' '}
            </span>
            <span className="font-semibold break-words text-zinc-900">
              {event.producer?.name ?? 'Sem produtor'}
            </span>
          </p>
        </div>

        {loadingTime || unloadingTime ? (
          <p className="text-[10px] leading-4 text-zinc-400">
            Janela logística
            {loadingTime ? ` · saída ${loadingTime}` : ''}
            {unloadingTime ? ` · retorno ${unloadingTime}` : ''}
          </p>
        ) : null}
      </header>

      <div className="space-y-3 p-3.5">
        <section
          data-team-coordinator-section="true"
          className="space-y-2.5 rounded-2xl border border-zinc-200/80 bg-[#faf9f6]/85 p-3"
        >
          <div className="flex min-w-0 items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold break-words text-zinc-900">
                <span className="font-normal text-zinc-500">Coordenador: </span>
                {event.coordinator?.userName ?? 'Não definido'}
              </p>
              {event.coordinator?.roleLabel ? (
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  {event.coordinator.roleLabel}
                </p>
              ) : null}
            </div>
            {canEdit ? (
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                data-open-coordinator={event.eventId}
                aria-label={`Selecionar coordenador de ${event.name}`}
                title="Selecionar ou trocar coordenador"
                onClick={() => onOpenCoordinator(event)}
                className="shrink-0 rounded-xl bg-white"
              >
                <UserRound className="size-3.5" />
              </Button>
            ) : null}
          </div>

          <div className="space-y-1">
            <Label
              htmlFor={`coord-fee-${event.eventId}`}
              className="text-[11px] text-zinc-600"
            >
              Cachê coord.
            </Label>
            <InlineMoneyField
              id={`coord-fee-${event.eventId}`}
              valueCents={event.coordinator?.feeCents ?? null}
              onCommit={(cents) => onSaveCoordinatorFee(event, cents)}
              disabled={!canEdit || !event.coordinator}
              placeholder={event.coordinator ? '0,00' : '—'}
            />
          </div>
        </section>

        <section
          data-team-travel-section="true"
          className={cn(
            'flex min-w-0 items-center justify-between gap-3 rounded-2xl border p-3',
            event.isTravel
              ? 'border-amber-300/80 bg-amber-50/60'
              : 'border-zinc-200/80 bg-white',
          )}
        >
          <div className="min-w-0">
            <Label
              htmlFor={`event-travel-switch-${event.eventId}`}
              className="text-xs font-semibold text-zinc-900"
            >
              Esse evento é viagem?
            </Label>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Status:{' '}
              <strong
                className={event.isTravel ? 'text-amber-900' : 'text-zinc-700'}
              >
                {event.isTravel ? 'Sim' : 'Não'}
              </strong>
            </p>
          </div>
          <Switch
            id={`event-travel-switch-${event.eventId}`}
            checked={event.isTravel}
            onCheckedChange={(checked) => onToggleTravel(event, checked)}
            disabled={!canEdit}
            aria-label={`Esse evento é viagem? ${event.name}`}
            data-event-travel-switch={event.eventId}
          />
        </section>

        <section data-team-add-stage-section="true" className="space-y-2">
          <div className="grid grid-cols-3 gap-1.5">
            {EVENT_TEAM_STAGE_TYPES.map((stageType) => {
              const selected = selectedStage === stageType;
              return (
                <button
                  key={stageType}
                  type="button"
                  data-add-stage-trigger={stageType}
                  aria-pressed={selected}
                  onClick={() => {
                    if (!canEdit) return;
                    setAddError(null);
                    setSelectedStage((current) =>
                      current === stageType ? null : stageType,
                    );
                  }}
                  disabled={!canEdit}
                  className={cn(
                    'inline-flex min-h-9 items-center justify-center rounded-xl border px-1.5 py-1.5 text-center text-[11px] leading-3 font-semibold transition-colors sm:text-xs',
                    selected
                      ? 'border-amber-400 bg-amber-50 text-amber-950 shadow-2xs'
                      : 'border-zinc-200/90 bg-white text-zinc-600 hover:border-amber-300 hover:text-zinc-900',
                  )}
                >
                  {EVENT_TEAM_STAGE_LABELS[stageType]}
                </button>
              );
            })}
          </div>

          {selectedStage ? (
            <div
              data-add-stage-panel={selectedStage}
              className="space-y-2 rounded-2xl border border-amber-200/80 bg-amber-50/35 p-3"
            >
              <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_100px]">
                <div className="min-w-0 space-y-1">
                  <Label
                    htmlFor={`add-stage-date-${event.eventId}`}
                    className="text-[11px] text-zinc-600"
                  >
                    Data *
                  </Label>
                  <DatePicker
                    id={`add-stage-date-${event.eventId}`}
                    value={stageDate}
                    onChange={setStageDate}
                    placeholder="Selecionar data"
                    allowClear={false}
                    disabled={!canEdit || creatingDay}
                    aria-label="Data da etapa *"
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <Label
                    htmlFor={`add-stage-time-${event.eventId}`}
                    className="text-[11px] text-zinc-600"
                  >
                    Hora de início
                  </Label>
                  <Input
                    id={`add-stage-time-${event.eventId}`}
                    value={stageStartTime}
                    onChange={(eventInput) =>
                      setStageStartTime(maskTimeInput(eventInput.target.value))
                    }
                    placeholder="HH:MM"
                    inputMode="numeric"
                    maxLength={5}
                    disabled={!canEdit || creatingDay}
                    className="h-9 min-w-0 text-xs"
                  />
                </div>
              </div>
              {addError ? (
                <p className="text-[11px] text-rose-700">{addError}</p>
              ) : null}
              <Button
                type="button"
                size="sm"
                data-add-stage-submit={selectedStage}
                aria-label={`Adicionar etapa: Adicionar ${EVENT_TEAM_STAGE_LABELS[selectedStage]}`}
                className="w-full rounded-xl"
                disabled={!canEdit || creatingDay}
                onClick={() => void handleAddStage()}
              >
                {creatingDay ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Plus className="size-3.5" />
                )}
                Adicionar {EVENT_TEAM_STAGE_LABELS[selectedStage]}
              </Button>
            </div>
          ) : null}
        </section>

        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-1">
          <div className="flex items-center gap-1.5">
            <h3 className="text-sm font-bold text-zinc-900">Etapas</h3>
            <span className="sv-stencil rounded-full bg-[#efede7] px-2 py-0.5 text-[10px] font-bold text-zinc-700">
              {event.days.length}
            </span>
          </div>
          {canEdit ? (
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-open-execution-team={event.eventId}
                className="min-h-10 rounded-xl border-blue-300 bg-blue-50 text-blue-950 hover:bg-blue-100 md:min-h-8"
                onClick={() => onOpenExecutionTeam(event)}
              >
                <Wrench className="size-3.5" />
                Equipe de execução
              </Button>
              <Button
                type="button"
                size="sm"
                data-define-team-button={event.eventId}
                className="min-h-10 rounded-xl bg-amber-500 text-amber-950 shadow-xs hover:bg-amber-400 md:min-h-8"
                onClick={() => onOpenTeamPicker(event)}
              >
                <UsersRound className="size-3.5" />
                Definir equipe
              </Button>
            </div>
          ) : null}
        </div>

        {event.days.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] px-3 py-4 text-center text-xs text-zinc-500">
            Nenhuma etapa criada neste evento.
          </p>
        ) : (
          <div className="space-y-4">
            {event.days.map((day) => (
              <StageDayCard
                key={day.id}
                day={day}
                isTravel={event.isTravel}
                canEdit={canEdit}
                onSaveDay={(dayItem, patch) => onUpdateDay(event, dayItem, patch)}
                onDeleteDay={(dayItem) => onDeleteDay(event, dayItem)}
                onUpdateAssignment={(assignment, patch) =>
                  onUpdateAssignment(event, assignment, patch)
                }
                onOpenAssignmentFunctionPicker={(assignment) =>
                  onOpenAssignmentFunctionPicker(event, day, assignment)
                }
                onRemoveAssignment={(assignment) =>
                  onRemoveAssignment(event, assignment)
                }
              />
            ))}
          </div>
        )}
      </div>

      <footer className="mt-auto border-t border-zinc-200/80 bg-[#faf9f6] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-zinc-600">
            Total previsto
          </span>
          <strong className="sv-stencil text-sm font-bold text-zinc-900">
            {formatCurrencyCents(event.summary.grandTotalCents)}
          </strong>
        </div>
        <p className="mt-0.5 text-[10px] text-zinc-500">
          Coordenador: {formatCurrencyCents(event.summary.coordinatorFeeCents)} ·
          Etapas: {formatCurrencyCents(stageTotalCents)}
        </p>
      </footer>
    </article>
  );
}

export function TeamsKanbanBoard({
  focusEventId,
  onClearFocus,
}: {
  focusEventId?: string | null;
  onClearFocus?: () => void;
}) {
  const canEdit = usePermission('logistics:manage');
  const { showValidationAlert } = useValidationAlert();
  const [boardEvents, setBoardEvents] = useState<EventTeamBoardEvent[] | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('ALL');
  const [includePast, setIncludePast] = useState(false);
  const [eventLines, setEventLines] = useState<EventTeamEventLineOption[]>([]);
  const [eventLinesLoading, setEventLinesLoading] = useState(true);
  const [eventLinesError, setEventLinesError] = useState<string | null>(null);
  const [eventLineFilterOpen, setEventLineFilterOpen] = useState(false);
  const [eventLineSearch, setEventLineSearch] = useState('');
  const [selectedEventLineIds, setSelectedEventLineIds] = useState<string[]>(
    [],
  );
  const eventLinePopoverRef = useRef<HTMLDivElement | null>(null);
  const [coordinatorDialogEventId, setCoordinatorDialogEventId] = useState<
    string | null
  >(null);
  const [teamPickerEventId, setTeamPickerEventId] = useState<string | null>(
    null,
  );
  const [executionTeamEventId, setExecutionTeamEventId] = useState<
    string | null
  >(null);
  const [allJobFunctions, setAllJobFunctions] = useState<
    EventTeamEligibleFunction[]
  >([]);
  const [functionPickerTarget, setFunctionPickerTarget] = useState<{
    eventId: string;
    dayId: string;
    assignmentId: string;
  } | null>(null);
  const [pendingTravel, setPendingTravel] = useState<{
    eventId: string;
    nextIsTravel: boolean;
  } | null>(null);
  const [travelSaving, setTravelSaving] = useState(false);
  const [travelError, setTravelError] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [boardScrollWidth, setBoardScrollWidth] = useState(0);
  const [boardClientWidth, setBoardClientWidth] = useState(0);
  const kanbanBoardRef = useRef<HTMLDivElement | null>(null);
  const kanbanContentRef = useRef<HTMLDivElement | null>(null);
  const kanbanTopScrollRef = useRef<HTMLDivElement | null>(null);
  const panStateRef = useRef<{
    startX: number;
    startY: number;
    startScrollLeft: number;
    startScrollTop: number;
    verticalScroller: HTMLElement;
    active: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const panListenersRef = useRef<{
    move: (event: MouseEvent) => void;
    end: () => void;
  } | null>(null);
  const previousBodyUserSelectRef = useRef('');
  const boardRequestIdRef = useRef(0);

  const loadEventLines = useCallback(async () => {
    setEventLinesLoading(true);
    setEventLinesError(null);
    try {
      const lines = await getLogisticsEventLines();
      setEventLines(sortByPtBrName(lines));
    } catch (caught) {
      setEventLinesError(getErrorMessage(caught));
    } finally {
      setEventLinesLoading(false);
    }
  }, []);

  const loadBoard = useCallback(
    async (silent = false) => {
      const requestId = boardRequestIdRef.current + 1;
      boardRequestIdRef.current = requestId;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const response = await getEventTeamBoard({
          search: debouncedSearch.trim() || undefined,
          includePast,
          eventId: focusEventId || undefined,
          eventLineIds:
            selectedEventLineIds.length > 0 ? selectedEventLineIds : undefined,
        });
        if (requestId !== boardRequestIdRef.current) return;
        setBoardEvents(response.events);
        setAllJobFunctions(response.allJobFunctions);
      } catch (caught) {
        if (requestId !== boardRequestIdRef.current) return;
        const message = getErrorMessage(caught);
        if (silent) {
          setActionError(message);
        } else {
          setError(message);
        }
      } finally {
        if (requestId === boardRequestIdRef.current && !silent) {
          setLoading(false);
        }
      }
    },
    [debouncedSearch, includePast, focusEventId, selectedEventLineIds],
  );

  useEffect(() => {
    void loadBoard(false);
  }, [loadBoard]);

  useRealtimeSubscription({
    domains: ['logistics_team', 'events', 'equipment_lists'],
    debounceMs: 200,
    onEvent: () => {
      void loadBoard(true);
    },
  });

  useEffect(() => {
    void loadEventLines();
  }, [loadEventLines]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!eventLineFilterOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (eventLinePopoverRef.current?.contains(event.target as Node)) return;
      setEventLineFilterOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setEventLineFilterOpen(false);
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [eventLineFilterOpen]);

  function toggleEventLine(eventLineId: string) {
    setSelectedEventLineIds((current) =>
      current.includes(eventLineId)
        ? current.filter((id) => id !== eventLineId)
        : [...current, eventLineId],
    );
  }

  function clearEventLineFilter() {
    setSelectedEventLineIds([]);
    setEventLineFilterOpen(false);
    setEventLineSearch('');
  }

  const filteredEventLines = useMemo(() => {
    const normalized = normalizeText(eventLineSearch);
    if (!normalized) return eventLines;
    return eventLines.filter((line) =>
      normalizeText(line.name).includes(normalized),
    );
  }, [eventLines, eventLineSearch]);

  const selectedEventLineName =
    selectedEventLineIds.length === 1
      ? (eventLines.find((line) => line.id === selectedEventLineIds[0])?.name ??
        'Linha selecionada')
      : null;
  const eventLineFilterLabel =
    selectedEventLineIds.length === 0
      ? 'Linha do evento: Todas'
      : selectedEventLineIds.length === 1
        ? `Linha: ${selectedEventLineName}`
        : `Linhas do evento (${selectedEventLineIds.length})`;

  async function executeMutation(
    action: () => Promise<unknown>,
    successMessage?: string,
  ): Promise<boolean> {
    setActionError(null);
    try {
      await action();
      await loadBoard(true);
      if (successMessage) setNotice(successMessage);
      return true;
    } catch (caught) {
      const message = getErrorMessage(caught);
      setActionError(message);
      showValidationAlert({
        tone: 'error',
        title: 'Não foi possível atualizar a equipe',
        messages: [message],
      });
      return false;
    }
  }

  function removePanListeners() {
    const listeners = panListenersRef.current;
    if (!listeners) return;
    window.removeEventListener('mousemove', listeners.move);
    window.removeEventListener('mouseup', listeners.end);
    window.removeEventListener('blur', listeners.end);
    panListenersRef.current = null;
  }

  function finishPan(blockClick: boolean) {
    const state = panStateRef.current;
    panStateRef.current = null;
    removePanListeners();
    if (document.body.style.userSelect === 'none') {
      document.body.style.userSelect = previousBodyUserSelectRef.current;
    }
    setIsPanning(false);

    if (blockClick && state?.active) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, PAN_CLICK_BLOCK_MS);
    }
  }

  function syncBoardToTop() {
    const boardElement = kanbanBoardRef.current;
    const topScrollbar = kanbanTopScrollRef.current;
    if (!boardElement || !topScrollbar) return;
    if (Math.abs(topScrollbar.scrollLeft - boardElement.scrollLeft) > 1) {
      topScrollbar.scrollLeft = boardElement.scrollLeft;
    }
  }

  function handleTopScroll() {
    const boardElement = kanbanBoardRef.current;
    const topScrollbar = kanbanTopScrollRef.current;
    if (!boardElement || !topScrollbar) return;
    if (Math.abs(boardElement.scrollLeft - topScrollbar.scrollLeft) > 1) {
      boardElement.scrollLeft = topScrollbar.scrollLeft;
    }
  }

  function handleBoardScroll() {
    syncBoardToTop();
  }

  function handleBoardMouseDown(event: ReactMouseEvent<HTMLDivElement>) {
    if (event.button !== 0) return;

    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest(PAN_IGNORE_SELECTOR)) return;

    const boardElement = kanbanBoardRef.current;
    if (!boardElement) return;

    const verticalScroller = findVerticalScrollElement(boardElement);
    panStateRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      startScrollLeft: boardElement.scrollLeft,
      startScrollTop: verticalScroller.scrollTop,
      verticalScroller,
      active: false,
    };

    function handleMove(moveEvent: MouseEvent) {
      const state = panStateRef.current;
      const boardNode = kanbanBoardRef.current;
      if (!state || !boardNode) return;

      const deltaX = moveEvent.clientX - state.startX;
      const deltaY = moveEvent.clientY - state.startY;

      if (!state.active) {
        if (
          Math.abs(deltaX) <= PAN_THRESHOLD &&
          Math.abs(deltaY) <= PAN_THRESHOLD
        ) {
          return;
        }
        state.active = true;
        previousBodyUserSelectRef.current = document.body.style.userSelect;
        document.body.style.userSelect = 'none';
        setIsPanning(true);
      }

      moveEvent.preventDefault();
      boardNode.scrollLeft = state.startScrollLeft - deltaX;
      state.verticalScroller.scrollTop = state.startScrollTop - deltaY;
      syncBoardToTop();
    }

    function handleEnd() {
      finishPan(true);
    }

    panListenersRef.current = { move: handleMove, end: handleEnd };
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleEnd);
    window.addEventListener('blur', handleEnd);
  }

  function handleBoardClickCapture(event: ReactMouseEvent<HTMLDivElement>) {
    if (!suppressClickRef.current) return;

    suppressClickRef.current = false;
    const target = event.target;
    if (target instanceof Element && target.closest(PAN_IGNORE_SELECTOR)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  const visibleEvents = useMemo(() => {
    const events = boardEvents ?? [];
    if (quickFilter === 'NO_TEAM') {
      return events.filter((event) => !event.summary.hasTeam);
    }
    if (quickFilter === 'TRAVEL') {
      return events.filter((event) => event.isTravel);
    }
    return events;
  }, [boardEvents, quickFilter]);

  useEffect(() => {
    function updateBoardWidth() {
      const boardElement = kanbanBoardRef.current;
      if (!boardElement) return;

      setBoardScrollWidth(boardElement.scrollWidth);
      setBoardClientWidth(boardElement.clientWidth);

      const topScrollbar = kanbanTopScrollRef.current;
      if (
        topScrollbar &&
        Math.abs(topScrollbar.scrollLeft - boardElement.scrollLeft) > 1
      ) {
        topScrollbar.scrollLeft = boardElement.scrollLeft;
      }
    }

    updateBoardWidth();

    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(updateBoardWidth);
    const boardElement = kanbanBoardRef.current;
    const contentElement = kanbanContentRef.current;

    if (observer && boardElement) observer.observe(boardElement);
    if (observer && contentElement) observer.observe(contentElement);

    window.addEventListener('resize', updateBoardWidth);
    const raf = window.requestAnimationFrame(updateBoardWidth);
    return () => {
      window.cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener('resize', updateBoardWidth);
    };
  }, [visibleEvents, loading, error]);

  useEffect(() => {
    return () => finishPan(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasHorizontalOverflow = boardScrollWidth > boardClientWidth + 1;

  const coordinatorDialogEvent =
    boardEvents?.find((event) => event.eventId === coordinatorDialogEventId) ??
    null;
  const teamPickerEvent =
    boardEvents?.find((event) => event.eventId === teamPickerEventId) ?? null;
  const executionTeamEvent =
    boardEvents?.find((event) => event.eventId === executionTeamEventId) ??
    null;
  const pendingTravelEvent = pendingTravel
    ? (boardEvents?.find(
        (event) => event.eventId === pendingTravel.eventId,
      ) ?? null)
    : null;
  const functionPickerEvent = functionPickerTarget
    ? (boardEvents?.find(
        (event) => event.eventId === functionPickerTarget.eventId,
      ) ?? null)
    : null;
  const functionPickerDay =
    functionPickerEvent && functionPickerTarget
      ? (functionPickerEvent.days.find(
          (day) => day.id === functionPickerTarget.dayId,
        ) ?? null)
      : null;
  const functionPickerAssignment =
    functionPickerDay && functionPickerTarget
      ? (functionPickerDay.assignments.find(
          (assignment) =>
            assignment.id === functionPickerTarget.assignmentId,
        ) ?? null)
      : null;

  useEffect(() => {
    if (!functionPickerTarget || !boardEvents) return;
    const event = boardEvents.find(
      (item) => item.eventId === functionPickerTarget.eventId,
    );
    const assignment = event?.days
      .find((day) => day.id === functionPickerTarget.dayId)
      ?.assignments.find(
        (item) => item.id === functionPickerTarget.assignmentId,
      );
    if (!assignment) setFunctionPickerTarget(null);
  }, [boardEvents, functionPickerTarget]);

  function handleOpenCoordinator(event: EventTeamBoardEvent) {
    if (!canEdit) return;
    setCoordinatorDialogEventId(event.eventId);
  }

  async function handleConfirmCoordinator(
    event: EventTeamBoardEvent,
    selection: { userId: string | null; jobFunctionId: string | null },
  ): Promise<boolean> {
    if (!canEdit) return false;
    return executeMutation(
      async () => {
        if (!selection.userId) {
          await updateEventTeamCoordinator(event.eventId, {
            coordinatorUserId: null,
            coordinatorJobFunctionId: null,
            coordinatorFeeCents: null,
          });
        } else {
          await updateEventTeamCoordinator(event.eventId, {
            coordinatorUserId: selection.userId,
            coordinatorJobFunctionId: selection.jobFunctionId ?? null,
          });
        }
      },
      selection.userId
        ? 'Coordenador atualizado.'
        : 'Coordenação removida do evento.',
    );
  }

  async function handleSaveCoordinatorFee(
    event: EventTeamBoardEvent,
    cents: number | null,
  ): Promise<boolean> {
    if (!canEdit) return false;
    const coordinator = event.coordinator;
    if (!coordinator) return false;
    return executeMutation(async () => {
      await updateEventTeamCoordinator(event.eventId, {
        coordinatorUserId: coordinator.userId,
        coordinatorJobFunctionId: coordinator.jobFunctionId,
        coordinatorFeeCents: cents,
      });
    });
  }

  function handleToggleTravel(event: EventTeamBoardEvent, next: boolean) {
    if (!canEdit) return;
    setTravelError(null);
    setPendingTravel({ eventId: event.eventId, nextIsTravel: next });
  }

  async function handleConfirmTravel() {
    if (!pendingTravel || !pendingTravelEvent || travelSaving) return;
    const event = pendingTravelEvent;
    const next = pendingTravel.nextIsTravel;
    setTravelSaving(true);
    setTravelError(null);
    try {
      const response = await updateLogisticsEventTravel(event.eventId, next, true);
      setBoardEvents((current) =>
        current
          ? current.map((item) =>
              item.eventId === event.eventId
                ? {
                    ...item,
                    isTravel: response.event.isTravel,
                    venue: item.venue
                      ? {
                          ...item.venue,
                          isTravel:
                            response.venue?.isTravel ?? item.venue.isTravel,
                        }
                      : null,
                  }
                : item,
            )
          : current,
      );
      setPendingTravel(null);
      setNotice(
        next
          ? 'Evento marcado como viagem e local sincronizado.'
          : 'Evento desmarcado como viagem e local sincronizado.',
      );
      void loadBoard(true);
    } catch (caught) {
      const message = getErrorMessage(caught);
      setTravelError(message);
      showValidationAlert({
        tone: 'error',
        title: 'Não foi possível atualizar a viagem',
        messages: [message],
      });
    } finally {
      setTravelSaving(false);
    }
  }

  function handleOpenTeamPicker(event: EventTeamBoardEvent) {
    if (!canEdit) return;
    setTeamPickerEventId(event.eventId);
  }

  function handleOpenExecutionTeam(event: EventTeamBoardEvent) {
    if (!canEdit) return;
    setExecutionTeamEventId(event.eventId);
  }

  async function handleCreateDay(
    event: EventTeamBoardEvent,
    input: EventTeamDayCreateRequest,
  ): Promise<boolean> {
    if (!canEdit) return false;
    return executeMutation(
      () => createEventTeamDay(event.eventId, input),
      'Etapa adicionada.',
    );
  }

  async function handleUpdateDay(
    event: EventTeamBoardEvent,
    day: EventTeamBoardDay,
    patch: EventTeamDayUpdateRequest,
  ): Promise<boolean> {
    if (!canEdit) return false;
    return executeMutation(() => updateEventTeamDay(event.eventId, day.id, patch));
  }

  async function handleDeleteDay(
    event: EventTeamBoardEvent,
    day: EventTeamBoardDay,
  ): Promise<boolean> {
    if (!canEdit) return false;
    return executeMutation(() => deleteEventTeamDay(event.eventId, day.id));
  }

  async function handleUpdateAssignment(
    event: EventTeamBoardEvent,
    assignment: EventTeamBoardAssignment,
    patch: EventTeamAssignmentUpdateRequest,
  ): Promise<boolean> {
    if (!canEdit) return false;
    return executeMutation(() =>
      updateEventTeamAssignment(event.eventId, assignment.id, patch),
    );
  }

  function handleOpenAssignmentFunctionPicker(
    event: EventTeamBoardEvent,
    day: EventTeamBoardDay,
    assignment: EventTeamBoardAssignment,
  ) {
    if (!canEdit) return;
    setFunctionPickerTarget({
      eventId: event.eventId,
      dayId: day.id,
      assignmentId: assignment.id,
    });
  }

  async function handleChangeAssignmentFunction(
    event: EventTeamBoardEvent,
    assignment: EventTeamBoardAssignment,
    fn: EventTeamEligibleFunction,
  ): Promise<boolean> {
    if (!canEdit) return false;
    const boardElement = kanbanBoardRef.current;
    const previousScrollLeft = boardElement?.scrollLeft ?? 0;
    const verticalScroller = boardElement
      ? findVerticalScrollElement(boardElement)
      : null;
    const previousScrollTop = verticalScroller?.scrollTop ?? 0;

    const ok = await executeMutation(() =>
      updateEventTeamAssignment(event.eventId, assignment.id, {
        jobFunctionId: fn.id,
        feeCents: fn.fixedFeeCents,
        travelExtraCents: event.isTravel ? fn.travelExtraCents : null,
      }),
    );

    if (ok) {
      const restoreScroll = () => {
        if (boardElement) boardElement.scrollLeft = previousScrollLeft;
        if (verticalScroller) verticalScroller.scrollTop = previousScrollTop;
      };
      restoreScroll();
      window.requestAnimationFrame(restoreScroll);
    }
    return ok;
  }

  async function handleRemoveAssignment(
    event: EventTeamBoardEvent,
    assignment: EventTeamBoardAssignment,
  ): Promise<boolean> {
    if (!canEdit) return false;
    return executeMutation(() =>
      deleteEventTeamAssignment(event.eventId, assignment.id),
    );
  }

  async function handleAssignFromPicker(
    event: EventTeamBoardEvent,
    candidate: EventTeamPickerCandidate,
    dayId: string,
  ): Promise<boolean> {
    if (!canEdit) return false;
    const primaryFunction = candidate.eligibleFunctions[0];
    if (!primaryFunction) return false;
    return executeMutation(() =>
      createEventTeamAssignment(event.eventId, dayId, {
        userId: candidate.userId,
        jobFunctionId: primaryFunction.id,
      }),
    );
  }

  async function handleUnassignFromPicker(
    event: EventTeamBoardEvent,
    dayId: string,
    userId: string,
  ): Promise<boolean> {
    if (!canEdit) return false;
    const currentEvent =
      boardEvents?.find((item) => item.eventId === event.eventId) ?? event;
    const assignment = currentEvent.days
      .find((day) => day.id === dayId)
      ?.assignments.find(
        (item) => item.userId === userId && !item.isTechnicalExecution,
      );
    if (!assignment) return false;
    return executeMutation(() =>
      deleteEventTeamAssignment(event.eventId, assignment.id),
    );
  }

  async function handleSyncTechnicalTeam(
    event: EventTeamBoardEvent,
    members: Array<{
      userId: string;
      dayIds: string[];
      technicalJobRoleId?: string | null;
    }>,
  ): Promise<boolean> {
    if (!canEdit) return false;
    const boardElement = kanbanBoardRef.current;
    const previousScrollLeft = boardElement?.scrollLeft ?? 0;
    const verticalScroller = boardElement
      ? findVerticalScrollElement(boardElement)
      : null;
    const previousScrollTop = verticalScroller?.scrollTop ?? 0;

    const ok = await executeMutation(
      () =>
        syncEventTechnicalExecutionTeam(event.eventId, {
          members,
        }),
      'Equipe técnica de execução atualizada.',
    );

    if (ok) {
      const restoreScroll = () => {
        if (boardElement) boardElement.scrollLeft = previousScrollLeft;
        if (verticalScroller) verticalScroller.scrollTop = previousScrollTop;
      };
      restoreScroll();
      window.requestAnimationFrame(restoreScroll);
      window.setTimeout(restoreScroll, 60);
    }
    return ok;
  }

  return (
    <div className="min-w-0 space-y-4" data-teams-kanban-page="true">
      <section className="sv-glass-bar space-y-3 rounded-3xl p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Busca rápida
            </p>
            <div className="relative min-w-0">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar por código (ex.: E00001 ou 1), evento, local, produtor ou coordenador..."
                className="rounded-xl bg-white pl-10"
                aria-label="Buscar eventos no quadro de equipes"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div ref={eventLinePopoverRef} className="relative min-w-0">
              <button
                type="button"
                data-event-line-filter-trigger="true"
                aria-haspopup="dialog"
                aria-expanded={eventLineFilterOpen}
                onClick={() => {
                  if (!eventLineFilterOpen) setEventLineSearch('');
                  setEventLineFilterOpen((current) => !current);
                }}
                className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-xl border border-zinc-200/90 bg-white px-3 text-left text-xs font-semibold text-zinc-700 shadow-2xs transition-colors hover:border-amber-300 hover:text-zinc-900 md:min-h-9"
              >
                <Tag className="size-3.5 shrink-0 text-amber-600" />
                <span className="max-w-48 truncate">{eventLineFilterLabel}</span>
                <ChevronDown
                  className={cn(
                    'size-3.5 shrink-0 text-zinc-400 transition-transform',
                    eventLineFilterOpen && 'rotate-180',
                  )}
                />
              </button>

              {eventLineFilterOpen ? (
                <div
                  data-event-line-filter-popover="true"
                  role="dialog"
                  aria-label="Filtrar por Linha do evento"
                  className="absolute top-full left-0 z-40 mt-2 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-2xl sm:right-0 sm:left-auto"
                >
                  <div className="border-b border-zinc-100 bg-[#faf9f6] px-3 py-2.5">
                    <p className="sv-eyebrow">LINHA DO EVENTO</p>
                    <p className="mt-0.5 text-xs font-semibold text-zinc-900">
                      Selecione uma ou mais linhas
                    </p>
                  </div>
                  <div className="border-b border-zinc-100 p-2.5">
                    <div className="relative min-w-0">
                      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
                      <Input
                        value={eventLineSearch}
                        onChange={(eventInput) =>
                          setEventLineSearch(eventInput.target.value)
                        }
                        placeholder="Buscar linha do evento..."
                        aria-label="Buscar linha do evento"
                        className="h-9 bg-white pl-8 text-xs"
                      />
                    </div>
                  </div>

                  {eventLinesLoading ? (
                    <div className="flex items-center justify-center gap-2 px-3 py-5 text-xs text-zinc-500">
                      <Loader2 className="size-4 animate-spin text-amber-600" />
                      Carregando linhas do evento...
                    </div>
                  ) : eventLinesError ? (
                    <div className="flex flex-col gap-2 px-3 py-3 text-xs text-rose-700">
                      <span>{eventLinesError}</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="self-start rounded-xl"
                        onClick={() => void loadEventLines()}
                      >
                        Tentar novamente
                      </Button>
                    </div>
                  ) : filteredEventLines.length === 0 ? (
                    <p className="px-3 py-5 text-center text-xs text-zinc-500">
                      Nenhuma Linha do evento encontrada.
                    </p>
                  ) : (
                    <div className="max-h-60 space-y-1 overflow-y-auto overscroll-contain p-1.5">
                      {filteredEventLines.map((line) => {
                        const selected = selectedEventLineIds.includes(line.id);
                        return (
                          <label
                            key={line.id}
                            data-event-line-option={line.id}
                            className={cn(
                              'flex min-h-10 cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-xs transition-colors',
                              selected
                                ? 'border-amber-300 bg-amber-50 text-amber-950'
                                : 'border-transparent text-zinc-700 hover:bg-[#faf9f6]',
                            )}
                          >
                            <Checkbox
                              checked={selected}
                              onCheckedChange={() => toggleEventLine(line.id)}
                              aria-label={line.name}
                            />
                            <span className="min-w-0 flex-1 font-medium break-words">
                              {line.name}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 border-t border-zinc-100 bg-[#faf9f6] px-3 py-2">
                    <span className="text-[10px] font-medium text-zinc-500">
                      {selectedEventLineIds.length} selecionada(s)
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      data-event-line-clear="true"
                      className="rounded-lg text-xs"
                      onClick={clearEventLineFilter}
                      disabled={selectedEventLineIds.length === 0}
                    >
                      Limpar
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>

            <div
              role="group"
              aria-label="Filtro rápido de eventos"
              className="flex flex-wrap items-center gap-1 rounded-xl border border-zinc-200/90 bg-white p-1"
            >
              {QUICK_FILTERS.map((option) => {
                const active = quickFilter === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setQuickFilter(option.value)}
                    className={cn(
                      'min-h-11 rounded-lg px-2.5 text-xs font-semibold transition-colors md:min-h-8',
                      active
                        ? 'bg-amber-500/15 text-amber-950 shadow-2xs'
                        : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900',
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <div className="flex min-h-11 items-center gap-2 rounded-xl border border-zinc-200/90 bg-white px-3 md:min-h-9">
              <Label
                htmlFor="teams-include-past"
                className="text-xs font-medium text-zinc-600"
              >
                Mostrar passados
              </Label>
              <Switch
                id="teams-include-past"
                checked={includePast}
                onCheckedChange={setIncludePast}
                aria-label="Mostrar passados"
              />
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-xl bg-white"
              onClick={() => void loadBoard(false)}
              disabled={loading}
            >
              <RefreshCw
                className={cn('size-4', loading && 'animate-spin')}
              />
              Atualizar
            </Button>
          </div>
        </div>

        {focusEventId ? (
          <div className="flex flex-col gap-2 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between">
            <span>
              Exibindo apenas o evento selecionado. Use “Ver todos os eventos”
              para voltar ao quadro completo.
            </span>
            {onClearFocus ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl bg-white"
                onClick={onClearFocus}
              >
                Ver todos os eventos
              </Button>
            ) : null}
          </div>
        ) : null}
      </section>

      {actionError ? (
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          <span className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {actionError}
          </span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="shrink-0 text-xs font-semibold underline"
          >
            Fechar
          </button>
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900"
        >
          <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
          {notice}
        </div>
      ) : null}

      {error && !boardEvents ? (
        <div className="sv-surface flex flex-col gap-3 rounded-3xl p-5">
          <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {error}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start rounded-xl"
            onClick={() => void loadBoard(false)}
          >
            <RefreshCw className="size-4" />
            Tentar novamente
          </Button>
        </div>
      ) : loading && !boardEvents ? (
        <div className="sv-surface flex min-h-48 items-center justify-center gap-2 rounded-3xl text-sm text-zinc-500">
          <Loader2 className="size-4 animate-spin text-amber-600" />
          Carregando quadro de equipes...
        </div>
      ) : visibleEvents.length === 0 ? (
        <StudioEmptyState
          icon={<UsersRound className="size-5" />}
          title="Nenhum evento encontrado no quadro de equipes"
          description="Ajuste a busca ou os filtros para visualizar eventos operacionais e montar a equipe de cada um."
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-zinc-500">
            <p>
              {visibleEvents.length} evento(s) em colunas. Arraste o quadro em
              qualquer direção ou use a barra de rolagem acima para navegar
              entre os eventos.
            </p>
            <span className="sv-stencil shrink-0 text-[10px] font-semibold text-zinc-500">
              {visibleEvents.length} coluna(s)
            </span>
          </div>

          <div
            data-teams-kanban-board="true"
            className="min-w-0 max-w-full space-y-2 overflow-hidden"
          >
            <div
              ref={kanbanTopScrollRef}
              role="group"
              aria-label="Barra de rolagem horizontal do quadro de equipes"
              data-teams-kanban-top-scroll="true"
              tabIndex={hasHorizontalOverflow ? 0 : -1}
              onScroll={handleTopScroll}
              aria-hidden={!hasHorizontalOverflow}
              className={cn(
                'sv-kanban-scrollbar overflow-x-auto rounded-full border border-zinc-200/80 bg-white/70 transition-opacity',
                hasHorizontalOverflow ? 'block opacity-100' : 'hidden',
              )}
            >
              <div
                className="h-1"
                style={{ width: Math.max(boardScrollWidth, 1) }}
              />
            </div>

            <div
              ref={kanbanBoardRef}
              data-teams-kanban-scroll="true"
              role="region"
              aria-label="Quadro de equipes por evento"
              onScroll={handleBoardScroll}
              onMouseDown={handleBoardMouseDown}
              onClickCapture={handleBoardClickCapture}
              onDragStart={(event) => event.preventDefault()}
              className={cn(
                'w-full min-w-0 overflow-x-auto overscroll-x-contain pb-4',
                isPanning ? 'cursor-grabbing select-none' : 'cursor-grab',
              )}
            >
              <div
                ref={kanbanContentRef}
                className="flex w-max min-w-max items-start gap-4"
              >
                {visibleEvents.map((event) => (
                  <EventTeamColumn
                    key={event.eventId}
                    event={event}
                    canEdit={canEdit}
                    onOpenCoordinator={handleOpenCoordinator}
                    onSaveCoordinatorFee={handleSaveCoordinatorFee}
                    onToggleTravel={handleToggleTravel}
                    onCreateDay={handleCreateDay}
                    onUpdateDay={handleUpdateDay}
                    onDeleteDay={handleDeleteDay}
                    onOpenTeamPicker={handleOpenTeamPicker}
                    onOpenExecutionTeam={handleOpenExecutionTeam}
                    onUpdateAssignment={handleUpdateAssignment}
                    onOpenAssignmentFunctionPicker={
                      handleOpenAssignmentFunctionPicker
                    }
                    onRemoveAssignment={handleRemoveAssignment}
                  />
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {coordinatorDialogEvent ? (
        <CoordinatorSelectDialog
          open={Boolean(coordinatorDialogEventId)}
          onOpenChange={(open) => {
            if (!open) setCoordinatorDialogEventId(null);
          }}
          event={coordinatorDialogEvent}
          canEdit={canEdit}
          onConfirm={handleConfirmCoordinator}
        />
      ) : null}

      {pendingTravel && pendingTravelEvent ? (
        <TravelConfirmDialog
          open={Boolean(pendingTravel)}
          onOpenChange={(open) => {
            if (!open) {
              setPendingTravel(null);
              setTravelError(null);
            }
          }}
          event={pendingTravelEvent}
          nextIsTravel={pendingTravel.nextIsTravel}
          busy={travelSaving}
          error={travelError}
          onConfirm={handleConfirmTravel}
        />
      ) : null}

      {teamPickerEvent ? (
        <TeamPickerDialog
          open={Boolean(teamPickerEventId)}
          onOpenChange={(open) => {
            if (!open) setTeamPickerEventId(null);
          }}
          event={teamPickerEvent}
          canEdit={canEdit}
          onAssign={handleAssignFromPicker}
          onUnassign={handleUnassignFromPicker}
        />
      ) : null}

      {executionTeamEvent ? (
        <ExecutionTeamDialog
          open={Boolean(executionTeamEventId)}
          onOpenChange={(open) => {
            if (!open) setExecutionTeamEventId(null);
          }}
          event={executionTeamEvent}
          canEdit={canEdit}
          onCreateDay={handleCreateDay}
          onSave={handleSyncTechnicalTeam}
        />
      ) : null}

      {functionPickerTarget &&
      functionPickerEvent &&
      functionPickerDay &&
      functionPickerAssignment ? (
        <TeamFunctionPickerDialog
          open={Boolean(functionPickerTarget)}
          onOpenChange={(open) => {
            if (!open) setFunctionPickerTarget(null);
          }}
          assignment={functionPickerAssignment}
          stageType={functionPickerDay.stageType}
          workDate={functionPickerDay.workDate}
          isTravel={functionPickerEvent.isTravel}
          allJobFunctions={allJobFunctions}
          onSelect={(assignment, fn) =>
            handleChangeAssignmentFunction(functionPickerEvent, assignment, fn)
          }
        />
      ) : null}
    </div>
  );
}

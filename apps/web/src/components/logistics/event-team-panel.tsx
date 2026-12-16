import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  EVENT_TEAM_STAGE_LABELS,
  EVENT_TEAM_STAGE_TYPES,
  type EventTeamAgendaWarning,
  type EventTeamAssignment,
  type EventTeamAssignmentUpdateRequest,
  type EventTeamCandidate,
  type EventTeamDay,
  type EventTeamEligibleFunction,
  type EventTeamResponse,
  type EventTeamStageType,
} from '@portalone/shared';
import {
  Briefcase,
  CalendarDays,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  UserPlus,
  UsersRound,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { useValidationAlert } from '@/components/ui/floating-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SearchableSelect } from '@/components/ui/searchable-select';
import {
  formatCurrencyCents,
  getErrorMessage,
} from '@/lib/format';
import { centsFromCurrencyInput, digitsOnly } from '@/lib/masks';
import {
  createEventTeamAssignment,
  deleteEventTeamAssignment,
  deleteEventTeamDay,
  getEventTeam,
  getEventTeamCandidates,
  updateEventTeamAssignment,
  updateEventTeamCoordinator,
  updateEventTeamDay,
  updateEventTeamDayCounts,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

type StageCounts = Record<EventTeamStageType, number>;

const STAGE_COUNT_KEYS: Record<
  EventTeamStageType,
  'montagem' | 'execucao' | 'desmontagem'
> = {
  MONTAGEM: 'montagem',
  EXECUCAO: 'execucao',
  DESMONTAGEM: 'desmontagem',
};

const WARNING_TAG_CLASS: Record<string, string> = {
  IN_TRAVEL: 'border-amber-300/80 bg-amber-50 text-amber-900',
  WORKED_PREVIOUS_DAY: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  SAME_DAY_OTHER_EVENT: 'border-rose-200 bg-rose-50 text-rose-700',
};

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function filterCandidates(
  candidates: EventTeamCandidate[],
  search: string,
): EventTeamCandidate[] {
  const normalized = normalizeText(search);
  if (!normalized) return candidates;
  return candidates.filter((candidate) =>
    normalizeText(
      `${candidate.name} ${candidate.email} ${candidate.eligibleFunctions
        .map((fn) => fn.label)
        .join(' ')}`,
    ).includes(normalized),
  );
}

function centsToInput(cents: number | null): string {
  if (cents === null) return '';
  return (cents / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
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

function AgendaWarningTags({
  warnings,
}: {
  warnings: EventTeamAgendaWarning[];
}) {
  if (warnings.length === 0) return null;

  return (
    <span
      data-agenda-warnings="true"
      className="inline-flex min-w-0 flex-wrap items-center gap-1"
    >
      {warnings.map((warning) => (
        <span
          key={`${warning.code}-${warning.details}`}
          data-agenda-warning={warning.code}
          title={warning.details}
          className={cn(
            'inline-flex max-w-full items-center rounded-full border px-1.5 py-0.5 text-[10px] leading-3 font-semibold whitespace-nowrap',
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
}: {
  id: string;
  valueCents: number | null;
  onCommit: (cents: number | null) => Promise<boolean>;
  disabled?: boolean;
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
      <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[10px] text-muted-foreground">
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
        placeholder="0,00"
        className="h-10 min-w-0 pl-8 text-xs md:h-9"
      />
      {saving ? (
        <Loader2 className="absolute top-1/2 right-2 size-3 -translate-y-1/2 animate-spin text-amber-600" />
      ) : null}
    </div>
  );
}

function AssignmentRow({
  assignment,
  candidate,
  isTravel,
  canEdit,
  onUpdate,
  onChangeFunction,
  onRemove,
}: {
  assignment: EventTeamAssignment;
  candidate: EventTeamCandidate | undefined;
  isTravel: boolean;
  canEdit: boolean;
  onUpdate: (
    assignment: EventTeamAssignment,
    patch: EventTeamAssignmentUpdateRequest,
  ) => Promise<boolean>;
  onChangeFunction: (
    assignment: EventTeamAssignment,
    fn: EventTeamEligibleFunction,
  ) => Promise<boolean>;
  onRemove: (assignment: EventTeamAssignment) => void;
}) {
  const eligibleFunctions = candidate?.eligibleFunctions ?? [];
  const functionOptions = useMemo(() => {
    const options: Array<{
      value: string;
      label: string;
      searchText?: string;
      meta?: unknown;
    }> = eligibleFunctions.map((fn) => ({
      value: fn.id,
      label: fn.label,
      searchText: fn.label,
      meta: fn,
    }));
    if (
      assignment.jobFunctionId &&
      !options.some((option) => option.value === assignment.jobFunctionId)
    ) {
      options.push({
        value: assignment.jobFunctionId,
        label: assignment.roleLabel || 'Função',
        searchText: assignment.roleLabel,
      });
    }
    return options;
  }, [eligibleFunctions, assignment.jobFunctionId, assignment.roleLabel]);

  const totalCents =
    (assignment.feeCents ?? 0) +
    (assignment.travelExtraCents ?? 0) +
    (assignment.otherExtraCents ?? 0);

  return (
    <div
      data-team-assignment-id={assignment.id}
      data-user-id={assignment.userId}
      className="min-w-0 rounded-2xl border border-zinc-200/90 bg-white p-3.5"
    >
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <AgendaWarningTags warnings={assignment.agendaWarnings} />
          <span className="text-sm font-semibold break-words text-zinc-900">
            {assignment.userName}
          </span>
          {eligibleFunctions.length > 1 ? (
            <div className="min-w-0 sm:w-56">
              <SearchableSelect
                value={assignment.jobFunctionId}
                options={functionOptions}
                onChange={(value) => {
                  if (!value) return;
                  const selected = eligibleFunctions.find(
                    (fn) => fn.id === value,
                  );
                  if (selected) {
                    void onChangeFunction(assignment, selected);
                  }
                }}
                placeholder="Função"
                searchPlaceholder="Buscar função..."
                disabled={!canEdit}
                aria-label={`Função de ${assignment.userName}`}
                triggerClassName="h-9 text-xs"
              />
            </div>
          ) : (
            <Badge variant="outline" className="text-[10px]">
              {assignment.roleLabel || 'Sem função'}
            </Badge>
          )}
          <span className="text-[11px] text-zinc-400">
            {isTravel ? 'Evento com viagem' : 'Evento sem viagem'}
          </span>
        </div>

        {canEdit ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => onRemove(assignment)}
            aria-label={`Remover ${assignment.userName} do dia`}
            title="Remover pessoa da etapa"
            className="shrink-0 text-muted-foreground hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 className="size-4" />
          </Button>
        ) : null}
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <div className="min-w-0 space-y-1">
          <Label
            htmlFor={`team-assignment-fee-${assignment.id}`}
            className="text-[10px] font-semibold tracking-wide text-zinc-500 uppercase"
          >
            Cachê
          </Label>
          <InlineMoneyField
            id={`team-assignment-fee-${assignment.id}`}
            valueCents={assignment.feeCents}
            onCommit={(cents) => onUpdate(assignment, { feeCents: cents })}
            disabled={!canEdit}
          />
        </div>
        <div className="min-w-0 space-y-1">
          <Label
            htmlFor={`team-assignment-travel-${assignment.id}`}
            className="text-[10px] font-semibold tracking-wide text-zinc-500 uppercase"
          >
            Adic. viagem
          </Label>
          <InlineMoneyField
            id={`team-assignment-travel-${assignment.id}`}
            valueCents={assignment.travelExtraCents}
            onCommit={(cents) =>
              onUpdate(assignment, { travelExtraCents: cents })
            }
            disabled={!canEdit}
          />
        </div>
        <div className="min-w-0 space-y-1">
          <Label
            htmlFor={`team-assignment-other-${assignment.id}`}
            className="text-[10px] font-semibold tracking-wide text-zinc-500 uppercase"
          >
            Outro adicional
          </Label>
          <InlineMoneyField
            id={`team-assignment-other-${assignment.id}`}
            valueCents={assignment.otherExtraCents}
            onCommit={(cents) => onUpdate(assignment, { otherExtraCents: cents })}
            disabled={!canEdit}
          />
        </div>
      </div>

      <div className="mt-2 flex items-center justify-end border-t border-zinc-100 pt-2 text-[11px] text-zinc-500">
        Total da linha:{' '}
        <strong className="sv-stencil ml-1 text-xs text-zinc-900">
          {formatCurrencyCents(totalCents)}
        </strong>
      </div>
    </div>
  );
}

function TeamDayCard({
  day,
  candidates,
  isTravel,
  canEdit,
  pickerOpen,
  pickerSearch,
  pickerLoading,
  onTogglePicker,
  onPickerSearchChange,
  onAssignCandidate,
  onChangeDate,
  onChangeTime,
  onRemoveDay,
  onUpdateAssignment,
  onChangeFunction,
  onRemoveAssignment,
}: {
  day: EventTeamDay;
  candidates: EventTeamCandidate[];
  isTravel: boolean;
  canEdit: boolean;
  pickerOpen: boolean;
  pickerSearch: string;
  pickerLoading: boolean;
  onTogglePicker: (day: EventTeamDay) => void;
  onPickerSearchChange: (day: EventTeamDay, value: string) => void;
  onAssignCandidate: (
    day: EventTeamDay,
    candidate: EventTeamCandidate,
  ) => Promise<boolean>;
  onChangeDate: (day: EventTeamDay, workDate: string) => Promise<boolean>;
  onChangeTime: (
    day: EventTeamDay,
    field: 'startTime' | 'endTime',
    value: string | null,
  ) => Promise<boolean>;
  onRemoveDay: (day: EventTeamDay) => void;
  onUpdateAssignment: (
    assignment: EventTeamAssignment,
    patch: EventTeamAssignmentUpdateRequest,
  ) => Promise<boolean>;
  onChangeFunction: (
    assignment: EventTeamAssignment,
    fn: EventTeamEligibleFunction,
  ) => Promise<boolean>;
  onRemoveAssignment: (assignment: EventTeamAssignment) => void;
}) {
  const { showValidationAlert } = useValidationAlert();
  const [startTime, setStartTime] = useState(day.startTime ?? '');
  const [endTime, setEndTime] = useState(day.endTime ?? '');

  useEffect(() => {
    setStartTime(day.startTime ?? '');
  }, [day.startTime]);

  useEffect(() => {
    setEndTime(day.endTime ?? '');
  }, [day.endTime]);

  const filteredCandidates = useMemo(
    () => filterCandidates(candidates, pickerSearch),
    [candidates, pickerSearch],
  );

  const candidateByUserId = useMemo(() => {
    const map = new Map<string, EventTeamCandidate>();
    for (const candidate of candidates) {
      map.set(candidate.userId, candidate);
    }
    return map;
  }, [candidates]);

  async function commitTime(
    field: 'startTime' | 'endTime',
    rawValue: string,
    setter: (value: string) => void,
    savedValue: string | null,
  ) {
    const parsed = parseTimeInput(rawValue);
    if (!parsed.ok) {
      showValidationAlert({
        tone: 'error',
        title: 'Horário inválido',
        messages: ['Use o formato HH:MM para os horários opcionais.'],
      });
      setter(savedValue ?? '');
      return;
    }
    setter(parsed.value ?? '');
    if (parsed.value === savedValue) return;
    const ok = await onChangeTime(day, field, parsed.value);
    if (!ok) setter(savedValue ?? '');
  }

  return (
    <article
      data-team-day-id={day.id}
      data-stage-type={day.stageType}
      data-day-number={day.dayNumber}
      data-work-date={day.workDate}
      className="sv-surface min-w-0 rounded-3xl p-3.5 sm:p-4"
    >
      <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-amber-200/70 bg-amber-50 text-amber-700">
            <CalendarDays className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-zinc-900">
              Dia {day.dayNumber}
            </p>
            <p className="text-[11px] text-zinc-500">
              {EVENT_TEAM_STAGE_LABELS[day.stageType]}
            </p>
          </div>
        </div>

        <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,190px)_110px_110px_auto] sm:items-end">
          <div className="min-w-0 space-y-1">
            <Label
              htmlFor={`team-day-date-${day.id}`}
              className="text-[11px] text-zinc-600"
            >
              Data *
            </Label>
            <DatePicker
              id={`team-day-date-${day.id}`}
              value={day.workDate}
              onChange={(value) => {
                if (!value || value === day.workDate) return;
                void onChangeDate(day, value);
              }}
              placeholder="Data"
              allowClear={false}
              disabled={!canEdit}
              aria-label="Data *"
            />
          </div>

          <div className="min-w-0 space-y-1">
            <Label
              htmlFor={`team-day-start-${day.id}`}
              className="text-[11px] text-zinc-600"
            >
              Início
            </Label>
            <Input
              id={`team-day-start-${day.id}`}
              value={startTime}
              onChange={(event) =>
                setStartTime(maskTimeInput(event.target.value))
              }
              onBlur={(event) =>
                void commitTime(
                  'startTime',
                  event.currentTarget.value,
                  setStartTime,
                  day.startTime,
                )
              }
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  event.currentTarget.blur();
                }
              }}
              placeholder="HH:MM"
              inputMode="numeric"
              maxLength={5}
              disabled={!canEdit}
              className="h-10 min-w-0 text-xs md:h-9"
            />
          </div>

          <div className="min-w-0 space-y-1">
            <Label
              htmlFor={`team-day-end-${day.id}`}
              className="text-[11px] text-zinc-600"
            >
              Fim
            </Label>
            <Input
              id={`team-day-end-${day.id}`}
              value={endTime}
              onChange={(event) =>
                setEndTime(maskTimeInput(event.target.value))
              }
              onBlur={(event) =>
                void commitTime(
                  'endTime',
                  event.currentTarget.value,
                  setEndTime,
                  day.endTime,
                )
              }
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  event.currentTarget.blur();
                }
              }}
              placeholder="HH:MM"
              inputMode="numeric"
              maxLength={5}
              disabled={!canEdit}
              className="h-10 min-w-0 text-xs md:h-9"
            />
          </div>

          {canEdit ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => onRemoveDay(day)}
              aria-label={`Remover Dia ${day.dayNumber}`}
              title={
                day.assignments.length > 0
                  ? 'Remover dia e vínculos (será solicitada confirmação)'
                  : 'Remover dia'
              }
              className="justify-self-end text-muted-foreground hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="size-4" />
            </Button>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
        <div className="flex items-center gap-1.5 text-xs text-zinc-500">
          <UsersRound className="size-3.5 text-amber-600" />
          {day.assignments.length} pessoa
          {day.assignments.length === 1 ? '' : 's'} vinculada
          {day.assignments.length === 1 ? '' : 's'}
        </div>
        {canEdit ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-xl bg-white"
            onClick={() => onTogglePicker(day)}
            aria-expanded={pickerOpen}
          >
            <Plus className="size-4" />
            Vincular pessoa
          </Button>
        ) : null}
      </div>

      {canEdit && pickerOpen ? (
        <div
          data-team-candidate-panel={day.id}
          className="mt-3 space-y-2.5 rounded-2xl border border-amber-200/70 bg-amber-50/25 p-3"
        >
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
              value={pickerSearch}
              onChange={(event) =>
                onPickerSearchChange(day, event.target.value)
              }
              placeholder="Digitar para filtrar pelo nome..."
              className="bg-white pl-9"
              aria-label="Buscar pessoa"
              autoFocus
            />
          </div>

          <div className="max-h-72 space-y-1.5 overflow-y-auto pr-0.5">
            {pickerLoading && filteredCandidates.length === 0 ? (
              <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-200 bg-white p-4 text-xs text-zinc-500">
                <Loader2 className="size-4 animate-spin" />
                Carregando pessoas elegíveis...
              </div>
            ) : filteredCandidates.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-200 bg-white p-4 text-center text-xs text-zinc-500">
                Nenhuma pessoa elegível encontrada para esta busca.
              </div>
            ) : (
              filteredCandidates.map((candidate) => {
                const primaryFunction = candidate.eligibleFunctions[0];
                return (
                  <button
                    key={candidate.userId}
                    type="button"
                    data-team-candidate-id={candidate.userId}
                    data-team-candidate-name={candidate.name}
                    onClick={() => void onAssignCandidate(day, candidate)}
                    className="flex min-h-12 w-full min-w-0 items-start justify-between gap-2 rounded-xl border border-zinc-200/80 bg-white px-3 py-2.5 text-left transition-colors hover:border-amber-300 hover:bg-amber-50/40"
                  >
                    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                      <AgendaWarningTags warnings={candidate.agendaWarnings} />
                      <span className="text-sm font-semibold break-words text-zinc-900">
                        {candidate.name}
                      </span>
                      <span className="text-[11px] text-zinc-500">
                        {primaryFunction?.label ?? 'Sem função'}
                        {candidate.eligibleFunctions.length > 1
                          ? ` · ${candidate.eligibleFunctions
                              .slice(1)
                              .map((fn) => fn.label)
                              .join(' · ')}`
                          : ''}
                      </span>
                    </span>
                    <UserPlus className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}

      {day.assignments.length > 0 ? (
        <div className="mt-3 space-y-2.5">
          {day.assignments.map((assignment) => (
            <AssignmentRow
              key={assignment.id}
              assignment={assignment}
              candidate={candidateByUserId.get(assignment.userId)}
              isTravel={isTravel}
              canEdit={canEdit}
              onUpdate={onUpdateAssignment}
              onChangeFunction={onChangeFunction}
              onRemove={onRemoveAssignment}
            />
          ))}
        </div>
      ) : (
        <div className="mt-3 rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] px-3 py-4 text-center text-xs text-zinc-500">
          Nenhuma pessoa vinculada neste dia.
        </div>
      )}
    </article>
  );
}

export function EventTeamPanel({
  eventId,
  isTravel,
  canManage,
  terminal,
}: {
  eventId: string;
  isTravel: boolean;
  canManage: boolean;
  terminal: boolean;
}) {
  const { showValidationAlert } = useValidationAlert();
  const canEdit = canManage && !terminal;
  const [team, setTeam] = useState<EventTeamResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyKeys, setBusyKeys] = useState<string[]>([]);
  const [coordinatorCandidates, setCoordinatorCandidates] = useState<
    EventTeamCandidate[]
  >([]);
  const [candidatesByDate, setCandidatesByDate] = useState<
    Record<string, EventTeamCandidate[]>
  >({});
  const [openPickerDayId, setOpenPickerDayId] = useState<string | null>(null);
  const [pickerSearchByDay, setPickerSearchByDay] = useState<
    Record<string, string>
  >({});
  const [pickerLoadingDayId, setPickerLoadingDayId] = useState<string | null>(
    null,
  );
  const [coordinatorUserId, setCoordinatorUserId] = useState('');
  const [coordinatorJobFunctionId, setCoordinatorJobFunctionId] = useState('');
  const [coordinatorFeeInput, setCoordinatorFeeInput] = useState('');
  const [counts, setCounts] = useState<StageCounts>({
    MONTAGEM: 0,
    EXECUCAO: 0,
    DESMONTAGEM: 0,
  });

  const isBusy = useCallback(
    (key: string) => busyKeys.includes(key),
    [busyKeys],
  );

  const loadTeam = useCallback(async () => {
    if (!eventId) return;
    setLoading(true);
    setError(null);
    try {
      setTeam(await getEventTeam(eventId));
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void loadTeam();
  }, [loadTeam]);

  useEffect(() => {
    let active = true;
    void getEventTeamCandidates({ eventId, mode: 'COORDINATOR' })
      .then((list) => {
        if (active) setCoordinatorCandidates(list);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [eventId]);

  const dayDatesKey = useMemo(
    () =>
      [...new Set((team?.days ?? []).map((day) => day.workDate))]
        .sort()
        .join('|'),
    [team?.days],
  );

  useEffect(() => {
    if (!eventId || !dayDatesKey) return;
    let active = true;
    const dates = dayDatesKey.split('|').filter(Boolean);
    void Promise.all(
      dates.map(async (workDate) => {
        try {
          const list = await getEventTeamCandidates({
            eventId,
            workDate,
            mode: 'STAGE',
          });
          return { workDate, list };
        } catch {
          return { workDate, list: null };
        }
      }),
    ).then((entries) => {
      if (!active) return;
      setCandidatesByDate((current) => {
        const next = { ...current };
        for (const entry of entries) {
          if (entry.list) next[entry.workDate] = entry.list;
        }
        return next;
      });
    });
    return () => {
      active = false;
    };
  }, [eventId, dayDatesKey]);

  useEffect(() => {
    if (!team) return;
    const coordinator = team.coordinator;
    setCoordinatorUserId(coordinator?.userId ?? '');
    setCoordinatorJobFunctionId(coordinator?.jobFunctionId ?? '');
    setCoordinatorFeeInput(coordinator ? centsToInput(coordinator.feeCents) : '');
  }, [
    team?.coordinator?.userId,
    team?.coordinator?.jobFunctionId,
    team?.coordinator?.feeCents,
  ]);

  useEffect(() => {
    if (!team) return;
    setCounts({
      MONTAGEM: team.summary.montagemDays,
      EXECUCAO: team.summary.execucaoDays,
      DESMONTAGEM: team.summary.desmontagemDays,
    });
  }, [
    team?.summary.montagemDays,
    team?.summary.execucaoDays,
    team?.summary.desmontagemDays,
  ]);

  async function runTeamMutation(
    key: string,
    action: () => Promise<EventTeamResponse>,
    successMessage?: string,
  ): Promise<boolean> {
    setBusyKeys((current) =>
      current.includes(key) ? current : [...current, key],
    );
    setError(null);
    try {
      const nextTeam = await action();
      setTeam(nextTeam);
      if (successMessage) {
        showValidationAlert({
          tone: 'success',
          title: 'Equipe atualizada',
          messages: [successMessage],
        });
      }
      return true;
    } catch (caught) {
      const message = getErrorMessage(caught);
      setError(message);
      showValidationAlert({
        tone: 'error',
        title: 'Não foi possível atualizar a equipe',
        messages: [message],
      });
      return false;
    } finally {
      setBusyKeys((current) => current.filter((item) => item !== key));
    }
  }

  async function refreshCandidatesForDate(workDate: string) {
    setPickerLoadingDayId(workDate);
    try {
      const list = await getEventTeamCandidates({
        eventId,
        workDate,
        mode: 'STAGE',
      });
      setCandidatesByDate((current) => ({ ...current, [workDate]: list }));
    } catch {
      // Keep the cached list when the background refresh fails.
    } finally {
      setPickerLoadingDayId((current) =>
        current === workDate ? null : current,
      );
    }
  }

  async function handleSaveCoordinator() {
    if (!canEdit) return;
    const coordinatorFeeCents = coordinatorUserId
      ? centsFromCurrencyInput(coordinatorFeeInput)
      : null;
    await runTeamMutation(
      'coordinator',
      () =>
        updateEventTeamCoordinator(eventId, {
          coordinatorUserId: coordinatorUserId || null,
          coordinatorJobFunctionId: coordinatorUserId
            ? coordinatorJobFunctionId || null
            : null,
          coordinatorFeeCents: coordinatorUserId ? coordinatorFeeCents : null,
        }),
      'Coordenação do evento atualizada.',
    );
  }

  async function handleApplyCounts() {
    if (!canEdit) return;
    await runTeamMutation(
      'apply-counts',
      () =>
        updateEventTeamDayCounts(eventId, {
          montagem: counts.MONTAGEM,
          execucao: counts.EXECUCAO,
          desmontagem: counts.DESMONTAGEM,
        }),
      'Quantidade de dias aplicada.',
    );
  }

  async function handleAddOneDay(stageType: EventTeamStageType) {
    if (!canEdit || !team) return;
    const existing =
      stageType === 'MONTAGEM'
        ? team.summary.montagemDays
        : stageType === 'EXECUCAO'
          ? team.summary.execucaoDays
          : team.summary.desmontagemDays;
    const desired = Math.max(existing, counts[stageType]) + 1;
    await runTeamMutation(
      `add-day-${stageType}`,
      () =>
        updateEventTeamDayCounts(eventId, {
          montagem: stageType === 'MONTAGEM' ? desired : undefined,
          execucao: stageType === 'EXECUCAO' ? desired : undefined,
          desmontagem: stageType === 'DESMONTAGEM' ? desired : undefined,
        }),
      `Dia de ${EVENT_TEAM_STAGE_LABELS[stageType]} adicionado.`,
    );
  }

  async function handleRemoveDay(day: EventTeamDay) {
    if (!canEdit) return;
    if (
      day.assignments.length > 0 &&
      !window.confirm(
        `Remover o Dia ${day.dayNumber} e ${day.assignments.length} pessoa(s) vinculada(s)?`,
      )
    ) {
      return;
    }
    if (openPickerDayId === day.id) {
      setOpenPickerDayId(null);
    }
    await runTeamMutation(
      `remove-day-${day.id}`,
      () => deleteEventTeamDay(eventId, day.id),
      `Dia ${day.dayNumber} removido.`,
    );
  }

  async function handleChangeDayDate(
    day: EventTeamDay,
    workDate: string,
  ): Promise<boolean> {
    if (!canEdit) return false;
    return runTeamMutation(`day-date-${day.id}`, () =>
      updateEventTeamDay(eventId, day.id, { workDate }),
    );
  }

  async function handleChangeDayTime(
    day: EventTeamDay,
    field: 'startTime' | 'endTime',
    value: string | null,
  ): Promise<boolean> {
    if (!canEdit) return false;
    return runTeamMutation(`day-${field}-${day.id}`, () =>
      updateEventTeamDay(eventId, day.id, { [field]: value }),
    );
  }

  function handleTogglePicker(day: EventTeamDay) {
    if (openPickerDayId === day.id) {
      setOpenPickerDayId(null);
      return;
    }
    setOpenPickerDayId(day.id);
    setPickerSearchByDay((current) => ({ ...current, [day.id]: '' }));
    void refreshCandidatesForDate(day.workDate);
  }

  async function handleAssignCandidate(
    day: EventTeamDay,
    candidate: EventTeamCandidate,
  ): Promise<boolean> {
    if (!canEdit) return false;
    const primaryFunction = candidate.eligibleFunctions[0];
    if (!primaryFunction) return false;
    const ok = await runTeamMutation(
      `assign-${day.id}-${candidate.userId}`,
      () =>
        createEventTeamAssignment(eventId, day.id, {
          userId: candidate.userId,
          jobFunctionId: primaryFunction.id,
        }),
      `${candidate.name} vinculado(a) ao Dia ${day.dayNumber}.`,
    );
    if (ok) {
      setOpenPickerDayId(null);
    }
    return ok;
  }

  async function handleUpdateAssignment(
    assignment: EventTeamAssignment,
    patch: EventTeamAssignmentUpdateRequest,
  ): Promise<boolean> {
    if (!canEdit) return false;
    return runTeamMutation(
      `assignment-${assignment.id}-${Object.keys(patch).join('-')}`,
      () => updateEventTeamAssignment(eventId, assignment.id, patch),
    );
  }

  async function handleChangeAssignmentFunction(
    assignment: EventTeamAssignment,
    fn: EventTeamEligibleFunction,
  ): Promise<boolean> {
    if (!canEdit) return false;
    return runTeamMutation(
      `assignment-fn-${assignment.id}`,
      () =>
        updateEventTeamAssignment(eventId, assignment.id, {
          jobFunctionId: fn.id,
          feeCents: fn.fixedFeeCents,
          travelExtraCents: isTravel ? fn.travelExtraCents : null,
        }),
      `Função de ${assignment.userName} atualizada para ${fn.label}.`,
    );
  }

  async function handleRemoveAssignment(assignment: EventTeamAssignment) {
    if (!canEdit) return;
    await runTeamMutation(
      `remove-assignment-${assignment.id}`,
      () => deleteEventTeamAssignment(eventId, assignment.id),
      `${assignment.userName} removido(a) da etapa.`,
    );
  }

  const coordinatorOptions = useMemo(() => {
    const options = coordinatorCandidates.map((candidate) => ({
      value: candidate.userId,
      label: candidate.name,
      searchText: `${candidate.name} ${candidate.email} ${candidate.eligibleFunctions
        .map((fn) => fn.label)
        .join(' ')}`,
      meta: candidate as unknown,
    }));
    if (
      coordinatorUserId &&
      !options.some((option) => option.value === coordinatorUserId)
    ) {
      const current = team?.coordinator;
      options.push({
        value: coordinatorUserId,
        label: current?.userName ?? 'Coordenador',
        searchText: current?.userName ?? 'Coordenador',
        meta: null,
      });
    }
    return options;
  }, [coordinatorCandidates, coordinatorUserId, team?.coordinator]);

  const coordinatorFeeCents = team?.coordinator?.feeCents ?? null;

  if (loading && !team) {
    return (
      <div className="sv-surface flex min-h-48 items-center justify-center gap-2 rounded-3xl text-sm text-zinc-500">
        <Loader2 className="size-4 animate-spin text-amber-600" />
        Carregando equipe do evento...
      </div>
    );
  }

  if (!team) {
    return (
      <div className="sv-surface space-y-3 rounded-3xl p-5">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error ?? 'Não foi possível carregar a equipe do evento.'}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void loadTeam()}
        >
          <RefreshCw className="size-4" />
          Tentar novamente
        </Button>
      </div>
    );
  }

  const daysByStage = new Map<EventTeamStageType, EventTeamDay[]>(
    EVENT_TEAM_STAGE_TYPES.map((stageType) => [
      stageType,
      team.days
        .filter((day) => day.stageType === stageType)
        .sort(
          (left, right) =>
            left.workDate.localeCompare(right.workDate) ||
            left.dayNumber - right.dayNumber,
        ),
    ]),
  );

  return (
    <div className="min-w-0 space-y-4" data-event-team-panel={eventId}>
      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {/* Card 1 — Liderança do evento */}
      <section
        data-team-leadership-card="true"
        className="sv-surface sv-spotlight-cone min-w-0 space-y-4 rounded-3xl p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="sv-eyebrow">LIDERANÇA DO EVENTO</p>
            <h2 className="mt-0.5 text-base font-bold text-zinc-900 sm:text-lg">
              Produtor &amp; Coordenador
            </h2>
          </div>
          <span className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-950">
            {team.summary.hasTeam ? 'Equipe definida' : 'Sem equipe'}
          </span>
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <div className="flex min-w-0 items-start gap-3 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-amber-200/70 bg-amber-50 text-amber-700">
              <Briefcase className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                Produtor responsável
              </p>
              <p className="mt-1 text-sm font-bold break-words text-zinc-900">
                {team.producer.name}
              </p>
              <p className="truncate text-xs text-zinc-500">
                {team.producer.email}
              </p>
            </div>
            <Badge variant="secondary">Produtor</Badge>
          </div>

          <div className="min-w-0 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                  Evento é viagem
                </p>
                <p className="mt-0.5 text-xs leading-4 text-zinc-500">
                  Eventos de viagem pré-preenchem o adicional de viagem da
                  equipe.
                </p>
              </div>
              <Badge variant={isTravel ? 'warning' : 'muted'}>
                {isTravel ? 'Viagem ativada' : 'Não é viagem'}
              </Badge>
            </div>
          </div>
        </div>

        <div className="grid gap-3 border-t border-zinc-100 pt-4 lg:grid-cols-[minmax(0,1fr)_240px_auto] lg:items-end">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="team-coordinator" className="text-xs">
              Coordenador do evento
            </Label>
            <SearchableSelect
              id="team-coordinator"
              value={coordinatorUserId || null}
              options={coordinatorOptions}
              onChange={(value, option) => {
                const nextUserId = value ?? '';
                setCoordinatorUserId(nextUserId);
                if (!nextUserId) {
                  setCoordinatorJobFunctionId('');
                  setCoordinatorFeeInput('');
                  return;
                }
                const candidate = option?.meta as
                  | EventTeamCandidate
                  | undefined;
                const coordinatorFunction =
                  candidate?.eligibleFunctions.find(
                    (fn) => fn.roleSlug === 'coordenador',
                  ) ?? candidate?.eligibleFunctions[0];
                setCoordinatorJobFunctionId(coordinatorFunction?.id ?? '');
                setCoordinatorFeeInput(
                  coordinatorFunction
                    ? centsToInput(coordinatorFunction.fixedFeeCents)
                    : '',
                );
              }}
              placeholder="Selecionar coordenador"
              searchPlaceholder="Buscar coordenador..."
              allowClear
              clearAriaLabel="Limpar coordenador"
              disabled={!canEdit || isBusy('coordinator')}
              aria-label="Coordenador do evento"
              renderOption={(option) => {
                const candidate = option.meta as
                  | EventTeamCandidate
                  | undefined;
                return (
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    {candidate ? (
                      <AgendaWarningTags
                        warnings={candidate.agendaWarnings}
                      />
                    ) : null}
                    <span className="truncate text-sm font-medium text-zinc-900">
                      {option.label}
                    </span>
                    {candidate ? (
                      <span className="text-[11px] text-zinc-500">
                        {candidate.eligibleFunctions[0]?.label ?? ''}
                      </span>
                    ) : null}
                  </span>
                );
              }}
              renderValue={(option) => {
                const candidate = option.meta as
                  | EventTeamCandidate
                  | undefined;
                return (
                  <span className="flex min-w-0 items-center gap-1.5 overflow-hidden">
                    {candidate ? (
                      <AgendaWarningTags
                        warnings={candidate.agendaWarnings}
                      />
                    ) : null}
                    <span className="truncate">{option.label}</span>
                  </span>
                );
              }}
            />
            {team.coordinator ? (
              <p className="text-[11px] text-muted-foreground">
                {team.coordinator.userName}
                {team.coordinator.roleLabel
                  ? ` · ${team.coordinator.roleLabel}`
                  : ''}
              </p>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Selecione um usuário com cargo Coordenador.
              </p>
            )}
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="team-coordinator-fee" className="text-xs">
              Cachê do coordenador
            </Label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs text-muted-foreground">
                R$
              </span>
              <Input
                id="team-coordinator-fee"
                value={coordinatorFeeInput}
                onChange={(event) =>
                  setCoordinatorFeeInput(event.target.value)
                }
                inputMode="numeric"
                placeholder="0,00"
                className="pl-9"
                disabled={!canEdit || isBusy('coordinator')}
                aria-label="Cachê do coordenador"
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              {coordinatorUserId
                ? 'Deixe em branco para apagar o valor.'
                : 'Selecione um coordenador para definir o cachê.'}
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Button
              type="button"
              onClick={() => void handleSaveCoordinator()}
              disabled={!canEdit || isBusy('coordinator')}
              className="min-h-10 rounded-xl"
            >
              {isBusy('coordinator') ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              Salvar coordenador
            </Button>
            {team.coordinator ? (
              <span className="text-center text-[10px] text-zinc-500">
                Valor atual: {formatCurrencyCents(coordinatorFeeCents)}
              </span>
            ) : null}
          </div>
        </div>
      </section>

      {/* Card 2 — Quantidade de dias por etapa */}
      <section
        data-team-days-counts-card="true"
        className="sv-surface min-w-0 space-y-4 rounded-3xl p-4 sm:p-5"
      >
        <div>
          <p className="sv-eyebrow">PLANEJAMENTO DE DIAS</p>
          <h2 className="mt-0.5 text-base font-bold text-zinc-900 sm:text-lg">
            Quantidade de dias por etapa
          </h2>
          <p className="mt-1 text-xs leading-5 text-zinc-500">
            Defina rapidamente os dias de Montagem, Execução do evento e
            Desmontagem. Dias com pessoas vinculadas não são removidos
            automaticamente.
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {EVENT_TEAM_STAGE_TYPES.map((stageType) => {
            const label = EVENT_TEAM_STAGE_LABELS[stageType];
            return (
              <div
                key={stageType}
                className="min-w-0 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5"
              >
                <Label
                  htmlFor={`team-days-count-${STAGE_COUNT_KEYS[stageType]}`}
                  className="text-sm font-semibold text-zinc-900"
                >
                  {label}
                </Label>
                <div className="mt-2 flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={() =>
                      setCounts((current) => ({
                        ...current,
                        [stageType]: Math.max(0, current[stageType] - 1),
                      }))
                    }
                    disabled={!canEdit || counts[stageType] <= 0}
                    aria-label={`Diminuir dias de ${label}`}
                  >
                    <Minus className="size-3.5" />
                  </Button>
                  <Input
                    id={`team-days-count-${STAGE_COUNT_KEYS[stageType]}`}
                    value={String(counts[stageType])}
                    onChange={(event) => {
                      const digits = digitsOnly(event.target.value).slice(0, 2);
                      const parsed = digits ? Number(digits) : 0;
                      setCounts((current) => ({
                        ...current,
                        [stageType]: Math.min(99, parsed),
                      }));
                    }}
                    inputMode="numeric"
                    className="h-10 w-16 text-center"
                    disabled={!canEdit}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={() =>
                      setCounts((current) => ({
                        ...current,
                        [stageType]: Math.min(99, current[stageType] + 1),
                      }))
                    }
                    disabled={!canEdit || counts[stageType] >= 99}
                    aria-label={`Aumentar dias de ${label}`}
                  >
                    <Plus className="size-3.5" />
                  </Button>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="mt-2 w-full rounded-xl border border-dashed border-zinc-300 bg-white"
                  onClick={() => void handleAddOneDay(stageType)}
                  disabled={!canEdit || isBusy(`add-day-${stageType}`)}
                >
                  {isBusy(`add-day-${stageType}`) ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Plus className="size-3.5" />
                  )}
                  Adicionar dia
                </Button>
              </div>
            );
          })}
        </div>

        {canEdit ? (
          <div className="flex justify-end">
            <Button
              type="button"
              onClick={() => void handleApplyCounts()}
              disabled={isBusy('apply-counts')}
              className="min-h-10 rounded-xl"
            >
              {isBusy('apply-counts') ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              Aplicar dias
            </Button>
          </div>
        ) : null}
      </section>

      {/* Card 3 — Etapas e Equipe por Dia */}
      <section className="min-w-0 space-y-4" data-team-days-section="true">
        <div>
          <p className="sv-eyebrow">ETAPAS E EQUIPE POR DIA</p>
          <h2 className="mt-0.5 text-base font-bold text-zinc-900 sm:text-lg">
            Montagem, Execução do evento e Desmontagem
          </h2>
        </div>

        {EVENT_TEAM_STAGE_TYPES.map((stageType) => {
          const days = daysByStage.get(stageType) ?? [];
          return (
            <div
              key={stageType}
              data-team-stage-section={stageType}
              className="min-w-0 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-zinc-900">
                  {EVENT_TEAM_STAGE_LABELS[stageType]}
                </h3>
                <Badge variant="secondary">
                  {days.length} dia{days.length === 1 ? '' : 's'}
                </Badge>
              </div>

              {days.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-zinc-200 bg-white/70 px-4 py-5 text-center text-xs text-zinc-500">
                  Nenhum dia de {EVENT_TEAM_STAGE_LABELS[stageType]} criado.
                </div>
              ) : (
                <div className="min-w-0 space-y-3">
                  {days.map((day) => (
                    <TeamDayCard
                      key={day.id}
                      day={day}
                      candidates={candidatesByDate[day.workDate] ?? []}
                      isTravel={isTravel}
                      canEdit={canEdit}
                      pickerOpen={openPickerDayId === day.id}
                      pickerSearch={pickerSearchByDay[day.id] ?? ''}
                      pickerLoading={pickerLoadingDayId === day.workDate}
                      onTogglePicker={handleTogglePicker}
                      onPickerSearchChange={(dayItem, value) =>
                        setPickerSearchByDay((current) => ({
                          ...current,
                          [dayItem.id]: value,
                        }))
                      }
                      onAssignCandidate={handleAssignCandidate}
                      onChangeDate={handleChangeDayDate}
                      onChangeTime={handleChangeDayTime}
                      onRemoveDay={(dayItem) => void handleRemoveDay(dayItem)}
                      onUpdateAssignment={handleUpdateAssignment}
                      onChangeFunction={handleChangeAssignmentFunction}
                      onRemoveAssignment={(assignment) =>
                        void handleRemoveAssignment(assignment)
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* Card 4 — Resumo financeiro */}
      <section
        data-team-financial-summary="true"
        className="sv-surface sv-spotlight-cone min-w-0 rounded-3xl p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="sv-eyebrow">RESUMO FINANCEIRO DA EQUIPE</p>
            <h2 className="mt-0.5 text-base font-bold text-zinc-900 sm:text-lg">
              Previsão de custos
            </h2>
          </div>
          <Badge variant={team.summary.hasTeam ? 'success' : 'muted'}>
            {team.summary.hasTeam ? 'Equipe definida' : 'Sem equipe'}
          </Badge>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-5">
          <div className="rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Coordenador
            </p>
            <p className="sv-stencil mt-1 text-base font-bold text-zinc-900">
              {formatCurrencyCents(team.summary.coordinatorFeeCents)}
            </p>
          </div>
          <div className="rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Cachês das etapas
            </p>
            <p className="sv-stencil mt-1 text-base font-bold text-zinc-900">
              {formatCurrencyCents(team.summary.stageFeesCents)}
            </p>
          </div>
          <div className="rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Adicionais de viagem
            </p>
            <p className="sv-stencil mt-1 text-base font-bold text-zinc-900">
              {formatCurrencyCents(team.summary.travelExtrasCents)}
            </p>
          </div>
          <div className="rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Outros adicionais
            </p>
            <p className="sv-stencil mt-1 text-base font-bold text-zinc-900">
              {formatCurrencyCents(team.summary.otherExtrasCents)}
            </p>
          </div>
          <div className="col-span-2 rounded-2xl border border-amber-300/80 bg-amber-50/70 p-3 lg:col-span-1">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-amber-800 uppercase">
              Total previsto de equipe
            </p>
            <p className="sv-stencil mt-1 text-lg font-bold text-amber-950">
              {formatCurrencyCents(team.summary.grandTotalCents)}
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
          <span>
            {team.summary.teamMembersCount} pessoa
            {team.summary.teamMembersCount === 1 ? '' : 's'} única
            {team.summary.teamMembersCount === 1 ? '' : 's'} vinculada
            {team.summary.teamMembersCount === 1 ? '' : 's'}
          </span>
          <span>·</span>
          <span>
            {team.days.length} dia{team.days.length === 1 ? '' : 's'} planejado
            {team.days.length === 1 ? '' : 's'}
          </span>
        </div>
      </section>
    </div>
  );
}

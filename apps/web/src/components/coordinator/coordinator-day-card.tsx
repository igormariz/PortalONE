import { useEffect, useMemo, useState } from 'react';
import {
  EVENT_TEAM_STAGE_LABELS,
  type CoordinatorAssignment,
  type CoordinatorCheckpointType,
  type CoordinatorDay,
  type EventTeamAttendanceStatus,
} from '@portalone/shared';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Loader2,
  Play,
  Plus,
  Save,
  UserCheck,
  UserX,
  Wrench,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getErrorMessage, initials } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  AgendaWarningTags,
  COORDINATOR_STAGE_THEME,
  formatDateBr,
  formatDateTimePlain,
} from './coordinator-ui';

function ManualBadge() {
  return (
    <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] leading-3 font-bold text-amber-900">
      Manual
    </span>
  );
}

function CoordinatorAssignmentCard({
  assignment,
  canManage,
  onUpdateAttendance,
}: {
  assignment: CoordinatorAssignment;
  canManage: boolean;
  onUpdateAttendance: (
    assignment: CoordinatorAssignment,
    attendanceStatus: EventTeamAttendanceStatus,
    attendanceNotes: string,
  ) => Promise<void>;
}) {
  const [notes, setNotes] = useState(assignment.attendanceNotes);
  const [savingStatus, setSavingStatus] =
    useState<EventTeamAttendanceStatus | null>(null);
  const [savingNotes, setSavingNotes] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);

  useEffect(() => {
    setNotes(assignment.attendanceNotes);
  }, [assignment.attendanceNotes]);

  const notesDirty = notes.trim() !== assignment.attendanceNotes;

  async function applyStatus(status: EventTeamAttendanceStatus) {
    if (!canManage || savingStatus || savingNotes) return;
    setNoteError(null);
    setSavingStatus(status);
    try {
      await onUpdateAttendance(assignment, status, notes);
    } catch {
      setNotes(assignment.attendanceNotes);
    } finally {
      setSavingStatus(null);
    }
  }

  async function saveNotes() {
    if (!canManage || savingNotes || savingStatus) return;
    setNoteError(null);
    setSavingNotes(true);
    try {
      await onUpdateAttendance(
        assignment,
        assignment.attendanceStatus,
        notes,
      );
    } catch (caught) {
      setNoteError(getErrorMessage(caught));
    } finally {
      setSavingNotes(false);
    }
  }

  const statusOptions: Array<{
    value: 'PRESENT' | 'ABSENT';
    label: string;
    activeClass: string;
    idleClass: string;
  }> = [
    {
      value: 'PRESENT',
      label: 'Presente',
      activeClass: 'border-emerald-600 bg-emerald-600 text-white shadow-xs',
      idleClass:
        'border-emerald-200 bg-white text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50',
    },
    {
      value: 'ABSENT',
      label: 'Ausente',
      activeClass: 'border-rose-600 bg-rose-600 text-white shadow-xs',
      idleClass:
        'border-rose-200 bg-white text-rose-700 hover:border-rose-300 hover:bg-rose-50',
    },
  ];

  return (
    <article
      data-coordinator-assignment-card={assignment.id}
      data-assignment-id={assignment.id}
      data-attendance-status={assignment.attendanceStatus}
      data-coordinator-technical-assignment={
        assignment.isTechnicalExecution ? 'true' : undefined
      }
      className={cn(
        'min-w-0 space-y-3 rounded-2xl border p-3.5 shadow-2xs md:space-y-2 md:p-3',
        assignment.isTechnicalExecution
          ? 'border-blue-200/80 bg-blue-50/40'
          : 'border-zinc-200/85 bg-white',
      )}
    >
      <div className="flex min-w-0 items-start gap-2.5 md:gap-2">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-amber-200/80 bg-amber-50 text-[11px] font-bold text-amber-900 md:h-8 md:w-8 md:text-xs">
          {initials(assignment.userName)}
        </span>
        <div className="min-w-0 flex-1 space-y-1 md:space-y-0.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
            <span
              className="min-w-0 max-w-full truncate text-sm leading-5 font-bold text-zinc-900 md:text-xs md:leading-4"
              title={assignment.userName}
            >
              {assignment.userName}
            </span>
            {assignment.addedByCoordinator ? (
              <span
                data-coordinator-added-by-coordinator="true"
                className="inline-flex shrink-0 items-center rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10px] leading-3 font-semibold text-violet-900 md:px-1.5"
              >
                Adicionado em campo
              </span>
            ) : null}
            <AgendaWarningTags
              warnings={assignment.agendaWarnings}
              className="min-w-0 max-w-full flex-wrap"
            />
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <p className="text-xs leading-4 break-words text-zinc-500">
              {assignment.roleLabel || 'Sem função'}
            </p>
            {assignment.isTechnicalExecution ? (
              <span
                data-coordinator-technical-role-tag="true"
                data-technical-job-role-name={
                  assignment.technicalJobRoleName ?? 'Técnico de execução'
                }
                className="inline-flex max-w-full items-center gap-1 rounded-full border border-blue-300/80 bg-blue-100/70 px-2 py-0.5 text-[10px] leading-3 font-bold whitespace-normal text-blue-950"
              >
                <Wrench className="h-2.5 w-2.5 shrink-0" />
                {assignment.technicalJobRoleName ?? 'Técnico de execução'}
              </span>
            ) : null}
          </div>
          {assignment.notes ? (
            <p className="text-[11px] leading-4 break-words text-zinc-400">
              Obs. logística: {assignment.notes}
            </p>
          ) : null}
        </div>
      </div>

      <div
        className="grid grid-cols-2 gap-2"
        role="group"
        aria-label={`Lista de presença de ${assignment.userName}`}
      >
        {statusOptions.map((option) => {
          const active = assignment.attendanceStatus === option.value;
          const saving = savingStatus === option.value;
          const Icon = option.value === 'PRESENT' ? UserCheck : UserX;
          return (
            <button
              key={option.value}
              type="button"
              data-attendance-option={option.value}
              aria-pressed={active}
              disabled={!canManage || savingStatus !== null || savingNotes}
              onClick={() => void applyStatus(option.value)}
              className={cn(
                'inline-flex h-11 min-w-0 items-center justify-center gap-1 rounded-xl border px-1.5 text-[11px] leading-3 font-bold whitespace-nowrap transition-colors sm:text-xs md:h-8 md:px-2 md:text-xs',
                active ? option.activeClass : option.idleClass,
                !canManage && 'cursor-default opacity-80',
              )}
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              ) : (
                <Icon className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>

      {canManage ? (
        <div className="space-y-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <Input
              data-attendance-notes={assignment.id}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              onBlur={(event) => {
                if (!notesDirty) return;
                const next = event.relatedTarget;
                if (
                  next instanceof HTMLElement &&
                  next.closest(
                    `[data-coordinator-assignment-card="${assignment.id}"] [data-attendance-option]`,
                  )
                ) {
                  return;
                }
                void saveNotes();
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  if (notesDirty) void saveNotes();
                }
              }}
              placeholder="Observação opcional (atraso, substituição...)"
              aria-label={`Observação de presença de ${assignment.userName}`}
              maxLength={2000}
              disabled={savingNotes || savingStatus !== null}
              className="h-10 min-w-0 flex-1 text-xs md:h-8 md:px-2.5 md:text-xs"
            />
            {notesDirty ? (
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-10 shrink-0 rounded-xl md:size-8"
                aria-label={`Salvar observação de ${assignment.userName}`}
                title="Salvar observação"
                onClick={() => void saveNotes()}
                disabled={savingNotes || savingStatus !== null}
              >
                {savingNotes ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Save className="size-3.5" />
                )}
              </Button>
            ) : null}
          </div>
          {noteError ? (
            <p className="text-[11px] text-rose-700">{noteError}</p>
          ) : null}
        </div>
      ) : assignment.attendanceNotes ? (
        <p className="rounded-xl border border-zinc-200/80 bg-[#faf9f6] px-2.5 py-2 text-[11px] leading-4 break-words text-zinc-600">
          Observação: {assignment.attendanceNotes}
        </p>
      ) : null}

      {assignment.attendanceStatus !== 'PENDING' &&
      assignment.attendanceMarkedAt ? (
        <p
          data-coordinator-attendance-meta="true"
          className="flex min-w-0 items-start gap-1.5 text-[11px] leading-4 text-zinc-500 md:gap-1 md:text-[11px] md:leading-tight"
        >
          <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600 md:mt-0" />
          <span className="min-w-0 break-words">
            Marcado por {assignment.attendanceMarkedByName ?? 'Usuário'} em{' '}
            {formatDateTimePlain(assignment.attendanceMarkedAt)}
          </span>
        </p>
      ) : null}
    </article>
  );
}

export function CoordinatorDayCard({
  day,
  canManage,
  checkpointBusyKey,
  onRequestCheckpoint,
  onUpdateAttendance,
  onOpenAddPerson,
}: {
  day: CoordinatorDay;
  canManage: boolean;
  checkpointBusyKey: string | null;
  onRequestCheckpoint: (
    day: CoordinatorDay,
    checkpoint: CoordinatorCheckpointType,
  ) => void | Promise<void>;
  onUpdateAttendance: (
    assignment: CoordinatorAssignment,
    attendanceStatus: EventTeamAttendanceStatus,
    attendanceNotes: string,
  ) => Promise<void>;
  onOpenAddPerson: (day: CoordinatorDay) => void;
}) {
  const theme = COORDINATOR_STAGE_THEME[day.stageType];
  const stageLabel = EVENT_TEAM_STAGE_LABELS[day.stageType];
  const regularAssignments = useMemo(
    () => day.assignments.filter((assignment) => !assignment.isTechnicalExecution),
    [day.assignments],
  );
  const technicalAssignments = useMemo(
    () => day.assignments.filter((assignment) => assignment.isTechnicalExecution),
    [day.assignments],
  );

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    for (const assignment of day.assignments) {
      if (assignment.attendanceStatus === 'PRESENT') present += 1;
      else if (assignment.attendanceStatus === 'ABSENT') absent += 1;
    }
    return { present, absent };
  }, [day.assignments]);

  const startBusy = checkpointBusyKey === `${day.id}:START`;
  const finishBusy = checkpointBusyKey === `${day.id}:FINISH`;
  const timeLabel = day.startTime
    ? `${day.startTime}${day.endTime ? ` – ${day.endTime}` : ''}`
    : day.endTime
      ? `até ${day.endTime}`
      : '';

  return (
    <article
      data-coordinator-day-card={day.id}
      data-stage-type={day.stageType}
      data-work-date={day.workDate}
      data-added-by-coordinator={day.addedByCoordinator ? 'true' : 'false'}
      className={cn(
        'min-w-0 overflow-hidden rounded-3xl border bg-white shadow-xs',
        theme.frame,
      )}
    >
      <header
        data-coordinator-day-header={day.stageType}
        className={cn(
          'flex min-w-0 flex-col gap-2 px-3.5 py-3 sm:flex-row sm:items-start sm:justify-between',
          theme.header,
        )}
      >
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-xl border',
              theme.icon,
            )}
          >
            <CalendarDays className="size-4" />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <h3 className="text-sm font-bold break-words text-zinc-900 sm:text-base">
                {stageLabel} · Dia {day.dayNumber} — {formatDateBr(day.workDate)}
              </h3>
              {day.addedByCoordinator ? (
                <span
                  data-coordinator-day-added-badge="true"
                  className="inline-flex items-center rounded-full border border-violet-300/80 bg-violet-50 px-2 py-0.5 text-[10px] leading-3 font-semibold text-violet-900"
                >
                  Adicionado em campo
                </span>
              ) : null}
            </div>
            {timeLabel ? (
              <p className="flex flex-wrap items-center gap-1 text-xs font-semibold text-zinc-700">
                <Clock className="size-3.5 shrink-0" />
                <span>{timeLabel}</span>
              </p>
            ) : null}
          </div>
        </div>
        <Badge
          variant={
            day.finishedAt
              ? 'success'
              : day.startedAt
                ? 'warning'
                : 'secondary'
          }
          className="w-fit text-[10px]"
        >
          {day.finishedAt
            ? 'Finalizada'
            : day.startedAt
              ? 'Em andamento'
              : 'Não iniciada'}
        </Badge>
      </header>

      <div className={cn('min-w-0 space-y-4 p-3.5', theme.body)}>
        <section
          data-coordinator-stage-section={day.id}
          className="flex min-w-0 flex-col gap-2.5 rounded-2xl border border-black/[0.06] bg-white/85 p-3 md:flex-row md:items-center md:justify-between md:gap-4"
        >
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-zinc-900">Status da etapa</p>
            <div className="mt-1.5 space-y-1.5 text-xs text-zinc-600">
              {!day.startedAt ? (
                <p className="font-medium text-zinc-500">Não iniciada</p>
              ) : (
                <p className="flex min-w-0 flex-wrap items-center gap-1.5 break-words">
                  <span className="size-1.5 shrink-0 rounded-full bg-amber-500" />
                  <span>
                    Iniciada em {formatDateTimePlain(day.startedAt)}
                  </span>
                  {day.startedIsManual ? <ManualBadge /> : null}
                  {day.startedByName ? (
                    <span className="text-[11px] text-zinc-400">
                      · {day.startedByName}
                    </span>
                  ) : null}
                </p>
              )}
              {day.finishedAt ? (
                <p className="flex min-w-0 flex-wrap items-center gap-1.5 break-words">
                  <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
                  <span>
                    Finalizada em {formatDateTimePlain(day.finishedAt)}
                  </span>
                  {day.finishedIsManual ? <ManualBadge /> : null}
                  {day.finishedByName ? (
                    <span className="text-[11px] text-zinc-400">
                      · {day.finishedByName}
                    </span>
                  ) : null}
                </p>
              ) : null}
            </div>
          </div>

          {canManage ? (
            <div className="grid gap-2 md:block md:shrink-0">
              {!day.startedAt ? (
                <Button
                  type="button"
                  data-coordinator-checkpoint-trigger="START"
                  aria-label={`Iniciar ${stageLabel}`}
                  className="min-h-12 w-full rounded-2xl bg-zinc-900 text-sm font-bold text-white hover:bg-zinc-800 md:h-10 md:min-h-10 md:w-auto md:min-w-[200px] md:px-5"
                  disabled={startBusy || finishBusy}
                  onClick={() => void onRequestCheckpoint(day, 'START')}
                >
                  {startBusy ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Play className="size-4" />
                  )}
                  Iniciar {stageLabel}
                </Button>
              ) : !day.finishedAt ? (
                <Button
                  type="button"
                  data-coordinator-checkpoint-trigger="FINISH"
                  aria-label={`Finalizar ${stageLabel}`}
                  className="min-h-12 w-full rounded-2xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700 md:h-10 md:min-h-10 md:w-auto md:min-w-[200px] md:px-5"
                  disabled={startBusy || finishBusy}
                  onClick={() => void onRequestCheckpoint(day, 'FINISH')}
                >
                  {finishBusy ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="size-4" />
                  )}
                  Finalizar {stageLabel}
                </Button>
              ) : (
                <p className="flex items-center justify-center gap-1.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800 md:w-auto md:min-w-[200px] md:px-5 md:py-2">
                  <CheckCircle2 className="size-4" />
                  Etapa finalizada
                </p>
              )}
            </div>
          ) : (
            <p className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-[11px] text-zinc-500 md:w-auto md:shrink-0">
              Visualização somente leitura.
            </p>
          )}
        </section>

        <section
          data-coordinator-attendance-section={day.id}
          className="min-w-0 space-y-2.5"
        >
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-bold text-zinc-900">Lista de presença</p>
              <p
                data-coordinator-attendance-summary={day.id}
                className="mt-0.5 text-xs font-medium text-zinc-600"
              >
                {`Presentes: ${counts.present} · Ausentes: ${counts.absent}`}
              </p>
            </div>
            {canManage ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-coordinator-add-person={day.id}
                className="min-h-11 rounded-xl border-amber-300 bg-white text-amber-950 hover:bg-amber-50"
                onClick={() => onOpenAddPerson(day)}
              >
                <Plus className="size-4" />
                Adicionar pessoa
              </Button>
            ) : null}
          </div>

          {day.assignments.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-black/[0.08] bg-white/70 px-3 py-4 text-center text-xs text-zinc-500">
              Nenhuma pessoa vinculada nesta etapa.
            </p>
          ) : (
            <div className="min-w-0 space-y-3">
              {regularAssignments.length > 0 ? (
                <div
                  data-coordinator-regular-section={day.id}
                  className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
                >
                  {regularAssignments.map((assignment) => (
                    <CoordinatorAssignmentCard
                      key={assignment.id}
                      assignment={assignment}
                      canManage={canManage}
                      onUpdateAttendance={onUpdateAttendance}
                    />
                  ))}
                </div>
              ) : null}

              {technicalAssignments.length > 0 ? (
                <section
                  data-coordinator-technical-section={day.id}
                  className="min-w-0 space-y-2.5 border-t border-blue-200/70 pt-3"
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <h4 className="text-xs font-bold tracking-wide text-blue-950">
                      Equipe técnica de execução
                    </h4>
                    <span
                      data-coordinator-technical-count={technicalAssignments.length}
                      className="sv-stencil inline-flex items-center rounded-full border border-blue-200/80 bg-blue-100/70 px-2 py-0.5 text-[10px] leading-3 font-bold text-blue-900"
                    >
                      {technicalAssignments.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                    {technicalAssignments.map((assignment) => (
                      <CoordinatorAssignmentCard
                        key={assignment.id}
                        assignment={assignment}
                        canManage={canManage}
                        onUpdateAttendance={onUpdateAttendance}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          )}
        </section>
      </div>

      <footer
        className={cn(
          'flex min-w-0 flex-wrap items-center justify-between gap-2 border-t px-3.5 py-2 text-[10px]',
          theme.footer,
        )}
      >
        <span className="font-mono font-semibold tracking-wider uppercase">
          {stageLabel} · Dia {day.dayNumber}
        </span>
        <span className="font-medium">
          {day.assignments.length}{' '}
          {day.assignments.length === 1 ? 'pessoa' : 'pessoas'}
        </span>
      </footer>
    </article>
  );
}

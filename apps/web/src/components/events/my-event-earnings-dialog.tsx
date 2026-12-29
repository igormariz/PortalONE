import {
  EVENT_TEAM_STAGE_LABELS,
  formatAttendanceLateLabel,
  type MyEventRow,
  type MyEventStageEarning,
} from '@portalone/shared';
import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  Award,
  CalendarDays,
  Clock,
  Coins,
  Hammer,
  PackageOpen,
  Play,
  Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatCurrencyCents } from '@/lib/format';
import { cn } from '@/lib/utils';

type StageTheme = {
  frame: string;
  header: string;
  body: string;
  iconWrap: string;
  icon: LucideIcon;
  badge: string;
  subtotal: string;
};

const STAGE_THEME: Record<MyEventStageEarning['stageType'], StageTheme> = {
  MONTAGEM: {
    frame: 'border-amber-300/90 border-l-4 border-l-amber-500',
    header: 'border-b border-amber-200/80 bg-amber-100/75',
    body: 'bg-amber-50/40',
    iconWrap: 'border-amber-200/80 bg-amber-100/80 text-amber-800',
    icon: Hammer,
    badge: 'border-amber-300/80 bg-white/80 text-amber-900',
    subtotal: 'border-amber-200/70 text-amber-950',
  },
  EXECUCAO: {
    frame: 'border-blue-300/90 border-l-4 border-l-blue-500',
    header: 'border-b border-blue-200/80 bg-blue-100/75',
    body: 'bg-blue-50/40',
    iconWrap: 'border-blue-200/80 bg-blue-100/80 text-blue-800',
    icon: Play,
    badge: 'border-blue-300/80 bg-white/80 text-blue-900',
    subtotal: 'border-blue-200/70 text-blue-950',
  },
  DESMONTAGEM: {
    frame: 'border-violet-300/90 border-l-4 border-l-violet-500',
    header: 'border-b border-violet-200/80 bg-violet-100/75',
    body: 'bg-violet-50/40',
    iconWrap: 'border-violet-200/80 bg-violet-100/80 text-violet-800',
    icon: PackageOpen,
    badge: 'border-violet-300/80 bg-white/80 text-violet-900',
    subtotal: 'border-violet-200/70 text-violet-950',
  },
};

function formatDateBrFromIsoDate(value: string): string {
  const [year, month, day] = value.split('-');
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}

function formatBrlCents(value: number): string {
  return formatCurrencyCents(value).replace(/\u00a0/g, ' ');
}

function StageEarningCard({ stage }: { stage: MyEventStageEarning }) {
  const theme = STAGE_THEME[stage.stageType];
  const isAbsent = stage.isAbsent || stage.attendanceStatus === 'ABSENT';
  const isLate =
    !isAbsent && stage.isLate && stage.lateMinutes >= 1;
  const Icon = isAbsent ? AlertTriangle : theme.icon;
  const stageLabel = EVENT_TEAM_STAGE_LABELS[stage.stageType];
  const showTravelExtra = stage.travelExtraCents > 0;
  const showOtherExtra = stage.otherExtraCents > 0;

  return (
    <article
      data-my-event-stage={stage.stageType}
      data-my-event-stage-absent={isAbsent ? 'true' : 'false'}
      data-my-event-stage-attendance={stage.attendanceStatus}
      data-my-event-stage-late={isLate ? 'true' : 'false'}
      data-my-event-stage-late-minutes={isLate ? stage.lateMinutes : undefined}
      className={cn(
        'min-w-0 overflow-hidden rounded-2xl border bg-white shadow-2xs',
        isAbsent
          ? 'border-red-300 border-l-4 border-l-red-500'
          : theme.frame,
      )}
    >
      <header
        className={cn(
          'flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5',
          isAbsent
            ? 'border-b border-red-200/80 bg-red-100/75'
            : theme.header,
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-xl border',
              isAbsent
                ? 'border-red-200/80 bg-red-100/80 text-red-700'
                : theme.iconWrap,
            )}
          >
            <Icon className="size-4" />
          </span>
          <h3 className="min-w-0 text-sm font-bold break-words text-zinc-900">
            {stageLabel} · Dia {stage.dayNumber} —{' '}
            {formatDateBrFromIsoDate(stage.workDate)}
          </h3>
        </div>
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
          {isAbsent ? (
            <span
              data-my-event-stage-absent-badge="true"
              className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-red-800"
            >
              <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
              Falta
            </span>
          ) : null}
          {isLate ? (
            <span
              data-my-event-stage-late-badge="true"
              className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900"
            >
              <Clock className="size-3 shrink-0" aria-hidden="true" />
              {formatAttendanceLateLabel(stage.lateMinutes)}
            </span>
          ) : null}
          {stage.roleLabel ? (
            <span
              data-my-event-role-tag="true"
              className={cn(
                'inline-flex max-w-full items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold break-words',
                theme.badge,
              )}
            >
              {stage.roleLabel}
            </span>
          ) : null}
          {stage.isTechnicalExecution ? (
            <span
              data-my-event-technical-role-tag="true"
              data-technical-job-role-name={
                stage.technicalJobRoleName ?? 'Técnico de execução'
              }
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-blue-300/80 bg-blue-100/75 px-2.5 py-0.5 text-[11px] font-semibold break-words text-blue-950"
            >
              <Wrench className="size-3 shrink-0" />
              {stage.technicalJobRoleName ?? 'Técnico de execução'}
            </span>
          ) : null}
        </div>
      </header>

      {isAbsent ? (
        <div className="bg-red-50/40 px-3.5 py-3 text-sm">
          <div
            data-my-event-stage-absent-alert="true"
            className="flex min-w-0 items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-xs leading-5 font-bold text-red-800"
          >
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span className="min-w-0 break-words">
              Falta nesta etapa — valores zerados
            </span>
          </div>
        </div>
      ) : (
        <div className={cn('space-y-1.5 px-3.5 py-3 text-sm', theme.body)}>
          <div className="flex items-center justify-between gap-3">
            <span className="text-zinc-600">Cachê</span>
            <span className="font-medium tabular-nums text-zinc-900">
              {formatBrlCents(stage.feeCents)}
            </span>
          </div>
          {showTravelExtra ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-zinc-600">Adicional de viagem</span>
              <span className="font-medium tabular-nums text-zinc-900">
                {formatBrlCents(stage.travelExtraCents)}
              </span>
            </div>
          ) : null}
          {showOtherExtra ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-zinc-600">Outros adicionais</span>
              <span className="font-medium tabular-nums text-zinc-900">
                {formatBrlCents(stage.otherExtraCents)}
              </span>
            </div>
          ) : null}
          <div
            className={cn(
              'mt-2 flex items-center justify-between gap-3 border-t pt-2',
              theme.subtotal,
            )}
          >
            <span className="text-xs font-semibold tracking-wide">
              Subtotal
            </span>
            <span className="text-sm font-bold tabular-nums">
              {formatBrlCents(stage.subtotalCents)}
            </span>
          </div>
        </div>
      )}
    </article>
  );
}

export function MyEventEarningsDialog({
  event,
  onClose,
}: {
  event: MyEventRow | null;
  onClose: () => void;
}) {
  const regularStages =
    event?.stageBreakdown.filter((stage) => !stage.isTechnicalExecution) ?? [];
  const technicalStages =
    event?.stageBreakdown.filter((stage) => stage.isTechnicalExecution) ?? [];
  const eventAbsenceOnly = Boolean(
    event &&
      (event.allStagesAbsent ||
        (event.hasAbsence && event.totalEarnedCents === 0)),
  );

  return (
    <Dialog
      open={event !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {event ? (
        <DialogContent
          className="max-w-xl"
          data-my-event-earnings-dialog="true"
        >
          <DialogHeader>
            <div className="flex min-w-0 items-start gap-3 pr-5">
              <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-100/80 text-amber-700">
                <Coins className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="sv-eyebrow">Ganhos do evento</p>
                <DialogTitle className="mt-1 text-base break-words sm:text-lg">
                  <span
                    data-my-event-earnings-code={event.eventCode}
                    className="sv-stencil mr-1.5 inline-flex rounded-full border border-zinc-200 bg-[#faf9f6] px-2 py-0.5 align-middle text-[10px] font-bold text-zinc-700"
                  >
                    {event.eventCode}
                  </span>
                  {event.eventName}
                </DialogTitle>
                <DialogDescription className="mt-1 flex items-center gap-1.5 text-xs sm:text-sm">
                  <CalendarDays className="size-3.5 shrink-0 text-amber-600" />
                  {formatDateBrFromIsoDate(event.eventDate)}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <DialogBody className="space-y-4 bg-[#fcfbf9]">
            {event.stageBreakdown.length > 0 ? (
              <section className="space-y-2.5" aria-label="Etapas do evento">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-mono text-[10px] font-semibold tracking-[0.14em] text-zinc-500 uppercase">
                    Etapas do evento
                  </h2>
                  <span className="text-[11px] font-medium text-zinc-500">
                    {event.stageBreakdown.length}{' '}
                    {event.stageBreakdown.length === 1 ? 'etapa' : 'etapas'}
                  </span>
                </div>
                <div className="space-y-3">
                  {regularStages.map((stage) => (
                    <StageEarningCard
                      key={stage.assignmentId}
                      stage={stage}
                    />
                  ))}
                </div>
                {technicalStages.length > 0 ? (
                  <div
                    data-my-event-technical-section="true"
                    className="space-y-2.5 border-t border-blue-200/80 pt-3"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <h3 className="text-xs font-bold tracking-wide text-blue-950">
                        Equipe técnica de execução
                      </h3>
                      <span
                        data-my-event-technical-count={technicalStages.length}
                        className="sv-stencil inline-flex items-center rounded-full border border-blue-200/80 bg-blue-100/70 px-2 py-0.5 text-[10px] leading-3 font-bold text-blue-900"
                      >
                        {technicalStages.length}
                      </span>
                    </div>
                    <div className="space-y-3">
                      {technicalStages.map((stage) => (
                        <StageEarningCard
                          key={stage.assignmentId}
                          stage={stage}
                        />
                      ))}
                    </div>
                  </div>
                ) : null}
              </section>
            ) : null}

            {event.isCoordinator ? (
              <section
                data-my-event-coordinator="true"
                className="sv-warm-amber-glow sv-spotlight-cone rounded-2xl p-4"
              >
                <div className="relative flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-100/80 text-amber-800">
                      <Award className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-zinc-900">
                        Coordenação do evento
                      </p>
                      <p className="mt-0.5 text-xs leading-5 text-zinc-600">
                        Valor recebido pela coordenação
                      </p>
                    </div>
                  </div>
                  <p className="shrink-0 text-right text-base font-bold tabular-nums text-amber-900 sm:text-lg">
                    {formatBrlCents(event.coordinatorFeeCents)}
                  </p>
                </div>
              </section>
            ) : null}
          </DialogBody>

          <DialogFooter className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 sm:justify-start">
              <span className="text-xs font-medium text-zinc-500 sm:text-sm">
                Total ganho no evento
              </span>
              {eventAbsenceOnly ? (
                <span
                  data-my-event-total-absence="true"
                  className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2.5 py-1 text-sm font-bold text-red-800"
                >
                  <AlertTriangle
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  Falta
                </span>
              ) : (
                <span className="text-xl font-bold tabular-nums text-zinc-900">
                  {formatBrlCents(event.totalEarnedCents)}
                </span>
              )}
            </div>
            <Button
              type="button"
              className="min-h-11 w-full sm:w-auto"
              onClick={onClose}
            >
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

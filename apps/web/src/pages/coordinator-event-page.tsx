import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  EVENT_TEAM_STAGE_LABELS,
  type CoordinatorAssignment,
  type CoordinatorAssignmentCreateRequest,
  type CoordinatorCheckpointRequest,
  type CoordinatorCheckpointType,
  type CoordinatorDay,
  type CoordinatorDayCreateRequest,
  type CoordinatorEligibleFunction,
  type CoordinatorCandidate,
  type CoordinatorEventDetail,
  type EventTeamAttendanceStatus,
  type EventTeamStageType,
} from '@portalone/shared';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Download,
  FileText,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Truck,
  UserRound,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { CoordinatorAddDayDialog } from '@/components/coordinator/coordinator-add-day-dialog';
import { CoordinatorAddPersonDialog } from '@/components/coordinator/coordinator-add-person-dialog';
import { CoordinatorCheckpointDialog } from '@/components/coordinator/coordinator-checkpoint-dialog';
import { CoordinatorDayCard } from '@/components/coordinator/coordinator-day-card';
import {
  formatDateBr,
  formatDateTimePlain,
  formatWeekdayDate,
} from '@/components/coordinator/coordinator-ui';
import {
  EventLifecycleBadge,
  EventOperationalTags,
} from '@/components/events/event-lifecycle-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useValidationAlert } from '@/components/ui/floating-alert';
import { StudioEmptyState } from '@/components/ui/studio-primitives';
import { downloadBlob } from '@/lib/download';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  createCoordinatorAssignment,
  createCoordinatorDay,
  fetchCurrentTechnicalProjectBlob,
  fetchSeparatedEquipmentPdfBlob,
  getCoordinatorEvent,
  registerCoordinatorCheckpoint,
  updateCoordinatorAttendance,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

const COORDINATOR_STAGE_ORDER: Record<EventTeamStageType, number> = {
  MONTAGEM: 0,
  EXECUCAO: 1,
  DESMONTAGEM: 2,
};

function sortCoordinatorDays(days: CoordinatorDay[]): CoordinatorDay[] {
  return [...days].sort(
    (left, right) =>
      COORDINATOR_STAGE_ORDER[left.stageType] -
        COORDINATOR_STAGE_ORDER[right.stageType] ||
      left.dayNumber - right.dayNumber ||
      left.workDate.localeCompare(right.workDate) ||
      left.id.localeCompare(right.id),
  );
}

function attendanceCountsForDay(day: CoordinatorDay): {
  present: number;
  absent: number;
} {
  let present = 0;
  let absent = 0;
  for (const assignment of day.assignments) {
    if (assignment.attendanceStatus === 'PRESENT') present += 1;
    else if (assignment.attendanceStatus === 'ABSENT') absent += 1;
  }
  return { present, absent };
}

function attendanceStatusLabel(
  status: CoordinatorAssignment['attendanceStatus'],
): string {
  if (status === 'PRESENT') return 'Presente';
  if (status === 'ABSENT') return 'Ausente';
  return 'Pendente';
}

function completedAttendanceChipClass(
  status: CoordinatorAssignment['attendanceStatus'],
): string {
  if (status === 'PRESENT') {
    return 'border-emerald-200/90 bg-emerald-50 text-emerald-800';
  }
  if (status === 'ABSENT') {
    return 'border-rose-200/90 bg-rose-50 text-rose-800';
  }
  return 'border-zinc-200 bg-zinc-50 text-zinc-600';
}

export function CoordinatorEventPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { showValidationAlert } = useValidationAlert();
  const [detail, setDetail] = useState<CoordinatorEventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [checkpointBusyKey, setCheckpointBusyKey] = useState<string | null>(
    null,
  );
  const [checkpointDialog, setCheckpointDialog] = useState<{
    dayId: string;
    checkpoint: CoordinatorCheckpointType;
  } | null>(null);
  const [addDayOpen, setAddDayOpen] = useState(false);
  const [addPersonDayId, setAddPersonDayId] = useState<string | null>(null);
  const [completedExpanded, setCompletedExpanded] = useState(false);
  const [downloadingEquipmentPdf, setDownloadingEquipmentPdf] = useState(false);
  const [downloadingTechnicalProject, setDownloadingTechnicalProject] =
    useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!eventId) return;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const result = await getCoordinatorEvent(eventId);
        setDetail(result);
      } catch (caught) {
        if (!silent) setError(getErrorMessage(caught));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [eventId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useRealtimeSubscription({
    domains: ['coordinator', 'events', 'logistics_team', 'equipment_lists'],
    eventId: eventId ?? null,
    debounceMs: 200,
    onEvent: () => {
      void load(true);
    },
  });

  useRealtimeSubscription({
    domains: ['coordinator'],
    debounceMs: 150,
    onEvent: (envelope) => {
      if (envelope.action === 'settings.updated') {
        void load(true);
      }
    },
  });

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const checkpointDay = checkpointDialog
    ? (detail?.days.find((day) => day.id === checkpointDialog.dayId) ?? null)
    : null;
  const addPersonDay = addPersonDayId
    ? (detail?.days.find((day) => day.id === addPersonDayId) ?? null)
    : null;

  const orderedDays = useMemo(
    () => sortCoordinatorDays(detail?.days ?? []),
    [detail?.days],
  );
  const completedDays = useMemo(
    () => orderedDays.filter((day) => Boolean(day.finishedAt)),
    [orderedDays],
  );
  const activeDay = useMemo(
    () => orderedDays.find((day) => !day.finishedAt) ?? null,
    [orderedDays],
  );
  const totalDays = orderedDays.length;
  const completedCount = completedDays.length;
  const activeDayId = activeDay?.id ?? null;
  const allCompleted = totalDays > 0 && activeDay === null;
  const activeStepNumber = activeDay
    ? orderedDays.findIndex((day) => day.id === activeDay.id) + 1
    : totalDays;

  useEffect(() => {
    setCompletedExpanded(false);
  }, [activeDayId, completedCount]);

  async function runImmediateCheckpoint(
    day: CoordinatorDay,
    checkpoint: CoordinatorCheckpointType,
  ) {
    if (!detail?.eventId) return;
    const key = `${day.id}:${checkpoint}`;
    setCheckpointBusyKey(key);
    try {
      const result = await registerCoordinatorCheckpoint(
        detail.eventId,
        day.id,
        { checkpoint, mode: 'NOW' },
      );
      setDetail(result.event);
      setNotice(
        checkpoint === 'START'
          ? 'Início da etapa registrado agora.'
          : 'Término da etapa registrado agora.',
      );
    } catch (caught) {
      showValidationAlert({
        tone: 'error',
        title: 'Não foi possível registrar o status de campo',
        messages: [getErrorMessage(caught)],
      });
    } finally {
      setCheckpointBusyKey(null);
    }
  }

  function handleRequestCheckpoint(
    day: CoordinatorDay,
    checkpoint: CoordinatorCheckpointType,
  ) {
    if (!detail?.canManage) return;
    if (detail.allowCustomDatetime) {
      setCheckpointDialog({ dayId: day.id, checkpoint });
      return;
    }
    void runImmediateCheckpoint(day, checkpoint);
  }

  async function handleCheckpointConfirm(input: CoordinatorCheckpointRequest) {
    if (!detail?.eventId || !checkpointDialog) return;
    const key = `${checkpointDialog.dayId}:${input.checkpoint}`;
    setCheckpointBusyKey(key);
    try {
      const result = await registerCoordinatorCheckpoint(
        detail.eventId,
        checkpointDialog.dayId,
        input,
      );
      setDetail(result.event);
      setNotice(
        input.checkpoint === 'START'
          ? input.mode === 'CUSTOM'
            ? 'Início da etapa registrado em outro horário.'
            : 'Início da etapa registrado agora.'
          : input.mode === 'CUSTOM'
            ? 'Término da etapa registrado em outro horário.'
            : 'Término da etapa registrado agora.',
      );
    } catch (caught) {
      throw caught;
    } finally {
      setCheckpointBusyKey(null);
    }
  }

  async function handleCreateDay(input: CoordinatorDayCreateRequest) {
    if (!detail?.eventId) return;
    const result = await createCoordinatorDay(detail.eventId, input);
    setDetail(result.event);
    setNotice('Dia adicionado em campo.');
  }

  async function handleAddPerson(
    candidate: CoordinatorCandidate,
    fn: CoordinatorEligibleFunction,
  ) {
    if (!detail?.eventId || !addPersonDayId) return;
    const input: CoordinatorAssignmentCreateRequest = {
      userId: candidate.userId,
      jobFunctionId: fn.id,
    };
    const result = await createCoordinatorAssignment(
      detail.eventId,
      addPersonDayId,
      input,
    );
    setDetail(result.event);
    setNotice(`${candidate.name} adicionado em campo.`);
  }

  async function handleDownloadSeparatedEquipmentPdf() {
    if (
      !detail?.eventId ||
      downloadingEquipmentPdf ||
      detail.separatedEquipmentCount === 0
    ) {
      return;
    }
    setDownloadingEquipmentPdf(true);
    try {
      const blob = await fetchSeparatedEquipmentPdfBlob(detail.eventId);
      downloadBlob(
        blob,
        `${detail.code}-lista-equipamentos-separados.pdf`,
      );
    } catch (caught) {
      showValidationAlert({
        tone: 'error',
        title: 'Não foi possível gerar o PDF de equipamentos separados',
        messages: [getErrorMessage(caught)],
      });
    } finally {
      setDownloadingEquipmentPdf(false);
    }
  }

  async function handleDownloadTechnicalProjectPdf() {
    const currentVersion = detail?.technicalProjectCurrentVersion;
    if (
      !detail?.eventId ||
      downloadingTechnicalProject ||
      !currentVersion
    ) {
      return;
    }
    setDownloadingTechnicalProject(true);
    try {
      const blob = await fetchCurrentTechnicalProjectBlob(detail.eventId);
      downloadBlob(
        blob,
        `${detail.code}-projeto-tecnico-v${String(
          currentVersion.versionNumber,
        ).padStart(2, '0')}.pdf`,
      );
    } catch (caught) {
      showValidationAlert({
        tone: 'error',
        title: 'Não foi possível baixar o projeto técnico',
        messages: [getErrorMessage(caught)],
      });
    } finally {
      setDownloadingTechnicalProject(false);
    }
  }

  async function handleUpdateAttendance(
    assignment: CoordinatorAssignment,
    attendanceStatus: EventTeamAttendanceStatus,
    attendanceNotes: string,
  ) {
    if (!detail?.eventId) return;
    try {
      const result = await updateCoordinatorAttendance(
        detail.eventId,
        assignment.id,
        { attendanceStatus, attendanceNotes },
      );
      setDetail(result.event);
      setNotice('Lista de presença atualizada.');
    } catch (caught) {
      const message = getErrorMessage(caught);
      showValidationAlert({
        tone: 'error',
        title: 'Não foi possível atualizar a lista de presença',
        messages: [message],
      });
      throw caught;
    }
  }

  if (loading && !detail) {
    return (
      <div className="sv-surface flex min-h-64 items-center justify-center gap-2 rounded-3xl text-sm text-zinc-500">
        <Loader2 className="size-4 animate-spin text-amber-600" />
        Carregando operação do evento...
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="min-w-0 space-y-4">
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link to="/coordenador">
            <ArrowLeft className="size-4" />
            Voltar
          </Link>
        </Button>
        <div className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" />
            {error ?? 'Evento não encontrado.'}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-rose-200 bg-white/80"
            onClick={() => void load()}
          >
            Tentar novamente
          </Button>
        </div>
      </div>
    );
  }

  const logisticsWindowLabel = detail.loadingAt
    ? `Saída ${formatDateTime(detail.loadingAt)} · Retorno ${
        detail.unloadingAt ? formatDateTime(detail.unloadingAt) : '—'
      }`
    : 'Janela logística não definida';

  return (
    <div
      className="min-w-0 space-y-4"
      data-coordinator-event-page="true"
      data-coordinator-event-id={detail.eventId}
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <Button
          asChild
          variant="outline"
          size="sm"
          className="min-h-11 rounded-full"
        >
          <Link to="/coordenador">
            <ArrowLeft className="size-4" />
            Voltar
          </Link>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 rounded-full"
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCw className={loading ? 'size-3.5 animate-spin' : 'size-3.5'} />
          Atualizar
        </Button>
      </div>

      {notice ? (
        <div
          data-coordinator-notice="true"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm font-medium text-emerald-800"
        >
          {notice}
        </div>
      ) : null}

      {error ? (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900">
          <AlertTriangle className="size-3.5 shrink-0" />
          {error}
        </div>
      ) : null}

      <header className="sv-surface sv-spotlight-cone min-w-0 space-y-3 rounded-3xl p-4 sm:p-5">
        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
                {detail.code}
              </span>
              {detail.isTravel ? <Badge variant="warning">Viagem</Badge> : null}
              <span className="inline-flex min-w-0 items-center gap-1 text-[11px] font-semibold text-zinc-600">
                <CalendarDays className="size-3.5 shrink-0 text-amber-600" />
                <span className="break-words">
                  {formatWeekdayDate(detail.eventDate)}
                </span>
              </span>
            </div>

            <div className="min-w-0 space-y-1">
              <h1 className="text-xl font-bold tracking-tight break-words text-zinc-900 sm:text-2xl">
                {detail.name}
              </h1>
              <p className="text-xs text-zinc-500">
                {detail.eventTypeName}
                {detail.eventLineName ? ` · ${detail.eventLineName}` : ''}
              </p>
            </div>

            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <EventLifecycleBadge
                lifecycleStatus={detail.lifecycleStatus}
                lifecycleLabel={detail.lifecycleLabel}
                lifecycleTone={detail.lifecycleTone}
              />
              <EventOperationalTags tags={detail.tags} />
            </div>
          </div>

          <div
            data-coordinator-header-actions="true"
            className="flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap lg:w-auto lg:shrink-0 lg:flex-col lg:items-stretch xl:flex-row xl:items-center xl:justify-end"
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-coordinator-download-equipment-pdf="true"
              className="min-h-11 w-full min-w-0 rounded-xl border-zinc-300/90 bg-white px-3 text-[11px] font-bold whitespace-normal text-zinc-900 shadow-2xs hover:border-amber-300 hover:bg-amber-50 sm:w-auto sm:text-xs lg:min-h-9"
              disabled={
                downloadingEquipmentPdf ||
                detail.separatedEquipmentCount === 0
              }
              title={
                detail.separatedEquipmentCount === 0
                  ? 'Nenhum equipamento separado para este evento'
                  : 'Baixar PDF consolidado dos equipamentos separados'
              }
              aria-label="Lista de equipamentos (PDF)"
              onClick={() => void handleDownloadSeparatedEquipmentPdf()}
            >
              {downloadingEquipmentPdf ? (
                <Loader2 className="size-4 animate-spin text-amber-600" />
              ) : (
                <Download className="size-4 text-amber-600" />
              )}
              <span>
                {downloadingEquipmentPdf
                  ? 'Gerando PDF...'
                  : 'Lista de equipamentos (PDF)'}
              </span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-coordinator-download-technical-project="true"
              data-coordinator-technical-project-version={
                detail.technicalProjectCurrentVersion?.versionNumber ?? ''
              }
              className="min-h-11 w-full min-w-0 rounded-xl border-zinc-300/90 bg-white px-3 text-[11px] font-bold whitespace-normal text-zinc-900 shadow-2xs hover:border-amber-300 hover:bg-amber-50 sm:w-auto sm:text-xs lg:min-h-9"
              disabled={
                downloadingTechnicalProject ||
                !detail.technicalProjectCurrentVersion
              }
              title={
                detail.technicalProjectCurrentVersion
                  ? 'Baixar PDF da versão atual do projeto técnico'
                  : 'Nenhum projeto técnico enviado pela Logística'
              }
              aria-label="Projeto técnico (PDF)"
              onClick={() => void handleDownloadTechnicalProjectPdf()}
            >
              {downloadingTechnicalProject ? (
                <Loader2 className="size-4 animate-spin text-amber-600" />
              ) : (
                <FileText className="size-4 text-amber-600" />
              )}
              <span>
                {downloadingTechnicalProject
                  ? 'Baixando...'
                  : detail.technicalProjectCurrentVersion
                    ? `Projeto técnico v${detail.technicalProjectCurrentVersion.versionNumber} (PDF)`
                    : 'Projeto técnico (PDF)'}
              </span>
            </Button>
          </div>
        </div>

        <div className="grid min-w-0 gap-3 border-t border-zinc-100 pt-3 md:grid-cols-2">
          <div className="min-w-0 rounded-2xl border border-zinc-200/80 bg-[#faf9f6]/80 p-3">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Local do evento
            </p>
            <p className="mt-1 flex min-w-0 items-start gap-1.5 text-sm font-bold break-words text-zinc-900">
              <MapPin className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <span>{detail.venueName}</span>
            </p>
            <p
              data-coordinator-venue-address="true"
              className="mt-1 text-xs leading-5 break-words text-zinc-600"
            >
              {detail.venueAddress}
            </p>
          </div>

          <div className="min-w-0 space-y-2 rounded-2xl border border-zinc-200/80 bg-[#faf9f6]/80 p-3 text-xs text-zinc-700">
            <p className="flex min-w-0 items-start gap-1.5">
              <UserRound className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
              <span className="min-w-0 break-words">
                <span className="font-semibold text-zinc-500">Produtor: </span>
                {detail.producerName ?? 'Não informado'}
              </span>
            </p>
            <p className="flex min-w-0 items-start gap-1.5">
              <ClipboardCheck className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
              <span className="min-w-0 break-words">
                <span className="font-semibold text-zinc-500">
                  Coordenador:{' '}
                </span>
                {detail.coordinatorName ?? 'Não informado'}
              </span>
            </p>
            <p className="flex min-w-0 items-start gap-1.5">
              <Truck className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
              <span className="min-w-0 break-words">
                <span className="font-semibold text-zinc-500">
                  Janela logística:{' '}
                </span>
                {logisticsWindowLabel}
              </span>
            </p>
          </div>
        </div>
      </header>

      <section className="min-w-0 space-y-3">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <p className="sv-eyebrow flex items-center gap-1.5">
                <CalendarRange className="size-3.5 text-amber-600" />
                ETAPAS MULTI-DIA E PRESENÇA
              </p>
              {totalDays > 0 ? (
                <span
                  data-coordinator-stage-progress="true"
                  data-coordinator-stage-current={activeStepNumber}
                  data-coordinator-stage-total={totalDays}
                  data-coordinator-all-completed={allCompleted ? 'true' : 'false'}
                  className={cn(
                    'sv-stencil inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] leading-3 font-bold',
                    allCompleted
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-amber-300/80 bg-amber-50 text-amber-950',
                  )}
                >
                  {allCompleted ? <CheckCircle2 className="size-3" /> : null}
                  Etapa {activeStepNumber} de {totalDays}
                </span>
              ) : null}
            </div>
            <h2 className="mt-0.5 text-lg font-bold text-zinc-900 sm:text-xl">
              Status de campo e lista de presença
            </h2>
            <p className="mt-0.5 max-w-2xl text-xs leading-5 text-zinc-500">
              Inicie e finalize a etapa vigente, registre a presença da equipe e
              adicione dias em campo quando necessário.
            </p>
          </div>
          {detail.canManage ? (
            <Button
              type="button"
              data-coordinator-add-day-trigger="true"
              className="min-h-12 w-full rounded-2xl bg-amber-500 text-sm font-bold text-amber-950 shadow-xs hover:bg-amber-400 sm:w-auto sm:px-4"
              onClick={() => setAddDayOpen(true)}
            >
              <Plus className="size-4" />
              Adicionar dia em campo
            </Button>
          ) : null}
        </div>

        {detail.days.length === 0 ? (
          <StudioEmptyState
            icon={<CalendarDays className="size-5" />}
            title="Nenhum dia de etapa cadastrado"
            description={
              detail.canManage
                ? 'Adicione um dia em campo para começar a registrar os status e a lista de presença.'
                : 'A Logística ainda não cadastrou etapas para este evento.'
            }
            action={
              detail.canManage ? (
                <Button
                  type="button"
                  size="sm"
                  className="rounded-xl bg-amber-500 text-amber-950 hover:bg-amber-400"
                  onClick={() => setAddDayOpen(true)}
                >
                  <Plus className="size-4" />
                  Adicionar dia em campo
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="min-w-0 space-y-3">
            {activeDay ? (
              <CoordinatorDayCard
                key={activeDay.id}
                day={activeDay}
                canManage={detail.canManage}
                checkpointBusyKey={checkpointBusyKey}
                onRequestCheckpoint={handleRequestCheckpoint}
                onUpdateAttendance={handleUpdateAttendance}
                onOpenAddPerson={(selectedDay) =>
                  setAddPersonDayId(selectedDay.id)
                }
              />
            ) : (
              <section
                data-coordinator-completion-card="true"
                data-coordinator-completed-count={completedCount}
                className="sv-surface sv-warm-amber-glow min-w-0 overflow-hidden rounded-3xl p-4 sm:p-5"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-700">
                    <CheckCircle2 className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="sv-eyebrow">STATUS DE CAMPO</p>
                    <h3 className="text-base font-bold break-words text-zinc-900">
                      Todas as etapas de campo foram concluídas
                    </h3>
                    <p className="mt-0.5 text-xs leading-5 text-zinc-600">
                      {completedCount}{' '}
                      {completedCount === 1
                        ? 'etapa finalizada'
                        : 'etapas finalizadas'}{' '}
                      de {totalDays}. Se precisar registrar um dia extra, use{' '}
                      <span className="font-semibold text-zinc-900">
                        Adicionar dia em campo
                      </span>
                      .
                    </p>
                  </div>
                </div>
              </section>
            )}

            {completedCount > 0 ? (
              <div
                data-coordinator-completed-section="true"
                className="min-w-0"
              >
                <button
                  type="button"
                  data-coordinator-completed-toggle="true"
                  aria-expanded={completedExpanded}
                  aria-controls="coordinator-completed-stages"
                  onClick={() => setCompletedExpanded((current) => !current)}
                  className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white px-3 py-1 text-[11px] font-semibold text-zinc-600 shadow-2xs transition-colors hover:border-amber-300 hover:text-amber-900 focus-visible:ring-2 focus-visible:ring-amber-400/60 focus-visible:outline-none"
                >
                  <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
                  <span>Etapas concluídas ({completedCount})</span>
                  {completedExpanded ? (
                    <ChevronUp className="size-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="size-3.5 shrink-0" />
                  )}
                </button>
                {completedExpanded ? (
                  <div
                    id="coordinator-completed-stages"
                    data-coordinator-completed-panel="true"
                    className="mt-2.5 grid min-w-0 gap-2 sm:grid-cols-2"
                  >
                    {completedDays.map((day) => {
                      const counts = attendanceCountsForDay(day);
                      return (
                        <article
                          key={day.id}
                          data-coordinator-completed-day={day.id}
                          className="min-w-0 space-y-1.5 rounded-2xl border border-zinc-200/85 bg-white p-3 shadow-2xs"
                        >
                          <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5">
                            <p className="min-w-0 text-xs font-bold break-words text-zinc-900">
                              {EVENT_TEAM_STAGE_LABELS[day.stageType]} · Dia{' '}
                              {day.dayNumber} — {formatDateBr(day.workDate)}
                            </p>
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] leading-3 font-bold text-emerald-800">
                              <CheckCircle2 className="size-3" />
                              Finalizada
                            </span>
                          </div>
                          <p className="text-[11px] leading-4 text-zinc-500">
                            {day.startedAt
                              ? `Iniciada em ${formatDateTimePlain(day.startedAt)}`
                              : 'Início não registrado'}
                            {day.finishedAt
                              ? ` · Finalizada em ${formatDateTimePlain(day.finishedAt)}`
                              : ''}
                          </p>
                          <p
                            data-coordinator-completed-attendance-summary={day.id}
                            className="text-xs font-medium text-zinc-600"
                          >
                            {`Presentes: ${counts.present} · Ausentes: ${counts.absent}`}
                          </p>
                          {day.assignments.length > 0 ? (
                            <ul className="flex min-w-0 flex-wrap gap-1">
                              {day.assignments.map((assignment) => (
                                <li
                                  key={assignment.id}
                                  data-coordinator-completed-assignment={
                                    assignment.id
                                  }
                                  data-attendance-status={
                                    assignment.attendanceStatus
                                  }
                                  className={cn(
                                    'inline-flex max-w-full min-w-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] leading-3 font-semibold',
                                    completedAttendanceChipClass(
                                      assignment.attendanceStatus,
                                    ),
                                  )}
                                >
                                  <span className="max-w-44 truncate">
                                    {assignment.userName}
                                  </span>
                                  <span className="shrink-0 opacity-70">
                                    ·{' '}
                                    {attendanceStatusLabel(
                                      assignment.attendanceStatus,
                                    )}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-[11px] text-zinc-400">
                              Sem pessoas vinculadas.
                            </p>
                          )}
                        </article>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        )}
      </section>

      <CoordinatorCheckpointDialog
        open={Boolean(
          checkpointDialog && checkpointDay && detail.allowCustomDatetime,
        )}
        onOpenChange={(open) => {
          if (!open) setCheckpointDialog(null);
        }}
        day={checkpointDay}
        checkpoint={checkpointDialog?.checkpoint ?? 'START'}
        onConfirm={handleCheckpointConfirm}
      />

      <CoordinatorAddDayDialog
        open={addDayOpen}
        onOpenChange={setAddDayOpen}
        onSubmit={handleCreateDay}
      />

      <CoordinatorAddPersonDialog
        open={Boolean(addPersonDay)}
        onOpenChange={(open) => {
          if (!open) setAddPersonDayId(null);
        }}
        eventId={detail.eventId}
        day={addPersonDay}
        onAdd={handleAddPerson}
      />
    </div>
  );
}

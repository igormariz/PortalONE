import { useCallback, useEffect, useState } from 'react';
import type {
  CoordinatorAssignment,
  CoordinatorAssignmentCreateRequest,
  CoordinatorCheckpointRequest,
  CoordinatorCheckpointType,
  CoordinatorDay,
  CoordinatorDayCreateRequest,
  CoordinatorEligibleFunction,
  CoordinatorCandidate,
  CoordinatorEventDetail,
  EventTeamAttendanceStatus,
} from '@portalone/shared';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  Loader2,
  MapPin,
  PackageCheck,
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
import { formatWeekdayDate } from '@/components/coordinator/coordinator-ui';
import { EventStatusBadges } from '@/components/events/event-status-badges';
import { EventTimelinePanel } from '@/components/events/event-timeline-panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useValidationAlert } from '@/components/ui/floating-alert';
import { StudioEmptyState } from '@/components/ui/studio-primitives';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  createCoordinatorAssignment,
  createCoordinatorDay,
  getCoordinatorEvent,
  registerCoordinatorCheckpoint,
  updateCoordinatorAttendance,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

function equipmentListStatusLabel(status: string): string {
  if (status === 'IN_SEPARATION') return 'Em separação';
  if (status === 'COMPLETED') return 'Separada';
  if (status === 'SENT') return 'Enviada ao Armazém';
  return 'Em edição';
}

function equipmentListStatusClass(status: string): string {
  if (status === 'COMPLETED') {
    return 'border-emerald-300 bg-emerald-50 text-emerald-800';
  }
  if (status === 'IN_SEPARATION') {
    return 'border-violet-300 bg-violet-50 text-violet-900';
  }
  if (status === 'SENT') {
    return 'border-sky-300 bg-sky-50 text-sky-900';
  }
  return 'border-zinc-200 bg-zinc-100 text-zinc-700';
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

        <EventStatusBadges summary={detail.statusSummary} />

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

      <section
        data-coordinator-equipment-section="true"
        className="sv-surface min-w-0 space-y-3 rounded-3xl p-4 sm:p-5"
      >
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
            <PackageCheck className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="sv-eyebrow">CONSULTA RÁPIDA</p>
            <h2 className="text-base font-bold text-zinc-900">
              Lista de equipamentos
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Acompanhe se os equipamentos já foram separados pelo Armazém ou se
              há uma Lista 02 em andamento.
            </p>
          </div>
        </div>

        {detail.equipmentLists.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] px-3 py-4 text-center text-xs text-zinc-500">
            Nenhuma Lista de equipamentos enviada ao Armazém ainda.
          </p>
        ) : (
          <div className="grid min-w-0 gap-2 sm:grid-cols-2">
            {detail.equipmentLists.map((list) => (
              <div
                key={list.id}
                data-coordinator-equipment-list={list.id}
                className="min-w-0 space-y-1.5 rounded-2xl border border-zinc-200/85 bg-white p-3 shadow-2xs"
              >
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5">
                  <span className="sv-stencil rounded-full border border-zinc-200 bg-[#faf9f6] px-2 py-0.5 text-[10px] font-bold text-zinc-700">
                    {list.listLabel}
                  </span>
                  <span
                    data-coordinator-equipment-status={list.status}
                    className={cn(
                      'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] leading-3 font-bold',
                      equipmentListStatusClass(list.status),
                    )}
                  >
                    {equipmentListStatusLabel(list.status)}
                  </span>
                </div>
                <p className="text-xs leading-5 break-words text-zinc-700">
                  {list.listSummary}
                </p>
                <p className="text-[11px] font-semibold text-zinc-500">
                  {list.progressText}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="min-w-0 space-y-3">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="sv-eyebrow flex items-center gap-1.5">
              <CalendarRange className="size-3.5 text-amber-600" />
              ETAPAS MULTI-DIA E PRESENÇA
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-zinc-900 sm:text-xl">
              Status de campo e lista de presença
            </h2>
            <p className="mt-0.5 max-w-2xl text-xs leading-5 text-zinc-500">
              Inicie e finalize cada etapa, adicione dias e pessoas em campo e
              registre a presença da equipe.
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
          <div className="min-w-0 space-y-4">
            {detail.days.map((day) => (
              <CoordinatorDayCard
                key={day.id}
                day={day}
                canManage={detail.canManage}
                checkpointBusyKey={checkpointBusyKey}
                onRequestCheckpoint={handleRequestCheckpoint}
                onUpdateAttendance={handleUpdateAttendance}
                onOpenAddPerson={(selectedDay) =>
                  setAddPersonDayId(selectedDay.id)
                }
              />
            ))}
          </div>
        )}
      </section>

      <EventTimelinePanel
        eventId={detail.eventId}
        providedLogs={detail.statusLogs}
        onRefresh={() => void load()}
      />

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

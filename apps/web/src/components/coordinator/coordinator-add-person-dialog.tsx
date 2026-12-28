import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  EVENT_TEAM_STAGE_LABELS,
  type CoordinatorCandidate,
  type CoordinatorDay,
  type CoordinatorEligibleFunction,
} from '@portalone/shared';
import { Loader2, Search, UserPlus } from 'lucide-react';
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
import {
  ScheduleBlockedBadge,
  ScheduleBlockedDetails,
} from '@/components/schedule/schedule-blocked';
import { Input } from '@/components/ui/input';
import { getErrorMessage, initials } from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import { getCoordinatorCandidates } from '@/lib/resources';
import { cn } from '@/lib/utils';
import {
  AgendaWarningTags,
  formatDateBr,
  normalizeText,
} from './coordinator-ui';

export function CoordinatorAddPersonDialog({
  open,
  onOpenChange,
  eventId,
  day,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  day: CoordinatorDay | null;
  onAdd: (
    candidate: CoordinatorCandidate,
    fn: CoordinatorEligibleFunction,
  ) => Promise<void>;
}) {
  const [candidates, setCandidates] = useState<CoordinatorCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedFunctions, setSelectedFunctions] = useState<
    Record<string, string>
  >({});
  const [addingUserId, setAddingUserId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadCandidates = useCallback(
    async (silent = false) => {
      if (!day) return;
      if (!silent) {
        setLoading(true);
        setLoadError(null);
      }
      try {
        const list = await getCoordinatorCandidates(eventId, {
          workDate: day.workDate,
        });
        setCandidates(list);
        setSelectedFunctions((current) => {
          const defaults: Record<string, string> = {};
          for (const candidate of list) {
            const first = candidate.eligibleFunctions[0];
            if (!first) continue;
            const previous = current[candidate.userId];
            defaults[candidate.userId] =
              previous &&
              candidate.eligibleFunctions.some((fn) => fn.id === previous)
                ? previous
                : first.id;
          }
          return defaults;
        });
      } catch (caught) {
        if (!silent) setLoadError(getErrorMessage(caught));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [eventId, day],
  );

  useEffect(() => {
    if (!open || !day) return;
    setSearch('');
    setCandidates([]);
    setSelectedFunctions({});
    setActionError(null);
    setAddingUserId(null);
    void loadCandidates();
  }, [open, day?.id, day?.workDate, loadCandidates]);

  useRealtimeSubscription({
    domains: ['coordinator', 'events', 'logistics_team'],
    debounceMs: 150,
    onEvent: (envelope) => {
      if (!open || !day) return;
      if (
        envelope.action === 'resync' ||
        envelope.action.startsWith('agenda.schedule_block')
      ) {
        void loadCandidates(true);
      }
    },
  });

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

  if (!day) return null;

  const stageLabel = EVENT_TEAM_STAGE_LABELS[day.stageType];

  async function handleAdd(candidate: CoordinatorCandidate) {
    if (addingUserId || candidate.isScheduleBlocked) return;
    const functions = candidate.eligibleFunctions;
    const selectedFunction =
      functions.find(
        (fn) => fn.id === selectedFunctions[candidate.userId],
      ) ?? functions[0];
    if (!selectedFunction) return;

    setActionError(null);
    setAddingUserId(candidate.userId);
    try {
      await onAdd(candidate, selectedFunction);
      onOpenChange(false);
    } catch (caught) {
      setActionError(getErrorMessage(caught));
    } finally {
      setAddingUserId(null);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && addingUserId) return;
        onOpenChange(next);
      }}
    >
      <DialogContent
        className="max-w-2xl"
        data-coordinator-add-person-dialog="true"
      >
        <DialogHeader>
          <DialogTitle>Adicionar pessoa em campo</DialogTitle>
          <DialogDescription>
            {stageLabel} · Dia {day.dayNumber} — {formatDateBr(day.workDate)}.
            Avisos de agenda são informativos; pessoas com agenda bloqueada no
            período desta etapa não podem ser vinculadas.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar pessoa por nome ou função..."
              aria-label="Buscar pessoa em campo"
              className="bg-white pl-9"
            />
          </div>

          {loadError ? (
            <div className="flex flex-col gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 sm:flex-row sm:items-center sm:justify-between">
              <span>{loadError}</span>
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

          {actionError ? (
            <p
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
            >
              {actionError}
            </p>
          ) : null}

          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-8 text-xs text-zinc-500">
              <Loader2 className="size-4 animate-spin text-amber-600" />
              Carregando pessoas elegíveis...
            </div>
          ) : filteredCandidates.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-6 text-center text-xs text-zinc-500">
              {candidates.length === 0
                ? 'Nenhuma pessoa elegível disponível para adicionar em campo.'
                : 'Nenhuma pessoa elegível encontrada para esta busca.'}
            </p>
          ) : (
            <div className="space-y-2">
              {filteredCandidates.map((candidate) => {
                const busy = addingUserId === candidate.userId;
                const blocked = candidate.isScheduleBlocked;
                const blockedBlocks = candidate.scheduleBlocks;
                const selectedFunctionId =
                  selectedFunctions[candidate.userId] ??
                  candidate.eligibleFunctions[0]?.id;
                return (
                  <div
                    key={candidate.userId}
                    data-coordinator-candidate={candidate.userId}
                    data-schedule-blocked={blocked ? 'true' : 'false'}
                    className={cn(
                      'min-w-0 space-y-2 rounded-2xl border p-3 shadow-2xs',
                      blocked
                        ? 'border-red-300 bg-red-50'
                        : 'border-zinc-200/85 bg-white',
                    )}
                  >
                    <button
                      type="button"
                      className={cn(
                        'flex min-h-11 w-full min-w-0 items-start gap-2.5 text-left',
                        blocked && 'cursor-not-allowed',
                      )}
                      aria-label={
                        blocked
                          ? `${candidate.name} — agenda bloqueada`
                          : `Vincular ${candidate.name}`
                      }
                      aria-disabled={blocked ? 'true' : undefined}
                      onClick={() => {
                        if (!blocked) void handleAdd(candidate);
                      }}
                      disabled={addingUserId !== null || blocked}
                    >
                      <span
                        className={cn(
                          'flex size-9 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold',
                          blocked
                            ? 'border-red-300 bg-red-100 text-red-800'
                            : 'border-amber-200/80 bg-amber-50 text-amber-900',
                        )}
                      >
                        {initials(candidate.name)}
                      </span>
                      <span className="min-w-0 flex-1 space-y-1">
                        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              'text-sm font-bold break-words',
                              blocked ? 'text-red-800' : 'text-zinc-900',
                            )}
                          >
                            {candidate.name}
                          </span>
                          {blocked ? (
                            <ScheduleBlockedBadge blocks={blockedBlocks} />
                          ) : null}
                          <AgendaWarningTags
                            warnings={candidate.agendaWarnings}
                          />
                        </span>
                        <span
                          className={cn(
                            'block text-[11px] leading-4 break-words',
                            blocked ? 'text-red-700' : 'text-zinc-500',
                          )}
                        >
                          {candidate.email}
                        </span>
                        {blocked ? (
                          <ScheduleBlockedDetails blocks={blockedBlocks} />
                        ) : null}
                      </span>
                    </button>
                    <div className="flex min-w-0 flex-wrap items-center gap-1">
                      {candidate.eligibleFunctions.map((fn) => {
                        const selected = selectedFunctionId === fn.id;
                        const multiple =
                          candidate.eligibleFunctions.length > 1;
                        return (
                          <button
                            key={fn.id}
                            type="button"
                            disabled={busy || !multiple || blocked}
                            aria-pressed={selected}
                            aria-disabled={blocked ? 'true' : undefined}
                            onClick={() =>
                              setSelectedFunctions((current) => ({
                                ...current,
                                [candidate.userId]: fn.id,
                              }))
                            }
                            className={cn(
                              'inline-flex min-h-7 max-w-full items-center rounded-full border px-2 py-0.5 text-[10px] leading-3 font-semibold',
                              blocked
                                ? 'cursor-not-allowed border-red-300 bg-red-50 text-red-700'
                                : selected
                                  ? 'border-amber-300 bg-amber-50 text-amber-950'
                                  : 'border-zinc-200 bg-white text-zinc-600',
                              !blocked &&
                                multiple &&
                                'cursor-pointer hover:border-amber-300',
                            )}
                          >
                            {fn.label}
                          </button>
                        );
                      })}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="default"
                      className={cn(
                        'min-h-11 w-full rounded-xl',
                        blocked
                          ? 'cursor-not-allowed bg-red-100 text-red-800 hover:bg-red-100'
                          : 'bg-amber-500 text-amber-950 hover:bg-amber-400',
                      )}
                      data-coordinator-add-candidate={candidate.userId}
                      aria-label={`Adicionar ${candidate.name}`}
                      aria-disabled={blocked ? 'true' : undefined}
                      onClick={() => {
                        if (!blocked) void handleAdd(candidate);
                      }}
                      disabled={addingUserId !== null || blocked}
                    >
                      {busy ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <UserPlus className="size-4" />
                      )}
                      Adicionar
                    </Button>
                  </div>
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
            disabled={addingUserId !== null}
          >
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

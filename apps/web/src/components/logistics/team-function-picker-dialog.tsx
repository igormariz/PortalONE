import { useEffect, useMemo, useState } from 'react';
import {
  EVENT_TEAM_STAGE_LABELS,
  type EventTeamBoardAssignment,
  type EventTeamEligibleFunction,
  type EventTeamStageType,
} from '@portalone/shared';
import { Check, Loader2, RefreshCw, Search } from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import { formatCurrencyCents, getErrorMessage } from '@/lib/format';
import { cn } from '@/lib/utils';

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function formatDateBr(workDate: string): string {
  const [year, month, day] = workDate.split('-');
  return year && month && day ? `${day}/${month}/${year}` : workDate;
}

function formatBrlCents(value: number): string {
  return formatCurrencyCents(value).replace(/\u00a0/g, ' ');
}

export function TeamFunctionPickerDialog({
  open,
  onOpenChange,
  assignment,
  stageType,
  workDate,
  isTravel,
  allJobFunctions,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assignment: EventTeamBoardAssignment | null;
  stageType: EventTeamStageType;
  workDate: string;
  isTravel: boolean;
  allJobFunctions: EventTeamEligibleFunction[];
  onSelect: (
    assignment: EventTeamBoardAssignment,
    fn: EventTeamEligibleFunction,
  ) => Promise<boolean>;
}) {
  const [search, setSearch] = useState('');
  const [savingFunctionId, setSavingFunctionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setSavingFunctionId(null);
    setError(null);
  }, [open, assignment?.id]);

  const linkedFunctionIds = useMemo(
    () => new Set((assignment?.eligibleFunctions ?? []).map((fn) => fn.id)),
    [assignment?.eligibleFunctions],
  );

  const sortedFunctions = useMemo(() => {
    const seen = new Set<string>();
    const unique = allJobFunctions.filter((fn) => {
      if (seen.has(fn.id)) return false;
      seen.add(fn.id);
      return true;
    });

    return unique.sort((left, right) => {
      const leftLinked = linkedFunctionIds.has(left.id);
      const rightLinked = linkedFunctionIds.has(right.id);
      if (leftLinked !== rightLinked) return leftLinked ? -1 : 1;
      return (
        left.label.localeCompare(right.label, 'pt-BR', {
          sensitivity: 'base',
          numeric: true,
        }) || left.id.localeCompare(right.id)
      );
    });
  }, [allJobFunctions, linkedFunctionIds]);

  const filteredFunctions = useMemo(() => {
    const normalizedSearch = normalizeText(search);
    if (!normalizedSearch) return sortedFunctions;
    return sortedFunctions.filter((fn) =>
      normalizeText(`${fn.label} ${fn.roleName}`).includes(normalizedSearch),
    );
  }, [sortedFunctions, search]);

  if (!assignment) {
    return null;
  }

  const stageLabel = EVENT_TEAM_STAGE_LABELS[stageType];
  const saving = savingFunctionId !== null;

  async function handleSelect(fn: EventTeamEligibleFunction) {
    if (!assignment || saving) return;
    if (fn.id === assignment.jobFunctionId) return;

    setSavingFunctionId(fn.id);
    setError(null);
    try {
      const ok = await onSelect(assignment, fn);
      if (!ok) {
        setError('Não foi possível alterar a função. Tente novamente.');
        return;
      }
      onOpenChange(false);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setSavingFunctionId(null);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && saving) return;
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-lg" data-team-function-dialog="true">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RefreshCw className="size-4 text-amber-600" />
            Selecionar função
          </DialogTitle>
          <DialogDescription>
            {assignment.userName} · {stageLabel} — {formatDateBr(workDate)}
          </DialogDescription>
          <div className="relative mt-2 min-w-0">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
              autoFocus
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar função..."
              aria-label="Buscar função"
              className="bg-white pl-9"
            />
          </div>
        </DialogHeader>

        <DialogBody className="space-y-2 bg-[#fcfbf9]">
          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {error}
            </p>
          ) : null}

          {allJobFunctions.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-zinc-200 bg-white px-4 py-8 text-center text-xs text-zinc-500">
              Nenhuma função ativa cadastrada no sistema.
            </p>
          ) : filteredFunctions.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-zinc-200 bg-white px-4 py-8 text-center text-xs text-zinc-500">
              Nenhuma função encontrada para a busca.
            </p>
          ) : (
            <div className="space-y-2">
              {filteredFunctions.map((fn) => {
                const isCurrent = fn.id === assignment.jobFunctionId;
                const isLinked = linkedFunctionIds.has(fn.id);
                const isSavingThis = savingFunctionId === fn.id;
                return (
                  <button
                    key={fn.id}
                    type="button"
                    data-team-function-option={fn.id}
                    data-team-function-current={isCurrent ? 'true' : 'false'}
                    data-team-function-linked={isLinked ? 'true' : 'false'}
                    aria-label={`Selecionar função ${fn.label}${
                      isCurrent ? ' (atual)' : ''
                    }`}
                    aria-pressed={isCurrent}
                    disabled={saving}
                    onClick={() => void handleSelect(fn)}
                    className={cn(
                      'flex min-h-12 w-full min-w-0 cursor-pointer items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-amber-400/60 focus-visible:outline-none disabled:cursor-wait disabled:opacity-70',
                      isCurrent
                        ? 'sv-warm-amber-glow border-amber-300 bg-amber-50/80 text-amber-950'
                        : 'border-zinc-200/85 bg-white text-zinc-800 shadow-2xs hover:border-amber-200 hover:bg-amber-50/40',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-8 shrink-0 items-center justify-center rounded-xl border',
                        isCurrent
                          ? 'border-amber-300 bg-amber-100 text-amber-800'
                          : 'border-zinc-200 bg-[#faf9f6] text-zinc-400',
                      )}
                    >
                      {isSavingThis ? (
                        <Loader2 className="size-4 animate-spin text-amber-600" />
                      ) : isCurrent ? (
                        <Check className="size-4" />
                      ) : (
                        <span className="size-2 rounded-full bg-zinc-300" />
                      )}
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold break-words text-zinc-900">
                          {fn.label}
                        </span>
                        {isLinked ? (
                          <span className="inline-flex items-center rounded-full border border-zinc-200 bg-[#faf9f6] px-2 py-0.5 text-[10px] leading-3 font-semibold text-zinc-600">
                            Do cadastro
                          </span>
                        ) : null}
                      </span>
                    </span>

                    <span className="shrink-0 space-y-0.5 text-right">
                      <span className="block text-xs font-bold tabular-nums text-zinc-900">
                        {formatBrlCents(fn.fixedFeeCents)}
                      </span>
                      <span className="block text-[10px] font-medium text-zinc-500">
                        Cachê
                      </span>
                      {isTravel ? (
                        <span className="block text-[10px] font-medium tabular-nums text-amber-900">
                          Viagem {formatBrlCents(fn.travelExtraCents)}
                        </span>
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </DialogBody>

        <DialogFooter className="sm:items-center sm:justify-between">
          <span
            aria-live="polite"
            className="text-xs font-medium text-zinc-500"
          >
            {saving ? 'Salvando função...' : ''}
          </span>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancelar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

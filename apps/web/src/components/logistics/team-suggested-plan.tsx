import type {
  LogisticsTeamPlanEvaluation,
  LogisticsTeamTemplateItem,
} from '@portalone/shared';
import { AlertTriangle, Check } from 'lucide-react';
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
import { cn } from '@/lib/utils';

export type SuggestedPlanDayOption = {
  id: string;
  label: string;
};

export function TeamSuggestedPlanBox({
  items,
  evaluation,
  days = [],
  activeDayId,
  onSelectDay,
  contextLabel,
}: {
  items: LogisticsTeamTemplateItem[];
  evaluation: LogisticsTeamPlanEvaluation;
  days?: SuggestedPlanDayOption[];
  activeDayId?: string | null;
  onSelectDay?: (dayId: string) => void;
  contextLabel?: string | null;
}) {
  if (items.length === 0) {
    return null;
  }

  return (
    <section
      data-team-suggested-plan="true"
      data-team-suggested-plan-scope={items[0]?.scope}
      className="min-w-0 space-y-2.5 rounded-2xl border border-amber-200/80 bg-[#faf9f6]/90 p-3 shadow-2xs"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <p className="sv-eyebrow text-[10px] text-amber-800">
          Equipe sugerida
        </p>
        {contextLabel ? (
          <span className="min-w-0 text-[11px] font-medium break-words text-zinc-500">
            {contextLabel}
          </span>
        ) : null}
      </div>

      {days.length > 1 ? (
        <div
          data-suggested-plan-days="true"
          role="group"
          aria-label="Dia da conferência da equipe sugerida"
          className="flex min-w-0 flex-wrap items-center gap-1.5"
        >
          {days.map((day) => {
            const active = day.id === activeDayId;
            return (
              <button
                key={day.id}
                type="button"
                data-suggested-plan-day={day.id}
                aria-pressed={active}
                onClick={() => onSelectDay?.(day.id)}
                className={cn(
                  'inline-flex min-h-9 max-w-full items-center rounded-full border px-2.5 text-[11px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-amber-400/60 focus-visible:outline-none',
                  active
                    ? 'border-amber-300 bg-amber-100/80 text-amber-950'
                    : 'border-zinc-200/90 bg-white text-zinc-600 hover:border-amber-200 hover:text-amber-900',
                )}
              >
                <span className="min-w-0 break-words">{day.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        {items.map((item) => {
          const result =
            evaluation.items.find((entry) => entry.itemId === item.id) ?? null;
          const isAlert =
            Boolean(result?.isBelowPlannedLevel) ||
            Boolean(result?.isAbovePlannedCount);
          const isComplete = Boolean(result?.isCompleted);
          const filledCount = result?.filledCount ?? 0;
          const state = isAlert
            ? 'alert'
            : isComplete
              ? 'complete'
              : 'pending';
          return (
            <span
              key={item.id}
              data-suggested-plan-item={item.id}
              data-suggested-plan-item-label={item.label}
              data-suggested-plan-item-state={state}
              className={cn(
                'inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] leading-4 font-semibold',
                state === 'alert'
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : state === 'complete'
                    ? 'border-emerald-200/80 bg-emerald-50 text-emerald-800'
                    : 'border-zinc-200/90 bg-white text-zinc-700',
              )}
            >
              {state === 'alert' ? (
                <AlertTriangle className="size-3 shrink-0" />
              ) : state === 'complete' ? (
                <Check className="size-3 shrink-0" strokeWidth={3} />
              ) : null}
              <span className="min-w-0 break-words">{item.label}</span>
              <span className="shrink-0 tabular-nums">
                {filledCount}/{item.quantity}un
              </span>
            </span>
          );
        })}
      </div>
    </section>
  );
}

export function TeamPlanConfirmDialog({
  open,
  eventTypeName,
  eventComplexityName,
  evaluation,
  saving = false,
  onBackToAdjust,
  onConfirmSave,
}: {
  open: boolean;
  eventTypeName: string;
  eventComplexityName: string;
  evaluation: LogisticsTeamPlanEvaluation | null;
  saving?: boolean;
  onBackToAdjust: () => void;
  onConfirmSave: () => void;
}) {
  if (!open || !evaluation) {
    return null;
  }

  const hasBelow = evaluation.isBelowPlannedLevel;
  const hasAbove = evaluation.isAbovePlannedCount;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !saving) onBackToAdjust();
      }}
    >
      <DialogContent
        className="max-w-lg"
        data-team-plan-confirm-dialog="true"
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold text-zinc-900">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-amber-200/80 bg-amber-50 text-amber-800">
              <AlertTriangle className="size-4" />
            </span>
            Confirmar equipe sugerida
          </DialogTitle>
          <DialogDescription className="text-xs text-zinc-500">
            Revise os avisos antes de salvar a equipe.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3.5">
          {hasBelow ? (
            <div
              data-team-plan-confirm-below="true"
              className="space-y-1 rounded-2xl border border-amber-200/90 bg-amber-50/80 p-3.5 text-sm leading-5 text-amber-950"
            >
              <p>
                O nível da equipe está abaixo do planejado para{' '}
                <strong>{eventTypeName}</strong> com a complexidade{' '}
                <strong>{eventComplexityName}</strong>.
              </p>
              {evaluation.belowPlannedLevelDetails.length > 0 ? (
                <ul className="list-inside list-disc space-y-0.5 text-xs leading-5 text-amber-900/85">
                  {evaluation.belowPlannedLevelDetails.slice(0, 4).map((detail) => (
                    <li key={`${detail.groupKey}-below`}>
                      {detail.groupLabel}: planejado níveis{' '}
                      {detail.plannedLevels.join(', ') || '—'} · selecionado
                      níveis {detail.selectedLevels.join(', ') || '—'}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {hasAbove ? (
            <div
              data-team-plan-confirm-above="true"
              className="space-y-1 rounded-2xl border border-amber-200/90 bg-amber-50/80 p-3.5 text-sm leading-5 text-amber-950"
            >
              <p>
                Você selecionou mais pessoas do que o planejado para{' '}
                <strong>{eventTypeName}</strong> com a complexidade{' '}
                <strong>{eventComplexityName}</strong>.
              </p>
              {evaluation.abovePlannedCountDetails.length > 0 ? (
                <ul className="list-inside list-disc space-y-0.5 text-xs leading-5 text-amber-900/85">
                  {evaluation.abovePlannedCountDetails.slice(0, 4).map((detail) => (
                    <li key={`${detail.kind}-${detail.groupKey}`}>
                      {detail.kind === 'GROUP'
                        ? `${detail.groupLabel ?? 'Grupo'}: planejado ${detail.plannedCount}, selecionado ${detail.selectedCount}`
                        : detail.kind === 'UNPLANNED'
                          ? `Fora do planejamento: ${detail.groupLabel ?? 'pessoa selecionada'}`
                          : `Total: planejado ${detail.plannedCount}, selecionado ${detail.selectedCount}`}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </DialogBody>

        <DialogFooter className="sm:items-center sm:justify-between">
          <Button
            type="button"
            variant="outline"
            data-team-plan-confirm-back="true"
            className="min-h-11 w-full sm:w-auto"
            onClick={onBackToAdjust}
            disabled={saving}
          >
            Voltar e ajustar
          </Button>
          <Button
            type="button"
            data-team-plan-confirm-save="true"
            className="min-h-11 w-full bg-amber-500 text-amber-950 hover:bg-amber-400 sm:w-auto"
            onClick={onConfirmSave}
            disabled={saving}
          >
            Confirmar e salvar mesmo assim
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

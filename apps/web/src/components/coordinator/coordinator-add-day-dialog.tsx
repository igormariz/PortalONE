import { useEffect, useState } from 'react';
import {
  EVENT_TEAM_STAGE_LABELS,
  EVENT_TEAM_STAGE_TYPES,
  type CoordinatorDayCreateRequest,
  type EventTeamStageType,
} from '@portalone/shared';
import { CalendarDays, Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getErrorMessage } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  COORDINATOR_STAGE_THEME,
  isoDateLocal,
  maskTimeInput,
  parseTimeInput,
} from './coordinator-ui';

export function CoordinatorAddDayDialog({
  open,
  onOpenChange,
  onSubmit,
  defaultStage = 'MONTAGEM',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: CoordinatorDayCreateRequest) => Promise<void>;
  defaultStage?: EventTeamStageType;
}) {
  const [stageType, setStageType] = useState<EventTeamStageType>(defaultStage);
  const [workDate, setWorkDate] = useState(isoDateLocal());
  const [startTime, setStartTime] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStageType(defaultStage);
    setWorkDate(isoDateLocal());
    setStartTime('');
    setError(null);
    setSaving(false);
  }, [open, defaultStage]);

  async function handleSubmit() {
    if (saving) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(workDate)) {
      setError('Informe a data do dia em campo.');
      return;
    }
    const parsedTime = parseTimeInput(startTime);
    if (!parsedTime.ok) {
      setError('Use o formato HH:MM para o horário de início.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        stageType,
        workDate,
        startTime: parsedTime.value,
      });
      onOpenChange(false);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setSaving(false);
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
      <DialogContent className="max-w-md" data-coordinator-add-day-dialog="true">
        <DialogHeader>
          <DialogTitle>Adicionar dia em campo</DialogTitle>
          <DialogDescription>
            O dia será incluído na etapa escolhida e ficará identificado como
            adicionado em campo.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-zinc-700">
              Etapa *
            </Label>
            <div className="grid grid-cols-3 gap-2">
              {EVENT_TEAM_STAGE_TYPES.map((stage) => {
                const theme = COORDINATOR_STAGE_THEME[stage];
                const selected = stageType === stage;
                return (
                  <button
                    key={stage}
                    type="button"
                    data-coordinator-stage-option={stage}
                    aria-pressed={selected}
                    onClick={() => setStageType(stage)}
                    disabled={saving}
                    className={cn(
                      'flex min-h-12 min-w-0 items-center justify-center gap-1.5 rounded-xl border px-2 text-center text-xs font-bold transition-colors',
                      selected
                        ? cn(theme.header, 'border-zinc-900/15 text-zinc-900 shadow-2xs')
                        : 'border-zinc-200 bg-white text-zinc-600 hover:border-amber-200',
                    )}
                  >
                    {EVENT_TEAM_STAGE_LABELS[stage]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="coordinator-add-day-date"
              className="text-xs font-semibold text-zinc-700"
            >
              Data *
            </Label>
            <DatePicker
              id="coordinator-add-day-date"
              value={workDate}
              onChange={setWorkDate}
              placeholder="Selecionar data"
              allowClear={false}
              disabled={saving}
              aria-label="Data do dia em campo"
            />
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="coordinator-add-day-start"
              className="text-xs font-semibold text-zinc-700"
            >
              Hora início (opcional)
            </Label>
            <Input
              id="coordinator-add-day-start"
              data-coordinator-add-day-start="true"
              value={startTime}
              onChange={(event) =>
                setStartTime(maskTimeInput(event.target.value))
              }
              placeholder="HH:MM"
              inputMode="numeric"
              maxLength={5}
              disabled={saving}
              aria-label="Hora início"
            />
          </div>

          <div className="flex items-start gap-2 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3 text-xs leading-5 text-amber-950">
            <CalendarDays className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <p>
              A numeração dos dias da etapa é reorganizada automaticamente por
              data.
            </p>
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {error}
            </p>
          ) : null}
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
            data-coordinator-add-day-submit="true"
            onClick={() => void handleSubmit()}
            disabled={saving}
          >
            {saving ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Plus className="size-4" />
            )}
            Adicionar dia
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useState } from 'react';
import {
  EVENT_TEAM_STAGE_LABELS,
  type CoordinatorCheckpointRequest,
  type CoordinatorCheckpointType,
  type CoordinatorDay,
} from '@portalone/shared';
import { CalendarClock, Clock3, Loader2 } from 'lucide-react';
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
  currentTimeLocal,
  formatDateBr,
  isoDateLocal,
  maskTimeInput,
} from './coordinator-ui';

export function CoordinatorCheckpointDialog({
  open,
  onOpenChange,
  day,
  checkpoint,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  day: CoordinatorDay | null;
  checkpoint: CoordinatorCheckpointType;
  onConfirm: (input: CoordinatorCheckpointRequest) => Promise<void>;
}) {
  const [mode, setMode] = useState<'NOW' | 'CUSTOM'>('NOW');
  const [customDate, setCustomDate] = useState(isoDateLocal());
  const [customTime, setCustomTime] = useState(currentTimeLocal());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode('NOW');
    setCustomDate(isoDateLocal());
    setCustomTime(currentTimeLocal());
    setError(null);
    setSaving(false);
  }, [open, day?.id, checkpoint]);

  if (!day) return null;

  const stageLabel = EVENT_TEAM_STAGE_LABELS[day.stageType];
  const isStart = checkpoint === 'START';

  async function handleConfirm() {
    if (!day || saving) return;
    setError(null);

    let occurredAt: string | undefined;
    if (mode === 'CUSTOM') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(customDate)) {
        setError('Informe a data do registro.');
        return;
      }
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(customTime)) {
        setError('Informe o horário no formato HH:MM.');
        return;
      }
      const parsed = new Date(`${customDate}T${customTime}:00`);
      if (Number.isNaN(parsed.getTime())) {
        setError('Data e hora inválidas.');
        return;
      }
      occurredAt = parsed.toISOString();
    }

    setSaving(true);
    try {
      await onConfirm({
        checkpoint,
        mode,
        ...(mode === 'CUSTOM' ? { occurredAt } : {}),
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
      <DialogContent
        className="max-w-md"
        data-coordinator-checkpoint-dialog="true"
      >
        <DialogHeader>
          <DialogTitle>
            {isStart ? 'Iniciar' : 'Finalizar'} {stageLabel}
          </DialogTitle>
          <DialogDescription>
            {stageLabel} · Dia {day.dayNumber} — {formatDateBr(day.workDate)}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              data-checkpoint-mode="NOW"
              aria-pressed={mode === 'NOW'}
              onClick={() => setMode('NOW')}
              disabled={saving}
              className={cn(
                'flex min-h-14 min-w-0 items-start gap-2.5 rounded-2xl border p-3 text-left transition-colors',
                mode === 'NOW'
                  ? 'border-amber-400 bg-amber-50 text-amber-950 shadow-2xs'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:border-amber-200',
              )}
            >
              <span
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-xl border',
                  mode === 'NOW'
                    ? 'border-amber-300 bg-amber-100 text-amber-800'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-500',
                )}
              >
                <Clock3 className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold">Agora</span>
                <span className="mt-0.5 block text-[11px] leading-4 text-zinc-500">
                  Registrar no horário atual
                </span>
              </span>
            </button>

            <button
              type="button"
              data-checkpoint-mode="CUSTOM"
              aria-pressed={mode === 'CUSTOM'}
              onClick={() => setMode('CUSTOM')}
              disabled={saving}
              className={cn(
                'flex min-h-14 min-w-0 items-start gap-2.5 rounded-2xl border p-3 text-left transition-colors',
                mode === 'CUSTOM'
                  ? 'border-amber-400 bg-amber-50 text-amber-950 shadow-2xs'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:border-amber-200',
              )}
            >
              <span
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-xl border',
                  mode === 'CUSTOM'
                    ? 'border-amber-300 bg-amber-100 text-amber-800'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-500',
                )}
              >
                <CalendarClock className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold">Outro horário</span>
                <span className="mt-0.5 block text-[11px] leading-4 text-zinc-500">
                  Informar data e hora manualmente
                </span>
              </span>
            </button>
          </div>

          {mode === 'CUSTOM' ? (
            <div
              data-checkpoint-custom-fields="true"
              className="space-y-3 rounded-2xl border border-amber-200/90 bg-amber-50/45 p-3"
            >
              <div className="space-y-1.5">
                <Label
                  htmlFor="coordinator-checkpoint-date"
                  className="text-xs font-semibold text-zinc-700"
                >
                  Data do registro *
                </Label>
                <DatePicker
                  id="coordinator-checkpoint-date"
                  value={customDate}
                  onChange={setCustomDate}
                  placeholder="Selecionar data"
                  allowClear={false}
                  disabled={saving}
                  aria-label="Data do registro"
                />
              </div>
              <div className="space-y-1.5">
                <Label
                  htmlFor="coordinator-checkpoint-time"
                  className="text-xs font-semibold text-zinc-700"
                >
                  Hora do registro (HH:MM) *
                </Label>
                <Input
                  id="coordinator-checkpoint-time"
                  data-coordinator-checkpoint-time="true"
                  value={customTime}
                  onChange={(event) =>
                    setCustomTime(maskTimeInput(event.target.value))
                  }
                  placeholder="HH:MM"
                  inputMode="numeric"
                  maxLength={5}
                  disabled={saving}
                  className="bg-white"
                  aria-label="Hora do registro"
                />
              </div>
            </div>
          ) : null}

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
            data-checkpoint-confirm="true"
            onClick={() => void handleConfirm()}
            disabled={saving}
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : null}
            Confirmar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

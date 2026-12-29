import { useEffect, useState } from 'react';
import type {
  WarehouseReturnCheckConfirmResponse,
  WarehouseReturnCheckItem,
  WarehouseReturnCheckMode,
} from '@portalone/shared';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  ImageOff,
  Loader2,
  Wrench,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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
import { Textarea } from '@/components/ui/textarea';
import { CategoryPill } from '@/components/warehouse/studio-primitives';
import { ApiError } from '@/lib/api';
import { formatDateShort, getErrorMessage } from '@/lib/format';
import { useWarehouseMediaUrl } from '@/hooks/use-warehouse-media-url';
import { confirmWarehouseReturnCheck } from '@/lib/resources';
import { cn } from '@/lib/utils';

function ReturnCheckPhoto({
  photoUrl,
  alt,
}: {
  photoUrl: string | null;
  alt: string;
}) {
  const resolvedUrl = useWarehouseMediaUrl(photoUrl);

  return (
    <div
      data-return-check-photo-frame="true"
      className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-2xl border border-zinc-200 bg-[#faf9f6]"
    >
      {resolvedUrl ? (
        <img
          src={resolvedUrl}
          alt={alt}
          data-return-check-photo="true"
          className="h-full w-full object-contain"
        />
      ) : (
        <div
          data-return-check-photo-placeholder="true"
          className="flex flex-col items-center gap-2 text-zinc-400"
        >
          <ImageOff className="size-12" />
          <span className="text-xs font-medium text-zinc-500">
            Sem foto cadastrada
          </span>
        </div>
      )}
    </div>
  );
}

export function ReturnCheckDialog({
  open,
  onOpenChange,
  item,
  mode,
  eventId,
  canManage = true,
  onConfirmed,
  onStaleRefresh,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: WarehouseReturnCheckItem | null;
  mode: WarehouseReturnCheckMode;
  eventId?: string | null;
  canManage?: boolean;
  onConfirmed: (
    response: WarehouseReturnCheckConfirmResponse,
  ) => void | Promise<void>;
  onStaleRefresh?: () => void | Promise<void>;
}) {
  const [step, setStep] = useState<'decision' | 'maintenance'>('decision');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<'OK' | 'MAINTENANCE' | null>(
    null,
  );

  useEffect(() => {
    if (!open) return;
    setStep('decision');
    setNotes('');
    setError(null);
    setSubmitting(null);
  }, [open, item?.allocationId]);

  if (!item) return null;

  const modeLabel =
    mode === 'EVENT' ? 'Por evento' : 'Conferência livre';
  const isCase = item.targetType === 'CASE';

  async function handleConfirm(outcome: 'OK' | 'MAINTENANCE') {
    if (!item || submitting || !canManage) return;
    setSubmitting(outcome);
    setError(null);
    try {
      const response = await confirmWarehouseReturnCheck({
        mode,
        eventId:
          mode === 'EVENT' ? (eventId ?? item?.eventId ?? null) : undefined,
        allocationId: item.allocationId,
        code: item.code,
        outcome,
        notes: outcome === 'MAINTENANCE' ? notes.trim() || null : null,
      });
      setSubmitting(null);
      onOpenChange(false);
      void onConfirmed(response);
    } catch (caught) {
      setSubmitting(null);
      setError(getErrorMessage(caught));
      if (
        caught instanceof ApiError &&
        (caught.status === 404 || caught.status === 409)
      ) {
        void onStaleRefresh?.();
      }
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && submitting) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        className="max-w-lg"
        data-return-check-dialog="true"
        data-return-check-allocation={item.allocationId}
        data-return-check-step={step}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700">
              <ClipboardCheck className="size-4" />
            </span>
            Conferência de retorno
          </DialogTitle>
          <DialogDescription>
            {modeLabel} · confira o item antes de registrar o retorno ao
            Armazém.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3.5">
          <ReturnCheckPhoto photoUrl={item.photoUrl} alt={item.name} />

          <div className="space-y-2 text-center">
            <p
              data-return-check-name="true"
              className="text-lg font-bold tracking-tight break-words text-zinc-900"
            >
              {item.name}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span
                data-return-check-code="true"
                className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-3 py-0.5 text-xs font-bold text-amber-950"
              >
                {item.code}
              </span>
              <Badge
                variant={isCase ? 'warning' : 'secondary'}
                data-return-check-type="true"
              >
                {isCase ? 'Case' : 'Equipamento'}
              </Badge>
              {item.categoryName ? (
                <span data-return-check-category="true" className="min-w-0">
                  <CategoryPill
                    name={item.categoryName}
                    color={item.categoryColor}
                  />
                </span>
              ) : (
                <span
                  data-return-check-category="true"
                  className="inline-flex items-center rounded-full border border-zinc-200/80 bg-[#faf9f6] px-2.5 py-0.5 text-[11px] font-medium text-zinc-500"
                >
                  Sem categoria
                </span>
              )}
            </div>
          </div>

          <div
            data-return-check-event="true"
            className="flex min-w-0 flex-wrap items-center justify-center gap-x-1.5 gap-y-1 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] px-3 py-2 text-xs text-zinc-600"
          >
            <CalendarDays className="size-3.5 shrink-0 text-amber-600" />
            <span className="sv-stencil font-bold text-zinc-900">
              {item.eventCode}
            </span>
            <span className="min-w-0 break-words font-medium text-zinc-800">
              {item.eventName}
            </span>
            <span className="text-zinc-400">·</span>
            <span className="sv-stencil text-zinc-600">
              {formatDateShort(item.eventDate)}
            </span>
          </div>

          {step === 'maintenance' ? (
            <div
              data-return-check-maintenance-panel="true"
              className="space-y-2 rounded-2xl border border-amber-300/80 bg-amber-50/70 p-3"
            >
              <label
                htmlFor="return-check-maintenance-notes"
                className="block text-xs font-bold text-amber-950"
              >
                Observação para a manutenção (opcional)
              </label>
              <Textarea
                id="return-check-maintenance-notes"
                data-return-check-notes="true"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Descreva o problema ou observação para a manutenção (opcional)..."
                maxLength={2000}
                rows={3}
                disabled={submitting !== null}
                autoFocus
                className="min-h-24 bg-white"
              />
              <p className="text-[11px] leading-4 text-amber-900/80">
                O equipamento ficará com status Manutenção e indisponível na
                Logística até a regularização no Armazém.
              </p>
            </div>
          ) : null}

          {error ? (
            <div
              data-return-check-error="true"
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs leading-5 font-medium text-rose-800"
            >
              {error}
            </div>
          ) : null}
        </DialogBody>

        {step === 'decision' ? (
          <DialogFooter className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="outline"
              className="min-h-12 w-full rounded-2xl border-amber-300/90 bg-amber-50 text-sm font-bold text-amber-950 hover:border-amber-400 hover:bg-amber-100 sm:w-auto sm:flex-1"
              data-return-check-maintenance-open="true"
              disabled={!canManage || submitting !== null}
              title={
                !canManage
                  ? 'Você não tem permissão para confirmar retornos.'
                  : undefined
              }
              onClick={() => {
                setError(null);
                setStep('maintenance');
              }}
            >
              <Wrench className="size-4 text-amber-700" />
              Enviar para manutenção
            </Button>
            <Button
              type="button"
              className={cn(
                'min-h-12 w-full rounded-2xl bg-emerald-600 text-sm font-bold text-white shadow-md hover:bg-emerald-700 sm:w-auto sm:flex-1',
              )}
              data-return-check-confirm-ok="true"
              disabled={!canManage || submitting !== null}
              title={
                !canManage
                  ? 'Você não tem permissão para confirmar retornos.'
                  : undefined
              }
              onClick={() => void handleConfirm('OK')}
            >
              {submitting === 'OK' ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              Conferir em conformidade
            </Button>
          </DialogFooter>
        ) : (
          <DialogFooter className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="outline"
              className="min-h-12 w-full rounded-2xl sm:w-auto sm:flex-1"
              data-return-check-back="true"
              disabled={submitting !== null}
              onClick={() => {
                setError(null);
                setStep('decision');
              }}
            >
              <ArrowLeft className="size-4" />
              Voltar
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-12 w-full rounded-2xl border-amber-300/90 bg-amber-50 text-sm font-bold text-amber-950 hover:border-amber-400 hover:bg-amber-100 sm:w-auto sm:flex-1"
              data-return-check-maintenance-confirm="true"
              disabled={!canManage || submitting !== null}
              title={
                !canManage
                  ? 'Você não tem permissão para confirmar retornos.'
                  : undefined
              }
              onClick={() => void handleConfirm('MAINTENANCE')}
            >
              {submitting === 'MAINTENANCE' ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Wrench className="size-4 text-amber-700" />
              )}
              Confirmar envio
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

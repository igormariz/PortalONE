import { useEffect, useState } from 'react';
import type {
  WarehouseReturnCheckConfirmResponse,
  WarehouseReturnCheckItem,
  WarehouseReturnCheckMode,
  WarehouseReturnCheckPendingEvent,
  WarehouseReturnCheckQuantityModel,
} from '@portalone/shared';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  ImageOff,
  Layers,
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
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
  modelQuantity = null,
  pendingEvents = [],
  mode,
  eventId,
  canManage = true,
  onConfirmed,
  onStaleRefresh,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: WarehouseReturnCheckItem | null;
  modelQuantity?: WarehouseReturnCheckQuantityModel | null;
  pendingEvents?: WarehouseReturnCheckPendingEvent[];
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
  const [quantity, setQuantity] = useState('1');
  const [selectedEventId, setSelectedEventId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<'OK' | 'MAINTENANCE' | null>(
    null,
  );

  const isQuantity =
    item?.targetType === 'MODEL_QUANTITY' || Boolean(modelQuantity);
  const quantityModelId =
    item?.equipmentModelId ?? modelQuantity?.equipmentModelId ?? null;
  const pendingEventsKey = pendingEvents
    .map((event) => `${event.eventId}:${event.pendingQuantity}`)
    .join('|');

  useEffect(() => {
    if (!open) return;
    const initialEventId =
      item?.eventId ?? pendingEvents[0]?.eventId ?? '';
    const initialPendingEvent = pendingEvents.find(
      (event) => event.eventId === initialEventId,
    );
    const initialQuantity =
      item?.targetType === 'MODEL_QUANTITY'
        ? item.quantity
        : initialPendingEvent?.pendingQuantity ?? 1;
    setStep('decision');
    setNotes('');
    setQuantity(String(Math.max(1, initialQuantity)));
    setSelectedEventId(initialEventId);
    setError(null);
    setSubmitting(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    item?.allocationId,
    item?.code,
    item?.targetType,
    item?.eventId,
    modelQuantity?.equipmentModelId,
    pendingEventsKey,
  ]);

  if (!item && !modelQuantity) return null;

  const modeLabel = mode === 'EVENT' ? 'Por evento' : 'Conferência livre';
  const isCase = item?.targetType === 'CASE';
  const name = item?.name ?? modelQuantity?.name ?? 'Equipamento';
  const code = item?.code ?? modelQuantity?.code ?? '';
  const photoUrl = item?.photoUrl ?? modelQuantity?.photoUrl ?? null;
  const categoryName = item?.categoryName ?? modelQuantity?.categoryName ?? null;
  const categoryColor =
    item?.categoryColor ?? modelQuantity?.categoryColor ?? null;
  const selectedPendingEvent = pendingEvents.find(
    (event) => event.eventId === selectedEventId,
  );
  const activeEventId =
    selectedEventId || eventId || item?.eventId || selectedPendingEvent?.eventId || '';
  const activeEventCode =
    selectedPendingEvent?.eventCode ??
    (item && item.eventId === activeEventId ? item.eventCode : '');
  const activeEventName =
    selectedPendingEvent?.eventName ??
    (item && item.eventId === activeEventId ? item.eventName : '');
  const activeEventDate =
    selectedPendingEvent?.eventDate ??
    (item && item.eventId === activeEventId ? item.eventDate : '');
  const maxQuantity = isQuantity
    ? Math.max(
        1,
        selectedPendingEvent?.pendingQuantity ??
          (item?.targetType === 'MODEL_QUANTITY' ? item.quantity : 1),
      )
    : 1;
  const parsedQuantity = Number(quantity.trim());
  const showEventSelector =
    isQuantity && mode === 'FREE' && pendingEvents.length > 1;

  async function handleConfirm(outcome: 'OK' | 'MAINTENANCE') {
    if ((!item && !modelQuantity) || submitting || !canManage) return;
    if (isQuantity) {
      if (
        !/^\d+$/.test(quantity.trim()) ||
        !Number.isInteger(parsedQuantity) ||
        parsedQuantity < 1 ||
        parsedQuantity > maxQuantity
      ) {
        setError(
          `Informe uma quantidade inteira entre 1 e ${maxQuantity} unidade(s).`,
        );
        return;
      }
      if (mode === 'FREE' && !activeEventId) {
        setError('Selecione o evento para confirmar o retorno.');
        return;
      }
    }
    setSubmitting(outcome);
    setError(null);
    try {
      const response = await confirmWarehouseReturnCheck(
        isQuantity
          ? {
              mode,
              eventId: activeEventId || null,
              equipmentModelId: quantityModelId,
              code,
              quantity: parsedQuantity,
              outcome,
              notes: outcome === 'MAINTENANCE' ? notes.trim() || null : null,
            }
          : {
              mode,
              eventId:
                mode === 'EVENT' ? (eventId ?? item?.eventId ?? null) : undefined,
              allocationId: item?.allocationId ?? null,
              code: item?.code,
              outcome,
              notes: outcome === 'MAINTENANCE' ? notes.trim() || null : null,
            },
      );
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
        data-return-check-allocation={item?.allocationId ?? ''}
        data-return-check-step={step}
        data-return-check-target-type={
          item?.targetType ?? (isQuantity ? 'MODEL_QUANTITY' : '')
        }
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
          <ReturnCheckPhoto photoUrl={photoUrl} alt={name} />

          <div className="space-y-2 text-center">
            <p
              data-return-check-name="true"
              className="text-lg font-bold tracking-tight break-words text-zinc-900"
            >
              {name}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span
                data-return-check-code="true"
                className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-3 py-0.5 text-xs font-bold text-amber-950"
              >
                {code}
              </span>
              <Badge
                variant={isCase ? 'warning' : isQuantity ? 'secondary' : 'secondary'}
                data-return-check-type="true"
              >
                {isCase ? 'Case' : isQuantity ? 'Por quantidade' : 'Equipamento'}
              </Badge>
              {isQuantity ? (
                <Badge variant="outline" data-return-check-pending-badge="true">
                  <Layers className="size-3" />
                  {selectedPendingEvent?.pendingQuantity ??
                    (item?.targetType === 'MODEL_QUANTITY'
                      ? item.quantity
                      : maxQuantity)}{' '}
                  un. pendentes
                </Badge>
              ) : null}
              {categoryName ? (
                <span data-return-check-category="true" className="min-w-0">
                  <CategoryPill name={categoryName} color={categoryColor} />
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

          {showEventSelector ? (
            <div
              data-return-check-event-selector="true"
              className="space-y-1.5 rounded-2xl border border-amber-200/80 bg-amber-50/60 p-3"
            >
              <Label htmlFor="return-check-dialog-event">
                Evento do retorno *
              </Label>
              <Select
                id="return-check-dialog-event"
                data-return-check-event-select="true"
                value={selectedEventId}
                onChange={(event) => {
                  const nextEventId = event.target.value;
                  const nextPending = pendingEvents.find(
                    (entry) => entry.eventId === nextEventId,
                  );
                  setSelectedEventId(nextEventId);
                  if (nextPending) {
                    setQuantity(String(Math.max(1, nextPending.pendingQuantity)));
                  }
                  setError(null);
                }}
                disabled={submitting !== null}
                className="bg-white"
              >
                {pendingEvents.map((pendingEvent) => (
                  <option key={pendingEvent.eventId} value={pendingEvent.eventId}>
                    {pendingEvent.eventCode} · {pendingEvent.eventName} ·{' '}
                    {pendingEvent.pendingQuantity} un.
                  </option>
                ))}
              </Select>
              <p className="text-[11px] leading-4 text-amber-900/80">
                Este equipamento possui retornos pendentes em mais de um evento.
                Escolha o evento que será conferido agora.
              </p>
            </div>
          ) : null}

          {isQuantity ? (
            <div
              data-return-check-quantity-panel="true"
              className="space-y-1.5 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3"
            >
              <Label htmlFor="return-check-quantity">
                Quantidade devolvida *
              </Label>
              <Input
                id="return-check-quantity"
                type="number"
                min={1}
                max={maxQuantity}
                step={1}
                inputMode="numeric"
                value={quantity}
                onChange={(event) => {
                  setQuantity(event.target.value);
                  setError(null);
                }}
                disabled={submitting !== null}
                data-return-check-quantity-input="true"
                data-return-check-quantity-max={maxQuantity}
                className="bg-white"
              />
              <p className="text-[11px] leading-4 text-zinc-500">
                Mínimo 1 e máximo {maxQuantity} unidade(s) pendente(s) neste
                evento. Você pode devolver apenas parte do estoque.
              </p>
            </div>
          ) : null}

          <div
            data-return-check-event="true"
            className="flex min-w-0 flex-wrap items-center justify-center gap-x-1.5 gap-y-1 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] px-3 py-2 text-xs text-zinc-600"
          >
            <CalendarDays className="size-3.5 shrink-0 text-amber-600" />
            <span className="sv-stencil font-bold text-zinc-900">
              {activeEventCode}
            </span>
            <span className="min-w-0 break-words font-medium text-zinc-800">
              {activeEventName}
            </span>
            {activeEventDate ? (
              <>
                <span className="text-zinc-400">·</span>
                <span className="sv-stencil text-zinc-600">
                  {formatDateShort(activeEventDate)}
                </span>
              </>
            ) : null}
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
                {isQuantity
                  ? `As ${parsedQuantity > 0 ? parsedQuantity : 'unidades informadas'} unidade(s) ficarão com status Manutenção e indisponíveis na Logística até a regularização no Armazém.`
                  : 'O equipamento ficará com status Manutenção e indisponível na Logística até a regularização no Armazém.'}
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

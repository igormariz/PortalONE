import { useEffect, useState } from 'react';
import type {
  WarehouseEquipmentListLookupResponse,
  WarehouseEquipmentListUnitMutationResponse,
} from '@portalone/shared';
import {
  AlertTriangle,
  CheckCircle2,
  ImageOff,
  Layers,
  Loader2,
  Minus,
  Plus,
  QrCode,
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
import { Input } from '@/components/ui/input';
import { useWarehouseMediaUrl } from '@/hooks/use-warehouse-media-url';
import { getErrorMessage } from '@/lib/format';
import { confirmWarehouseEquipmentListUnit } from '@/lib/resources';

function clampQuantity(raw: string, max: number): number {
  if (max <= 0) return 0;
  const parsed = Number(raw.trim());
  if (!Number.isFinite(parsed)) return 1;
  return Math.max(1, Math.min(max, Math.trunc(parsed)));
}

export function SeparationQuantityDialog({
  open,
  onOpenChange,
  listId,
  lookup,
  onConfirmed,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  listId: string;
  lookup: WarehouseEquipmentListLookupResponse | null;
  onConfirmed: (
    response: WarehouseEquipmentListUnitMutationResponse,
    meta: { quantity: number; name: string; code: string; mode: 'ADDED' | 'REMOVED' },
  ) => Promise<void> | void;
}) {
  const [quantity, setQuantity] = useState('1');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photoUrl = useWarehouseMediaUrl(lookup?.photoUrl ?? null);

  const mode = lookup?.mode ?? 'ADDED';
  const remainingQuantity = Math.max(
    0,
    lookup?.remainingQuantity ??
      Math.max(
        0,
        (lookup?.requestedQuantity ?? 0) -
          (lookup?.separatedQuantity ?? 0),
      ),
  );
  const availableStock = Math.max(0, lookup?.availableStockQuantity ?? 0);
  const maxQuantity =
    mode === 'ADDED'
      ? Math.min(remainingQuantity, availableStock)
      : remainingQuantity;
  const requestedQuantity =
    lookup?.requestedQuantity ?? lookup?.neededQuantity ?? 0;
  const separatedQuantity =
    lookup?.separatedQuantity ?? 0;
  const modelName = lookup?.name ?? lookup?.equipmentName ?? 'Equipamento';
  const code = lookup?.code ?? '';

  useEffect(() => {
    if (!open) return;
    setQuantity(maxQuantity > 0 ? '1' : '0');
    setSubmitting(false);
    setError(null);
  }, [open, lookup?.code, lookup?.mode, maxQuantity]);

  if (!lookup) return null;

  const parsedQuantity = clampQuantity(quantity, maxQuantity);

  function setQuantityValue(raw: string) {
    setQuantity(raw);
    setError(null);
  }

  async function handleConfirm() {
    if (submitting) return;
    if (maxQuantity <= 0) {
      setError(
        mode === 'ADDED'
          ? 'Não há saldo disponível em estoque para separar.'
          : 'Não há quantidade pendente para devolver nesta linha.',
      );
      return;
    }
    if (
      !/^\d+$/.test(quantity.trim()) ||
      parsedQuantity < 1 ||
      parsedQuantity > maxQuantity
    ) {
      setError(`Informe uma quantidade inteira entre 1 e ${maxQuantity}.`);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const response = await confirmWarehouseEquipmentListUnit(listId, {
        code,
        mode,
        quantity: parsedQuantity,
      });
      await onConfirmed(response, {
        quantity: parsedQuantity,
        name: modelName,
        code,
        mode,
      });
      setSubmitting(false);
    } catch (caught) {
      setSubmitting(false);
      setError(getErrorMessage(caught));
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
        className="max-w-lg overflow-hidden rounded-3xl border-amber-200/80 bg-[#fbfaf7] p-0"
        data-separation-quantity-dialog="true"
        data-separation-quantity-mode={mode}
      >
        <div className="sv-surface sv-spotlight-cone min-h-0 space-y-4 p-4 sm:p-5">
          <DialogHeader className="space-y-2 text-left">
            <p className="sv-eyebrow flex items-center gap-1.5">
              <Layers className="size-3.5 text-amber-600" />
              {mode === 'ADDED'
                ? 'SEPARAÇÃO EM LOTE'
                : 'DEVOLUÇÃO EM LOTE AO ESTOQUE'}
            </p>
            <DialogTitle
              data-separation-quantity-name={modelName}
              className="break-words pr-6 text-lg leading-tight font-bold text-zinc-900"
            >
              {modelName}
            </DialogTitle>
            <DialogDescription className="text-xs leading-5 text-zinc-600">
              {mode === 'ADDED'
                ? 'Leia o código único do modelo e informe quantas unidades deseja separar para o evento.'
                : 'Informe quantas unidades devem voltar ao estoque nesta linha.'}
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-4 p-0">
            <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-amber-200/80 bg-white/90 p-3 shadow-2xs">
              <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-zinc-200 bg-[#faf9f6]">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={modelName}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <ImageOff className="size-8 text-zinc-400" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <span
                  data-separation-quantity-code={code}
                  className="sv-stencil inline-flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-950"
                >
                  <QrCode className="size-3.5" />
                  {code}
                </span>
                <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                  <span className="rounded-full border border-zinc-200 bg-[#faf9f6] px-2 py-0.5 text-zinc-600">
                    Precisa: {requestedQuantity}
                  </span>
                  <span className="rounded-full border border-zinc-200 bg-[#faf9f6] px-2 py-0.5 text-zinc-600">
                    Já separados: {separatedQuantity}
                  </span>
                  <span
                    data-separation-quantity-remaining={remainingQuantity}
                    className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-950"
                  >
                    Restantes: {remainingQuantity}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-200/80 bg-white/80 px-3 py-2.5 text-xs">
              <span className="text-zinc-600">
                Saldo disponível em estoque
              </span>
              <span
                data-separation-quantity-available={availableStock}
                className="sv-stencil font-bold text-zinc-900"
              >
                {availableStock} un.
              </span>
            </div>

            {maxQuantity <= 0 ? (
              <div
                data-separation-quantity-empty="true"
                className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50/80 p-3 text-xs leading-5 text-amber-950"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                <span>
                  {mode === 'ADDED'
                    ? 'Não há saldo disponível em estoque para separar este modelo.'
                    : 'Não há quantidade pendente para devolver nesta linha.'}
                </span>
              </div>
            ) : (
              <div className="space-y-2 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3">
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-zinc-800">
                      Quantidade para {mode === 'ADDED' ? 'separação' : 'devolução'}
                    </p>
                    <p className="text-[10px] text-zinc-500">
                      Mínimo 1 e máximo {maxQuantity} un.
                    </p>
                  </div>
                  <div className="inline-flex shrink-0 items-center rounded-xl border border-zinc-200 bg-white p-0.5">
                    <button
                      type="button"
                      disabled={parsedQuantity <= 1 || submitting}
                      onClick={() =>
                        setQuantityValue(
                          String(Math.max(1, parsedQuantity - 1)),
                        )
                      }
                      aria-label="Diminuir quantidade"
                      className="flex size-10 items-center justify-center rounded-lg text-zinc-600 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Minus className="size-3.5" />
                    </button>
                    <Input
                      type="number"
                      min={1}
                      max={maxQuantity}
                      step={1}
                      inputMode="numeric"
                      value={quantity}
                      disabled={submitting}
                      onChange={(event) => setQuantityValue(event.target.value)}
                      aria-label="Quantidade para confirmar"
                      data-separation-quantity-input="true"
                      className="sv-stencil h-10 w-16 border-0 bg-transparent px-1 text-center text-sm font-bold shadow-none focus-visible:ring-0"
                    />
                    <button
                      type="button"
                      disabled={parsedQuantity >= maxQuantity || submitting}
                      onClick={() =>
                        setQuantityValue(
                          String(Math.min(maxQuantity, parsedQuantity + 1)),
                        )
                      }
                      aria-label="Aumentar quantidade"
                      className="flex size-10 items-center justify-center rounded-lg text-zinc-600 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {error ? (
              <div
                role="alert"
                data-separation-quantity-error="true"
                className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-5 font-medium text-rose-800"
              >
                {error}
              </div>
            ) : null}
          </DialogBody>

          <DialogFooter className="flex-row items-center justify-end gap-2 p-0">
            <Button
              type="button"
              variant="outline"
              className="min-h-11 min-w-0 flex-1 rounded-xl sm:flex-none"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
              data-separation-quantity-cancel="true"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              className="min-h-11 min-w-0 flex-1 rounded-xl sm:flex-none"
              onClick={() => void handleConfirm()}
              disabled={submitting || maxQuantity <= 0}
              data-separation-quantity-confirm="true"
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              {submitting
                ? 'Confirmando...'
                : mode === 'ADDED'
                  ? `Confirmar saída (${parsedQuantity})`
                  : `Confirmar devolução (${parsedQuantity})`}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

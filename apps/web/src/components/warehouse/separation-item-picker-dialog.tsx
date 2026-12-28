import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type {
  WarehouseEquipmentListAvailableItemsResponse,
  WarehouseEquipmentListConfirmSelectionResponse,
  WarehouseSeparationListDetailItem,
} from '@portalone/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { getErrorMessage } from '@/lib/format';
import {
  confirmWarehouseEquipmentListSelection,
  listWarehouseEquipmentListAvailableItems,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

function normalizePickerText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function strippedNumericCode(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  return trimmed.replace(/^0+(?=\d)/, '');
}

function clampBulkQuantity(raw: string, max: number): string {
  if (max <= 0) return '0';
  const parsed = Number(raw.trim() || 'NaN');
  if (!Number.isFinite(parsed)) return '1';
  return String(Math.max(1, Math.min(max, Math.trunc(parsed))));
}

export function SeparationItemPickerDialog({
  open,
  onOpenChange,
  listId,
  item,
  onConfirmed,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  listId: string;
  item: WarehouseSeparationListDetailItem | null;
  onConfirmed: (
    response: WarehouseEquipmentListConfirmSelectionResponse,
  ) => Promise<void> | void;
}) {
  const [data, setData] =
    useState<WarehouseEquipmentListAvailableItemsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [bulkQuantity, setBulkQuantity] = useState('1');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const requestRef = useRef(0);

  async function refreshAvailable(clearSelection = false) {
    if (!item) return;
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const response = await listWarehouseEquipmentListAvailableItems(
        listId,
        item.id,
      );
      if (requestId !== requestRef.current) return;
      setData(response);
      if (clearSelection) {
        setSelectedCodes([]);
        if (response.mode === 'BULK') {
          const max = Math.max(
            0,
            Math.min(response.remainingQty, response.availableQuantity),
          );
          setBulkQuantity(max > 0 ? '1' : '0');
        } else {
          setBulkQuantity('1');
        }
      }
    } catch (caught) {
      if (requestId !== requestRef.current) return;
      setData(null);
      setError(getErrorMessage(caught));
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (!open || !item) {
      requestRef.current += 1;
      setData(null);
      setLoading(false);
      setError(null);
      setSearch('');
      setSelectedCodes([]);
      setBulkQuantity('1');
      setSubmitting(false);
      setSubmitError(null);
      return;
    }
    setSearch('');
    setSelectedCodes([]);
    setBulkQuantity('1');
    setSubmitError(null);
    void refreshAvailable(true);
    return () => {
      requestRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, listId, item?.id]);

  const mode = data?.mode ?? 'SERIALIZED';
  const remainingQty = data?.remainingQty ?? 0;
  const neededQty = data?.neededQty ?? item?.quantity ?? 0;
  const separatedQty = data?.separatedQty ?? item?.processedQuantity ?? 0;
  const items = data?.items ?? [];
  const selectedSet = useMemo(() => new Set(selectedCodes), [selectedCodes]);
  const normalizedQuery = normalizePickerText(search);
  const queryDigits = strippedNumericCode(search);
  const filteredItems = useMemo(
    () =>
      items.filter((option) => {
        if (!normalizedQuery) return true;
        const code = normalizePickerText(option.code);
        const serial = normalizePickerText(option.serialNumber ?? '');
        const notes = normalizePickerText(option.notes ?? '');
        if (`${code} ${serial} ${notes}`.includes(normalizedQuery)) return true;
        if (!queryDigits) return false;
        return strippedNumericCode(option.code) === queryDigits;
      }),
    [items, normalizedQuery, queryDigits],
  );
  const bulkMax = Math.max(
    0,
    Math.min(remainingQty, data?.availableQuantity ?? 0),
  );
  const bulkNumber = Number(clampBulkQuantity(bulkQuantity, bulkMax)) || 0;
  const selectedCount =
    mode === 'BULK'
      ? bulkNumber
      : selectedCodes.length;
  const isCase =
    item?.targetType === 'CASE_MODEL' || Boolean(item?.caseModelId);
  const limitReached =
    mode === 'BULK'
      ? bulkMax > 0 && bulkNumber >= bulkMax
      : remainingQty > 0 && selectedCodes.length >= remainingQty;
  const capacity = Math.max(0, remainingQty - selectedCodes.length);
  const selectableVisible = filteredItems.filter(
    (option) => !selectedSet.has(option.code),
  );
  const quickSelectCount = Math.min(capacity, selectableVisible.length);
  const confirmDisabled =
    loading ||
    Boolean(error) ||
    submitting ||
    !data ||
    selectedCount <= 0 ||
    remainingQty <= 0;
  const canClose = !submitting;

  function toggleCode(code: string) {
    setSelectedCodes((current) => {
      if (current.includes(code)) {
        return current.filter((selected) => selected !== code);
      }
      if (current.length >= remainingQty) return current;
      return [...current, code];
    });
    setSubmitError(null);
  }

  function selectFirstAvailable() {
    setSelectedCodes((current) => {
      const next = [...current];
      const seen = new Set(current);
      for (const option of filteredItems) {
        if (next.length >= remainingQty) break;
        if (seen.has(option.code)) continue;
        seen.add(option.code);
        next.push(option.code);
      }
      return next;
    });
    setSubmitError(null);
  }

  function setBulkValue(raw: string) {
    setBulkQuantity(clampBulkQuantity(raw, bulkMax));
    setSubmitError(null);
  }

  async function handleConfirm() {
    if (!item || !data || confirmDisabled || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const response = await confirmWarehouseEquipmentListSelection(
        listId,
        item.id,
        mode === 'BULK'
          ? { quantity: bulkNumber }
          : { codes: selectedCodes },
      );
      await onConfirmed(response);
      onOpenChange(false);
    } catch (caught) {
      setSubmitError(getErrorMessage(caught));
      await refreshAvailable(true);
    } finally {
      setSubmitting(false);
    }
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!canClose) return;
    onOpenChange(nextOpen);
  }

  return (
    <Dialog open={open && Boolean(item)} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-h-[90dvh] max-w-2xl"
        data-separation-picker-dialog="true"
      >
        <DialogHeader className="space-y-2 px-4 py-3 sm:px-5 sm:py-4">
          <div className="min-w-0 space-y-1.5">
            <p className="sv-eyebrow flex items-center gap-1.5">
              <CheckCircle2 className="size-3.5 text-amber-600" />
              SELEÇÃO MANUAL DE SAÍDA
            </p>
            <DialogTitle
              data-picker-item-name={item?.equipmentNameSnapshot ?? undefined}
              className="break-words pr-6 text-base leading-tight font-bold text-zinc-900 sm:text-lg"
            >
              {item?.equipmentNameSnapshot ?? 'Selecionar itens para saída'}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Selecione os itens disponíveis para saída nesta linha da lista de
              separação.
            </DialogDescription>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span
              data-picker-type={isCase ? 'CASE' : 'ITEM'}
              className={cn(
                'inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[9px] leading-none font-bold',
                isCase
                  ? 'border-amber-300/80 bg-amber-50 text-amber-900'
                  : 'border-sky-200 bg-sky-50 text-sky-800',
              )}
            >
              {isCase ? 'Case' : 'Equipamento'}
            </span>
            {data?.categoryName || item?.categoryName ? (
              <span className="inline-flex min-w-0 max-w-full items-center rounded-full border border-zinc-200/80 bg-white px-1.5 py-0.5 text-[9px] leading-none font-semibold text-zinc-600">
                <span className="truncate">
                  {data?.categoryName ?? item?.categoryName}
                </span>
              </span>
            ) : null}
            <span
              data-picker-needed={neededQty}
              className="sv-stencil inline-flex items-center rounded-full border border-zinc-200/80 bg-white px-2 py-0.5 text-[10px] leading-none font-bold text-zinc-700"
            >
              Precisa: {neededQty}
            </span>
            <span
              data-picker-separated={separatedQty}
              className="sv-stencil inline-flex items-center rounded-full border border-zinc-200/80 bg-white px-2 py-0.5 text-[10px] leading-none font-bold text-zinc-700"
            >
              Já separados: {separatedQty}
            </span>
            <span
              data-picker-selected={selectedCount}
              data-picker-remaining={remainingQty}
              className={cn(
                'sv-stencil inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] leading-none font-bold',
                selectedCount > 0 && selectedCount >= remainingQty
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-amber-300/80 bg-amber-50 text-amber-950',
              )}
            >
              Selecionados: {selectedCount} / {remainingQty}
            </span>
          </div>
        </DialogHeader>

        <div
          data-slot="picker-body"
          className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden bg-white px-4 py-3 sm:px-5"
        >
          {submitError ? (
            <div
              role="alert"
              data-picker-submit-error="true"
              className="flex shrink-0 items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              <span className="min-w-0 break-words">{submitError}</span>
            </div>
          ) : null}

          {loading ? (
            <div
              data-picker-loading="true"
              className="flex min-h-[140px] flex-1 flex-col items-center justify-center gap-2 py-8 text-xs text-zinc-500"
            >
              <Loader2 className="size-5 animate-spin text-amber-600" />
              Carregando itens disponíveis...
            </div>
          ) : error ? (
            <div
              data-picker-error="true"
              className="flex min-h-[140px] flex-1 flex-col items-center justify-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-center text-xs text-rose-700"
            >
              <span className="max-w-md break-words">{error}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl bg-white"
                onClick={() => {
                  setSubmitError(null);
                  void refreshAvailable(true);
                }}
              >
                <RefreshCw className="size-3.5" />
                Tentar novamente
              </Button>
            </div>
          ) : mode === 'BULK' ? (
            <div className="flex min-h-0 flex-1 flex-col gap-3">
              {bulkMax <= 0 ? (
                <div
                  data-picker-empty="true"
                  className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] px-4 py-8 text-center text-xs text-zinc-500"
                >
                  Nenhum item disponível para saída neste período.
                </div>
              ) : (
                <div className="rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3">
                  <p className="text-xs text-zinc-600">
                    Saldo disponível em estoque:{' '}
                    <strong className="sv-stencil text-zinc-900">
                      {data?.availableQuantity ?? 0} un.
                    </strong>
                  </p>
                  <div className="mt-2 flex min-w-0 flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-zinc-800">
                      Quantidade para saída
                    </p>
                    <div className="inline-flex shrink-0 items-center rounded-xl border border-zinc-200 bg-white p-0.5">
                      <button
                        type="button"
                        disabled={bulkNumber <= 1 || submitting}
                        onClick={() => setBulkValue(String(bulkNumber - 1))}
                        aria-label="Diminuir quantidade para saída"
                        className="flex size-11 items-center justify-center rounded-lg text-zinc-600 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <Input
                        type="number"
                        min={1}
                        max={bulkMax}
                        step={1}
                        value={bulkQuantity}
                        disabled={submitting}
                        onChange={(event) =>
                          setBulkValue(event.target.value)
                        }
                        onBlur={(event) =>
                          setBulkValue(event.target.value)
                        }
                        className="sv-stencil h-11 w-14 border-0 bg-transparent px-0.5 text-center text-xs font-bold shadow-none focus-visible:ring-0"
                        aria-label="Quantidade para confirmar a saída"
                        data-picker-bulk-quantity="true"
                        data-picker-bulk-max={bulkMax}
                      />
                      <button
                        type="button"
                        disabled={bulkNumber >= bulkMax || submitting}
                        onClick={() => setBulkValue(String(bulkNumber + 1))}
                        aria-label="Aumentar quantidade para saída"
                        className="flex size-11 items-center justify-center rounded-lg text-zinc-600 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="shrink-0 space-y-2">
                <div className="relative min-w-0">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Buscar por código (ex.: 1 ou 00001) ou série..."
                    aria-label="Buscar itens disponíveis por código ou série"
                    data-picker-search="true"
                    autoComplete="off"
                    className="h-11 rounded-xl bg-white pr-9 pl-9 text-base md:h-9 md:text-sm"
                  />
                  {search ? (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Limpar busca de itens"
                      data-picker-search-clear="true"
                      className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
                    >
                      <X className="size-3.5" />
                    </button>
                  ) : null}
                </div>
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-9 rounded-xl bg-white"
                    onClick={selectFirstAvailable}
                    disabled={
                      submitting ||
                      remainingQty <= 0 ||
                      quickSelectCount <= 0
                    }
                    data-picker-select-first="true"
                  >
                    Selecionar {quickSelectCount} primeiros
                  </Button>
                  {selectedCodes.length > 0 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-9 rounded-xl text-zinc-600 hover:bg-zinc-100"
                      onClick={() => {
                        setSelectedCodes([]);
                        setSubmitError(null);
                      }}
                      disabled={submitting}
                      data-picker-clear-selection="true"
                    >
                      Limpar seleção
                    </Button>
                  ) : null}
                </div>
                {limitReached ? (
                  <p
                    data-picker-limit-warning="true"
                    className="rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-1.5 text-[11px] leading-4 font-medium text-amber-950"
                  >
                    Limite de {remainingQty} item(ns) atingido.
                  </p>
                ) : null}
              </div>

              {items.length === 0 ? (
                <div
                  data-picker-empty="true"
                  className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] px-4 py-8 text-center text-xs text-zinc-500"
                >
                  Nenhum item disponível para saída neste período.
                </div>
              ) : filteredItems.length === 0 ? (
                <div
                  data-picker-empty="true"
                  className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] px-4 py-8 text-center text-xs text-zinc-500"
                >
                  Nenhum item encontrado para a busca informada.
                </div>
              ) : (
                <div
                  data-picker-items-list="true"
                  className="sv-subtle-scroll min-h-0 max-h-[42dvh] space-y-1.5 overflow-y-auto overscroll-contain pr-1"
                >
                  {filteredItems.map((option) => {
                    const selected = selectedSet.has(option.code);
                    const disabled =
                      !selected &&
                      remainingQty > 0 &&
                      selectedCodes.length >= remainingQty;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="checkbox"
                        aria-checked={selected}
                        aria-disabled={disabled}
                        disabled={disabled}
                        data-picker-option-code={option.code}
                        data-picker-option-id={option.id}
                        data-picker-option-selected={
                          selected ? 'true' : 'false'
                        }
                        data-picker-option-disabled={
                          disabled ? 'true' : 'false'
                        }
                        onClick={() => toggleCode(option.code)}
                        className={cn(
                          'flex w-full min-w-0 items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors focus-visible:border-amber-400 focus-visible:ring-2 focus-visible:ring-amber-400/30 focus-visible:outline-none',
                          selected
                            ? 'border-amber-300 bg-amber-50/70'
                            : disabled
                              ? 'cursor-not-allowed border-zinc-200/70 bg-zinc-50/60 opacity-55'
                              : 'border-zinc-200/80 bg-white hover:border-amber-300 hover:bg-amber-50/40',
                        )}
                      >
                        <span
                          className={cn(
                            'flex size-5 shrink-0 items-center justify-center rounded-md border',
                            selected
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-zinc-300 bg-white text-transparent',
                          )}
                        >
                          <Check className="size-3.5" />
                        </span>
                        <span className="min-w-0 flex-1 space-y-0.5">
                          <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <span className="sv-stencil text-sm font-bold tabular-nums text-zinc-900">
                              {option.code}
                            </span>
                            <span className="inline-flex items-center rounded-full border border-emerald-200/80 bg-emerald-50 px-1.5 py-0.5 text-[9px] leading-none font-semibold text-emerald-800">
                              Disponível
                            </span>
                          </span>
                          {option.serialNumber ? (
                            <span className="block truncate text-[11px] leading-4 text-zinc-600">
                              Série: {option.serialNumber}
                            </span>
                          ) : null}
                          {option.notes ? (
                            <span
                              title={option.notes}
                              className="block truncate text-[11px] leading-4 text-zinc-500"
                            >
                              {option.notes}
                            </span>
                          ) : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        <DialogFooter className="flex-row items-center justify-end gap-2 px-4 py-3 sm:px-5">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 min-w-0 flex-1 rounded-xl sm:flex-none"
            onClick={() => handleOpenChange(false)}
            disabled={!canClose}
            data-picker-cancel="true"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            className="min-h-11 min-w-0 flex-1 rounded-xl sm:flex-none"
            onClick={() => void handleConfirm()}
            disabled={confirmDisabled}
            data-picker-confirm="true"
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            {submitting
              ? 'Confirmando...'
              : selectedCount > 0
                ? `Confirmar saída (${selectedCount})`
                : 'Confirmar saída'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

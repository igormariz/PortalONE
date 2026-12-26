import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  ImageOff,
  Loader2,
  QrCode,
  ScanLine,
  X,
} from 'lucide-react';
import type {
  EquipmentListActionType,
  WarehouseEquipmentListLookupResponse,
  WarehouseSeparationListDetail,
  WarehouseSeparationListDetailItem,
} from '@portalone/shared';
import { useWarehouseMediaUrl } from '@/hooks/use-warehouse-media-url';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { getErrorMessage } from '@/lib/format';
import {
  confirmWarehouseEquipmentListUnit,
  lookupWarehouseEquipmentListUnit,
  removeWarehouseEquipmentListUnit,
} from '@/lib/resources';
import { cn } from '@/lib/utils';
import { EquipmentListQrScannerDialog } from './equipment-list-qr-scanner-dialog';

function UnitConfirmPhoto({
  photoUrl,
  alt,
}: {
  photoUrl: string | null;
  alt: string;
}) {
  const resolvedUrl = useWarehouseMediaUrl(photoUrl);

  return (
    <div
      data-unit-confirm-photo-frame="true"
      className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-2xl border border-zinc-200 bg-[#faf9f6]"
    >
      {resolvedUrl ? (
        <img
          src={resolvedUrl}
          alt={alt}
          data-unit-confirm-photo="true"
          className="h-full w-full object-contain"
        />
      ) : (
        <div
          data-unit-confirm-photo-placeholder="true"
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

function SingleEquipmentListItemRow({
  item,
  canManage,
  locked,
  busy,
  removingUnitId,
  onRemoveUnit,
}: {
  item: WarehouseSeparationListDetailItem;
  canManage: boolean;
  locked: boolean;
  busy: boolean;
  removingUnitId: string | null;
  onRemoveUnit: (item: WarehouseSeparationListDetailItem, unitId: string) => void;
}) {
  const laterRemoved = item.laterRemovedTotalQty > 0;
  const fulfilled = item.processedQuantity >= item.quantity;
  const percent =
    item.quantity > 0
      ? Math.min(
          100,
          Math.round((item.processedQuantity / item.quantity) * 100),
        )
      : 0;
  const isRemovedLine = item.actionType === 'REMOVED';

  return (
    <li
      data-single-list-item={item.id}
      data-item-action={item.actionType}
      data-item-checked={item.isChecked ? 'true' : 'false'}
      data-item-processed={`${item.processedQuantity}/${item.quantity}`}
      data-item-red={laterRemoved ? 'true' : 'false'}
      data-item-later-removed-qty={item.laterRemovedTotalQty}
      className={cn(
        'min-w-0 rounded-2xl border p-3 shadow-2xs sm:p-4',
        laterRemoved
          ? 'border-red-300 bg-red-50/95 shadow-[inset_4px_0_0_0_#dc2626,0_1px_2px_rgba(0,0,0,0.05)] ring-1 ring-red-200'
          : 'border-zinc-200/85 bg-white',
      )}
    >
      <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <p
              data-item-name="true"
              className={cn(
                'break-words text-sm font-bold sm:text-base',
                laterRemoved ? 'text-red-950' : 'text-zinc-900',
              )}
            >
              {item.equipmentNameSnapshot}
            </p>
            {isRemovedLine ? (
              <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-800">
                Devolver ao estoque
              </span>
            ) : null}
            {laterRemoved
              ? item.removedInLaterLists.map((entry) => (
                  <span
                    key={entry.listId}
                    data-later-removed-badge="true"
                    className="inline-flex max-w-full items-center gap-1 rounded-full border border-red-300 bg-red-100 px-2.5 py-0.5 text-[10px] font-bold text-red-800"
                  >
                    Retirado na {entry.listLabel} (-{entry.quantity} un.)
                  </span>
                ))
              : null}
          </div>

          <div
            data-item-unit-codes="true"
            className="flex min-w-0 flex-wrap items-center gap-1.5"
          >
            {item.separatedUnits.length > 0 ? (
              item.separatedUnits.map((unit) => (
                <span
                  key={unit.id}
                  data-separated-unit-code={unit.unitCode}
                  title={`${unit.unitName} · ${unit.processedByName ?? 'Armazém'}`}
                  className={cn(
                    'inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[11px] font-bold',
                    isRemovedLine
                      ? 'border-sky-300/80 bg-sky-50 text-sky-950'
                      : 'border-amber-300/80 bg-amber-50 text-amber-950',
                  )}
                >
                  <span className="break-all">{unit.unitCode}</span>
                  <button
                    type="button"
                    aria-label={`Estornar unidade ${unit.unitCode}`}
                    title="Estornar unidade"
                    data-remove-unit={unit.id}
                    disabled={locked || !canManage || busy}
                    onClick={() => onRemoveUnit(item, unit.id)}
                    className={cn(
                      'inline-flex size-5 shrink-0 items-center justify-center rounded-full border-0 bg-white/70 text-current transition-colors hover:bg-white',
                      (locked || !canManage || busy) &&
                        'cursor-not-allowed opacity-50',
                    )}
                  >
                    {removingUnitId === unit.id ? (
                      <Loader2 className="size-3 animate-spin" />
                    ) : (
                      <X className="size-3" />
                    )}
                  </button>
                </span>
              ))
            ) : (
              <span className="text-[11px] text-zinc-500">
                {isRemovedLine
                  ? 'Nenhum item devolvido ainda'
                  : 'Nenhum item separado ainda'}
              </span>
            )}
          </div>
        </div>

        <div className="flex min-w-0 shrink-0 flex-wrap items-stretch gap-2 sm:flex-nowrap">
          <div
            data-item-needed-box="true"
            className="min-w-24 flex-1 rounded-xl border border-zinc-200/90 bg-[#faf9f6] px-3 py-2 sm:flex-none"
          >
            <p className="font-mono text-[9px] font-semibold tracking-wider text-zinc-500">
              Precisa
            </p>
            <p
              data-item-needed={item.quantity}
              className="sv-stencil mt-0.5 text-lg leading-none font-bold text-zinc-900"
            >
              {item.quantity}
            </p>
          </div>
          <div
            data-item-separated-box="true"
            className={cn(
              'min-w-24 flex-1 rounded-xl border px-3 py-2 sm:flex-none',
              fulfilled
                ? 'border-emerald-300/90 bg-emerald-50'
                : 'border-zinc-200/90 bg-[#faf9f6]',
            )}
          >
            <p
              className={cn(
                'font-mono text-[9px] font-semibold tracking-wider',
                fulfilled ? 'text-emerald-700' : 'text-zinc-500',
              )}
            >
              {isRemovedLine ? 'Devolvidos' : 'Separados'}
            </p>
            <p
              data-item-separated={item.processedQuantity}
              className={cn(
                'sv-stencil mt-0.5 text-lg leading-none font-bold',
                fulfilled ? 'text-emerald-700' : 'text-zinc-900',
              )}
            >
              {item.processedQuantity}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200/80">
        <span
          className={cn(
            'block h-full rounded-full transition-[width]',
            fulfilled
              ? 'bg-emerald-500'
              : item.actionType === 'REMOVED'
                ? 'bg-rose-500'
                : 'bg-amber-500',
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
    </li>
  );
}

function UnitLookupBar({
  mode,
  value,
  onChange,
  onConfirm,
  onOpenScanner,
  disabled,
  busy,
}: {
  mode: EquipmentListActionType;
  value: string;
  onChange: (value: string) => void;
  onConfirm: () => void;
  onOpenScanner: () => void;
  disabled: boolean;
  busy: boolean;
}) {
  const isRemoved = mode === 'REMOVED';
  return (
    <div
      data-unit-lookup-bar={mode}
      className="min-w-0 rounded-2xl border border-amber-200/80 bg-white/90 p-2.5 shadow-2xs sm:p-3"
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          onConfirm();
        }}
        className="flex min-w-0 flex-row items-center gap-2"
      >
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          className="h-11 w-11 min-h-11 shrink-0 rounded-xl border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100"
          aria-label={
            isRemoved
              ? 'Ler QR Code para devolver ao estoque'
              : 'Ler QR Code para separar'
          }
          title="Ler QR Code com a câmera"
          data-unit-qr-button={mode}
          disabled={disabled}
          onClick={onOpenScanner}
        >
          <QrCode className="size-5" />
        </Button>
        <Input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Digite o código (ex.: 1 ou 00001) do item / case..."
          aria-label={
            isRemoved
              ? 'ID do item ou case para devolver'
              : 'ID do item ou case para separar'
          }
          data-unit-code-input={mode}
          autoComplete="off"
          disabled={disabled}
          className="min-h-11 min-w-0 flex-1 rounded-xl bg-white font-mono text-sm"
        />
        <Button
          type="submit"
          className="min-h-11 w-auto shrink-0 rounded-xl px-3 font-bold sm:px-4"
          data-unit-confirm-button={mode}
          disabled={disabled || busy}
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <ScanLine className="size-4" />
          )}
          Confirmar
        </Button>
      </form>
    </div>
  );
}

export function SingleEquipmentListItems({
  detail,
  canManage,
  locked,
  onRefresh,
  onNotice,
}: {
  detail: WarehouseSeparationListDetail;
  canManage: boolean;
  locked: boolean;
  onRefresh: () => Promise<void>;
  onNotice?: (message: string) => void;
}) {
  const [codes, setCodes] = useState<Record<EquipmentListActionType, string>>({
    ADDED: '',
    REMOVED: '',
  });
  const [lookupBusy, setLookupBusy] = useState<EquipmentListActionType | null>(
    null,
  );
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [removingUnitId, setRemovingUnitId] = useState<string | null>(null);
  const [lookupResult, setLookupResult] =
    useState<WarehouseEquipmentListLookupResponse | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState<EquipmentListActionType | null>(
    null,
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const addedItems = detail.items.filter((item) => item.actionType === 'ADDED');
  const removedItems = detail.items.filter(
    (item) => item.actionType === 'REMOVED',
  );
  const lookupDisabled = locked || !canManage || removingUnitId !== null;

  async function handleLookup(rawCode: string, mode: EquipmentListActionType) {
    if (locked || !canManage) return;
    const code = rawCode.trim();
    if (!code) {
      setLocalError('Digite o ID do item / case ou use a câmera para ler o QR Code.');
      return;
    }
    setLocalError(null);
    setLookupBusy(mode);
    try {
      const result = await lookupWarehouseEquipmentListUnit(detail.id, {
        code,
        mode,
      });
      setLookupResult(result);
      if (result.status === 'READY') {
        setConfirmOpen(true);
      } else {
        setAlertOpen(true);
      }
    } catch (caught) {
      setLocalError(getErrorMessage(caught));
    } finally {
      setLookupBusy(null);
    }
  }

  async function handleConfirmUnit() {
    if (!lookupResult || lookupResult.status !== 'READY' || confirmBusy) return;
    setConfirmBusy(true);
    setLocalError(null);
    try {
      await confirmWarehouseEquipmentListUnit(detail.id, {
        code: lookupResult.code,
        mode: lookupResult.mode,
      });
      const mode = lookupResult.mode;
      const unitCode = lookupResult.unit?.code ?? lookupResult.code;
      setConfirmOpen(false);
      setLookupResult(null);
      setCodes((current) => ({ ...current, [mode]: '' }));
      await onRefresh();
      onNotice?.(
        mode === 'ADDED'
          ? `${unitCode} confirmado na separação.`
          : `${unitCode} devolvido ao estoque.`,
      );
    } catch (caught) {
      setLocalError(getErrorMessage(caught));
      setConfirmOpen(false);
    } finally {
      setConfirmBusy(false);
    }
  }

  async function handleRemoveUnit(
    item: WarehouseSeparationListDetailItem,
    unitId: string,
  ) {
    if (locked || !canManage || removingUnitId) return;
    setRemovingUnitId(unitId);
    setLocalError(null);
    try {
      await removeWarehouseEquipmentListUnit(detail.id, item.id, unitId);
      await onRefresh();
      onNotice?.('Unidade estornada da conferência.');
    } catch (caught) {
      setLocalError(getErrorMessage(caught));
    } finally {
      setRemovingUnitId(null);
    }
  }

  function handleDecoded(text: string) {
    if (!scannerMode) return;
    const mode = scannerMode;
    setScannerMode(null);
    setCodes((current) => ({ ...current, [mode]: text }));
    void handleLookup(text, mode);
  }

  const confirmUnit = lookupResult?.unit ?? null;
  const renderLookupBar = (mode: EquipmentListActionType) => (
    <UnitLookupBar
      mode={mode}
      value={codes[mode]}
      onChange={(value) =>
        setCodes((current) => ({
          ...current,
          [mode]: value,
        }))
      }
      onConfirm={() => void handleLookup(codes[mode], mode)}
      onOpenScanner={() => setScannerMode(mode)}
      disabled={lookupDisabled}
      busy={lookupBusy === mode}
    />
  );

  return (
    <div className="space-y-4" data-single-list-items="true">
      {localError ? (
        <div
          data-single-list-unit-error="true"
          className="flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800"
        >
          <span className="break-words">{localError}</span>
          <button
            type="button"
            aria-label="Fechar aviso de erro"
            className="shrink-0 rounded-md p-1 text-rose-700 hover:bg-rose-100"
            onClick={() => setLocalError(null)}
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      {removedItems.length > 0 ? (
        <section
          data-single-list-block="removed"
          className="min-w-0 space-y-3 rounded-3xl border border-rose-200/90 bg-rose-50/50 p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-rose-950 sm:text-base">
              <ArrowDownToLine className="size-4 shrink-0 text-rose-600" />
              Equipamentos retirados (Devolver ao estoque)
            </h3>
            <span className="sv-stencil rounded-full border border-rose-200 bg-white/70 px-2.5 py-0.5 text-[11px] font-bold text-rose-900">
              {removedItems.length} linha(s) · {detail.removedTotalQty} unidade(s)
            </span>
          </div>
          {renderLookupBar('REMOVED')}
          <ul className="space-y-2.5">
            {removedItems.map((item) => (
              <SingleEquipmentListItemRow
                key={item.id}
                item={item}
                canManage={canManage}
                locked={locked}
                busy={removingUnitId !== null}
                removingUnitId={removingUnitId}
                onRemoveUnit={(target, unitId) =>
                  void handleRemoveUnit(target, unitId)
                }
              />
            ))}
          </ul>
        </section>
      ) : null}

      {addedItems.length > 0 ? (
        <section
          data-single-list-block="added"
          className="min-w-0 space-y-3 rounded-3xl border border-emerald-200/90 bg-emerald-50/40 p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-emerald-950 sm:text-base">
              <ArrowUpFromLine className="size-4 shrink-0 text-emerald-600" />
              Equipamentos adicionados (Separar para o evento)
            </h3>
            <span className="sv-stencil rounded-full border border-emerald-200 bg-white/70 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
              {addedItems.length} linha(s) · {detail.addedTotalQty} unidade(s)
            </span>
          </div>
          {renderLookupBar('ADDED')}
          <ul className="space-y-2.5">
            {addedItems.map((item) => (
              <SingleEquipmentListItemRow
                key={item.id}
                item={item}
                canManage={canManage}
                locked={locked}
                busy={removingUnitId !== null}
                removingUnitId={removingUnitId}
                onRemoveUnit={(target, unitId) =>
                  void handleRemoveUnit(target, unitId)
                }
              />
            ))}
          </ul>
        </section>
      ) : null}

      {detail.items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] px-4 py-6 text-center text-xs text-zinc-500">
          Nenhum item nesta lista.
        </p>
      ) : null}

      <EquipmentListQrScannerDialog
        open={scannerMode !== null}
        onOpenChange={(open) => {
          if (!open) setScannerMode(null);
        }}
        onDecoded={handleDecoded}
      />

      <Dialog
        open={confirmOpen && lookupResult?.status === 'READY'}
        onOpenChange={(open) => {
          if (!open && !confirmBusy) {
            setConfirmOpen(false);
            setLookupResult(null);
          }
        }}
      >
        <DialogContent className="max-w-lg" data-unit-confirm-dialog="true">
          <DialogHeader>
            <DialogTitle>
              {lookupResult?.mode === 'REMOVED'
                ? 'Confirmar devolução ao estoque'
                : 'Confirmar saída do equipamento'}
            </DialogTitle>
            <DialogDescription>
              Confira o nome, o ID e a foto principal do item antes de
              confirmar.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {confirmUnit ? (
              <>
                <div className="space-y-1.5 text-center">
                  <p
                    data-unit-confirm-name="true"
                    className="break-words text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl"
                  >
                    {confirmUnit.name}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <span
                      data-unit-confirm-code="true"
                      className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-3 py-0.5 text-xs font-bold text-amber-950"
                    >
                      {confirmUnit.code}
                    </span>
                    <span className="text-xs text-zinc-500">
                      {confirmUnit.modelName}
                    </span>
                  </div>
                  {confirmUnit.contentsSummary ? (
                    <p className="mx-auto max-w-sm text-[11px] leading-4 text-zinc-500">
                      {confirmUnit.contentsSummary}
                    </p>
                  ) : null}
                </div>

                <UnitConfirmPhoto
                  photoUrl={confirmUnit.photoUrl}
                  alt={confirmUnit.name}
                />

                <p
                  data-unit-confirm-progress="true"
                  className="text-center text-xs font-semibold text-zinc-600"
                >
                  {confirmUnit.modelName} ·{' '}
                  {lookupResult?.mode === 'REMOVED' ? 'Devolvidos' : 'Separados'}
                  : {lookupResult?.separatedQuantity ?? 0} de{' '}
                  {lookupResult?.neededQuantity ?? 0}
                </p>

                <div className="space-y-2">
                  <Button
                    type="button"
                    className="min-h-14 w-full rounded-2xl text-base font-bold shadow-md"
                    onClick={() => void handleConfirmUnit()}
                    disabled={confirmBusy}
                    data-unit-confirm-submit="true"
                  >
                    {confirmBusy ? (
                      <Loader2 className="size-5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="size-5" />
                    )}
                    {lookupResult?.mode === 'REMOVED'
                      ? 'Confirmar devolução ao estoque'
                      : 'Confirmar saída do equipamento'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 w-full rounded-2xl"
                    onClick={() => {
                      setConfirmOpen(false);
                      setLookupResult(null);
                    }}
                    disabled={confirmBusy}
                    data-unit-confirm-cancel="true"
                  >
                    Cancelar
                  </Button>
                </div>
              </>
            ) : null}
          </DialogBody>
        </DialogContent>
      </Dialog>

      <Dialog
        open={alertOpen && lookupResult !== null}
        onOpenChange={(open) => {
          if (!open) {
            setAlertOpen(false);
            setLookupResult(null);
          }
        }}
      >
        <DialogContent
          className="max-w-md rounded-3xl"
          showCloseButton={false}
          data-unit-alert-dialog="true"
          data-unit-already-selected-dialog={
            lookupResult?.status === 'ALREADY_SELECTED' ? 'true' : 'false'
          }
        >
          <DialogHeader className="items-center border-0 bg-white px-5 pt-6 pb-0 text-center sm:px-6">
            {lookupResult?.status === 'ALREADY_SELECTED' ? (
              <svg
                viewBox="0 0 100 100"
                role="img"
                aria-label="Alerta de equipamento já selecionado"
                data-already-selected-triangle="true"
                className="mx-auto size-28 shrink-0 sm:size-32"
              >
                <path
                  d="M50 8 L93 87 H7 Z"
                  fill="#FACC15"
                  stroke="#DC2626"
                  strokeWidth="5"
                  strokeLinejoin="round"
                />
                <path
                  d="M50 31 V60"
                  stroke="#DC2626"
                  strokeWidth="8"
                  strokeLinecap="round"
                />
                <circle cx="50" cy="74" r="4.5" fill="#DC2626" />
              </svg>
            ) : (
              <span className="flex size-20 items-center justify-center rounded-2xl border border-amber-300 bg-amber-50 text-amber-700">
                <AlertTriangle className="size-10" />
              </span>
            )}
            <DialogTitle className="mt-3 text-xl font-extrabold tracking-tight text-zinc-900 sm:text-2xl">
              {lookupResult?.status === 'ALREADY_SELECTED'
                ? 'Equipamento já selecionado!'
                : 'Não foi possível selecionar'}
            </DialogTitle>
            <DialogDescription className="mt-1 text-sm leading-5 text-zinc-600">
              {lookupResult?.unit
                ? `${lookupResult.unit.code} — ${lookupResult.unit.name}`
                : lookupResult?.code}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4 pt-3 text-center">
            <p className="text-sm leading-6 font-medium text-zinc-700">
              {lookupResult?.alreadySelectedReason ?? lookupResult?.message}
            </p>
            <Button
              type="button"
              className="min-h-12 w-full rounded-2xl text-base font-bold"
              onClick={() => {
                setAlertOpen(false);
                setLookupResult(null);
              }}
              data-unit-alert-ok="true"
            >
              Entendi
            </Button>
          </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  );
}

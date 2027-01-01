import { useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  CheckCircle2,
  ImageOff,
  Loader2,
  QrCode,
  ScanLine,
  Search,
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
import { Select } from '@/components/ui/select';
import { getErrorMessage } from '@/lib/format';
import {
  confirmWarehouseEquipmentListUnit,
  lookupWarehouseEquipmentListUnit,
  removeWarehouseEquipmentListUnit,
} from '@/lib/resources';
import { cn } from '@/lib/utils';
import { EquipmentListQrScannerDialog } from './equipment-list-qr-scanner-dialog';
import { SeparationItemPickerDialog } from './separation-item-picker-dialog';
import { SeparationQuantityDialog } from './separation-quantity-dialog';

function normalizeSingleListText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function strippedNumericText(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  return trimmed.replace(/^0+(?=\d)/, '');
}

function itemCategoryFilterValue(
  item: WarehouseSeparationListDetailItem,
): string {
  if (item.categoryId) return `id:${item.categoryId}`;
  if (item.categoryName) return `name:${item.categoryName}`;
  return '';
}

function itemMatchesFilters(
  item: WarehouseSeparationListDetailItem,
  normalizedQuery: string,
  queryDigits: string | null,
): boolean {
  if (!normalizedQuery) return true;
  const codes = [
    item.modelCode ?? '',
    ...item.separatedUnits.map((unit) => unit.unitCode),
  ];
  const haystack = normalizeSingleListText(
    [
      item.equipmentNameSnapshot,
      item.categoryName ?? '',
      item.notes ?? '',
      ...codes,
    ].join(' '),
  );
  if (haystack.includes(normalizedQuery)) return true;
  if (!queryDigits) return false;
  return codes.some((code) => strippedNumericText(code) === queryDigits);
}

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
  onSelectItem,
}: {
  item: WarehouseSeparationListDetailItem;
  canManage: boolean;
  locked: boolean;
  busy: boolean;
  removingUnitId: string | null;
  onRemoveUnit: (item: WarehouseSeparationListDetailItem, unitId: string) => void;
  onSelectItem?: (item: WarehouseSeparationListDetailItem) => void;
}) {
  const laterRemoved = item.laterRemovedTotalQty > 0;
  const fulfilled = item.processedQuantity >= item.quantity;
  const isRemovedLine = item.actionType === 'REMOVED';
  const isCase =
    item.targetType === 'CASE_MODEL' || Boolean(item.caseModelId);
  const status =
    item.processedQuantity <= 0
      ? 'pending'
      : fulfilled
        ? 'done'
        : 'partial';
  const remainingQty = Math.max(0, item.quantity - item.processedQuantity);
  const canSelectForOutput =
    !isRemovedLine &&
    !locked &&
    canManage &&
    remainingQty > 0 &&
    Boolean(onSelectItem);

  return (
    <tr
      data-single-list-item={item.id}
      data-item-action={item.actionType}
      data-item-type={isCase ? 'CASE' : 'ITEM'}
      data-item-checked={item.isChecked ? 'true' : 'false'}
      data-item-processed={`${item.processedQuantity}/${item.quantity}`}
      data-item-red={laterRemoved ? 'true' : 'false'}
      data-item-later-removed-qty={item.laterRemovedTotalQty}
      data-item-status={status}
      className={cn(
        'align-middle transition-colors',
        laterRemoved
          ? 'bg-red-50/95'
          : fulfilled
            ? 'bg-emerald-50/35'
            : 'bg-white hover:bg-amber-50/25',
      )}
    >
      <td
        className={cn(
          'min-w-0 px-2 py-2 align-middle sm:px-3 sm:py-2',
          laterRemoved && 'border-l-2 border-l-red-500',
        )}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <p
            data-item-name="true"
            className={cn(
              'min-w-0 text-xs leading-snug font-semibold break-words sm:text-sm',
              laterRemoved ? 'text-red-950' : 'text-zinc-900',
            )}
          >
            {item.equipmentNameSnapshot}
          </p>
          {isRemovedLine ? (
            <span
              data-item-removed-badge="true"
              className="inline-flex shrink-0 items-center rounded-full border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[9px] leading-none font-semibold text-rose-800"
            >
              Devolver ao estoque
            </span>
          ) : null}
          {laterRemoved
            ? item.removedInLaterLists.map((entry) => (
                <span
                  key={entry.listId}
                  data-later-removed-badge="true"
                  className="inline-flex max-w-full items-center gap-1 rounded-full border border-red-300 bg-red-100 px-1.5 py-0.5 text-[9px] leading-none font-bold text-red-800"
                >
                  Retirado na {entry.listLabel} (-{entry.quantity} un.)
                </span>
              ))
            : null}
        </div>

        <div className="mt-0.5 flex min-w-0 flex-nowrap items-center gap-1.5 overflow-hidden text-[10px] leading-3 text-zinc-500">
          {isCase ? (
            <span
              data-item-type-badge="true"
              className="inline-flex h-4 shrink-0 items-center rounded-full border border-amber-300/80 bg-amber-50 px-1.5 text-[9px] leading-none font-bold text-amber-900"
            >
              Case
            </span>
          ) : null}
          {item.categoryName ? (
            <span
              data-item-category="true"
              title={item.categoryName}
              className="inline-flex min-w-0 shrink items-center rounded-full border border-zinc-200/80 bg-[#faf9f6] px-1.5 py-0.5 text-[9px] leading-none font-semibold text-zinc-600"
            >
              <span className="truncate">{item.categoryName}</span>
            </span>
          ) : null}
          {item.notes ? (
            <span
              data-item-observation="true"
              title={item.notes}
              className="min-w-0 flex-1 truncate text-[10px] leading-3 font-medium text-zinc-600"
            >
              {item.notes}
            </span>
          ) : null}
        </div>

        {item.separatedUnits.length > 0 ? (
          <div
            data-item-unit-codes="true"
            className="mt-1 flex min-w-0 flex-wrap items-center gap-1"
          >
            {item.separatedUnits.map((unit) => (
              <span
                key={unit.id}
                data-separated-unit-code={unit.unitCode}
                title={`${unit.unitName} · ${unit.processedByName ?? 'Armazém'}`}
                className={cn(
                  'inline-flex max-w-full items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[10px] leading-none font-bold',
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
            ))}
          </div>
        ) : null}
      </td>

      <td className="px-1 py-2 text-center align-middle sm:px-2 sm:py-2">
        <span
          data-item-needed={item.quantity}
          className="sv-stencil inline-block text-xs font-bold tabular-nums text-zinc-700 sm:text-sm"
        >
          {item.quantity}
        </span>
      </td>

      <td className="px-1 py-2 text-center align-middle sm:px-2 sm:py-2">
        {canSelectForOutput ? (
          <button
            type="button"
            onClick={() => onSelectItem?.(item)}
            title="Selecionar itens disponíveis para saída"
            aria-label={`Selecionar itens disponíveis para saída de ${item.equipmentNameSnapshot}`}
            data-item-separated={item.processedQuantity}
            data-item-sep-picker="true"
            className={cn(
              'sv-stencil inline-flex min-h-[36px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border px-1.5 py-0.5 text-xs leading-none font-bold tabular-nums transition-colors focus-visible:border-amber-400 focus-visible:ring-2 focus-visible:ring-amber-400/30 focus-visible:outline-none',
              item.processedQuantity <= 0
                ? 'border-zinc-200/80 bg-white text-zinc-600 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-900'
                : 'border-amber-300 bg-amber-50 text-amber-800 hover:border-amber-400 hover:bg-amber-100',
            )}
          >
            {item.processedQuantity}
          </button>
        ) : item.processedQuantity <= 0 ? (
          <span
            data-item-separated={item.processedQuantity}
            className="sv-stencil inline-block text-xs font-bold tabular-nums text-zinc-400 sm:text-sm"
          >
            0
          </span>
        ) : fulfilled ? (
          <span
            data-item-separated={item.processedQuantity}
            className="sv-stencil inline-flex items-center justify-center gap-0.5 rounded-full border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[11px] leading-none font-bold tabular-nums text-emerald-800 sm:text-xs"
          >
            <Check className="size-3 shrink-0" />
            {item.processedQuantity}
          </span>
        ) : (
          <span
            data-item-separated={item.processedQuantity}
            className="sv-stencil inline-flex items-center justify-center rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[11px] leading-none font-bold tabular-nums text-amber-800 sm:text-xs"
          >
            {item.processedQuantity}
          </span>
        )}
      </td>
    </tr>
  );
}

function SingleEquipmentListBlock({
  mode,
  items,
  totalQty,
  canManage,
  locked,
  busy,
  removingUnitId,
  onRemoveUnit,
  onSelectItem,
  lookupBar,
}: {
  mode: EquipmentListActionType;
  items: WarehouseSeparationListDetailItem[];
  totalQty: number;
  canManage: boolean;
  locked: boolean;
  busy: boolean;
  removingUnitId: string | null;
  onRemoveUnit: (item: WarehouseSeparationListDetailItem, unitId: string) => void;
  onSelectItem?: (item: WarehouseSeparationListDetailItem) => void;
  lookupBar: ReactNode;
}) {
  const isRemoved = mode === 'REMOVED';
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState({
    value: '',
    label: 'Todas as categorias',
  });

  const categoryOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items) {
      const value = itemCategoryFilterValue(item);
      if (value && item.categoryName) map.set(value, item.categoryName);
    }
    const options = [...map.entries()]
      .map(([value, label]) => ({ value, label }))
      .sort((left, right) =>
        left.label.localeCompare(right.label, 'pt-BR', {
          sensitivity: 'base',
        }),
      );
    if (
      categoryFilter.value &&
      !options.some((option) => option.value === categoryFilter.value)
    ) {
      options.push({
        value: categoryFilter.value,
        label: categoryFilter.label,
      });
    }
    return options;
  }, [items, categoryFilter]);

  const normalizedQuery = normalizeSingleListText(search);
  const queryDigits = strippedNumericText(search);
  const hasActiveFilter =
    normalizedQuery.length > 0 || categoryFilter.value.length > 0;
  const filteredItems = items.filter((item) => {
    if (
      categoryFilter.value &&
      itemCategoryFilterValue(item) !== categoryFilter.value
    ) {
      return false;
    }
    return itemMatchesFilters(item, normalizedQuery, queryDigits);
  });

  function clearFilters() {
    setSearch('');
    setCategoryFilter({ value: '', label: 'Todas as categorias' });
  }

  const Icon = isRemoved ? ArrowDownToLine : ArrowUpFromLine;

  return (
    <section
      data-single-list-block={isRemoved ? 'removed' : 'added'}
      className={cn(
        'min-w-0 space-y-3 rounded-3xl border p-3 sm:p-5',
        isRemoved
          ? 'border-rose-200/90 bg-rose-50/50'
          : 'border-emerald-200/90 bg-emerald-50/40',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          className={cn(
            'flex items-center gap-2 text-sm font-bold sm:text-base',
            isRemoved ? 'text-rose-950' : 'text-emerald-950',
          )}
        >
          <Icon
            className={cn(
              'size-4 shrink-0',
              isRemoved ? 'text-rose-600' : 'text-emerald-600',
            )}
          />
          {isRemoved
            ? 'Equipamentos retirados (Devolver ao estoque)'
            : 'Equipamentos adicionados (Separar para o evento)'}
        </h3>
        <span
          className={cn(
            'sv-stencil rounded-full border bg-white/70 px-2.5 py-0.5 text-[11px] font-bold',
            isRemoved
              ? 'border-rose-200 text-rose-900'
              : 'border-emerald-200 text-emerald-900',
          )}
        >
          {items.length} linha(s) · {totalQty} unidade(s)
        </span>
      </div>

      {lookupBar}

      <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_190px]">
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por nome, código ou observação..."
            aria-label={
              isRemoved
                ? 'Buscar itens retirados'
                : 'Buscar itens adicionados'
            }
            data-single-list-search={mode}
            autoComplete="off"
            className="h-11 rounded-xl bg-white pr-9 pl-9 md:h-9"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Limpar busca"
              data-single-list-search-clear={mode}
              className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
        <Select
          value={categoryFilter.value}
          onChange={(event) => {
            const value = event.target.value;
            const option = categoryOptions.find(
              (entry) => entry.value === value,
            );
            setCategoryFilter({
              value,
              label: option?.label ?? 'Todas as categorias',
            });
          }}
          aria-label={
            isRemoved
              ? 'Filtrar itens retirados por categoria'
              : 'Filtrar itens adicionados por categoria'
          }
          data-single-list-category={mode}
          className="h-11 rounded-xl bg-white md:h-9"
        >
          <option value="">Todas as categorias</option>
          {categoryOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </div>

      {hasActiveFilter ? (
        <div
          data-single-list-filter-feedback={mode}
          className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-2.5 py-1.5 text-[11px] leading-4 text-amber-950"
        >
          <span
            data-single-list-filter-summary={mode}
            data-visible-lines={filteredItems.length}
            data-total-lines={items.length}
          >
            {`Mostrando ${filteredItems.length} de ${items.length} linha(s)`}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-11 min-h-11 rounded-lg px-2 text-[11px] text-amber-900 hover:bg-amber-100 md:h-7 md:min-h-7"
            onClick={clearFilters}
            data-single-list-clear-filters={mode}
          >
            Limpar filtros
          </Button>
        </div>
      ) : null}

      <div className="min-w-0 overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-2xs">
        <table
          data-single-list-table={mode}
          className="w-full min-w-0 table-fixed border-collapse text-left"
        >
          <colgroup>
            <col />
            <col className="w-[44px] sm:w-[72px]" />
            <col className="w-[54px] sm:w-[88px]" />
          </colgroup>
          <thead>
            <tr className="border-b border-zinc-200/80 bg-[#faf9f6] text-[9px] font-bold tracking-wider text-zinc-500 uppercase">
              <th scope="col" className="px-2 py-1.5 text-left font-semibold sm:px-3">
                Item
              </th>
              <th scope="col" className="px-1 py-1.5 text-center font-semibold">
                <span className="sm:hidden">Prec.</span>
                <span className="hidden sm:inline">Precisa</span>
              </th>
              <th scope="col" className="px-1 py-1.5 text-center font-semibold">
                <span className="sm:hidden">Sep.</span>
                <span className="hidden sm:inline">Separados</span>
              </th>
            </tr>
          </thead>
          <tbody className="min-w-0 divide-y divide-zinc-100">
            {filteredItems.length === 0 ? (
              <tr>
                <td
                  colSpan={3}
                  data-single-list-filter-empty={mode}
                  className="px-3 py-6 text-center text-xs leading-5 text-zinc-500"
                >
                  Nenhum equipamento corresponde aos filtros aplicados.
                  <div className="mt-2 flex justify-center">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-xl"
                      onClick={clearFilters}
                      data-single-list-clear-filters-empty={mode}
                    >
                      Limpar filtros
                    </Button>
                  </div>
                </td>
              </tr>
            ) : (
              filteredItems.map((item) => (
                <SingleEquipmentListItemRow
                  key={item.id}
                  item={item}
                  canManage={canManage}
                  locked={locked}
                  busy={busy}
                  removingUnitId={removingUnitId}
                  onRemoveUnit={onRemoveUnit}
                  onSelectItem={
                    isRemoved ? undefined : onSelectItem
                  }
                />
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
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
      className="min-w-0 rounded-2xl border border-amber-200/80 bg-white/90 p-2 shadow-2xs sm:p-3"
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          onConfirm();
        }}
        className="flex min-w-0 flex-row items-center gap-1 sm:gap-2"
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
          placeholder="Digite o código"
          aria-label={
            isRemoved
              ? 'ID do item ou case para devolver'
              : 'ID do item ou case para separar'
          }
          data-unit-code-input={mode}
          autoComplete="off"
          disabled={disabled}
          className="min-h-11 min-w-0 flex-1 rounded-xl bg-white px-2 font-mono text-[11px] sm:px-3 sm:text-sm"
        />
        <Button
          type="submit"
          className="min-h-11 w-auto shrink-0 gap-1 rounded-xl px-1.5 text-xs font-bold sm:gap-1.5 sm:px-4 sm:text-sm"
          data-unit-confirm-button={mode}
          disabled={disabled || busy}
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <ScanLine className="size-4 shrink-0" />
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
  const [quantityDialogOpen, setQuantityDialogOpen] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState<EquipmentListActionType | null>(
    null,
  );
  const [pickerItemId, setPickerItemId] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const addedItems = detail.items.filter((item) => item.actionType === 'ADDED');
  const removedItems = detail.items.filter(
    (item) => item.actionType === 'REMOVED',
  );
  const pickerItem =
    pickerItemId === null
      ? null
      : (addedItems.find((item) => item.id === pickerItemId) ?? null);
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
      } else if (result.status === 'MODEL_QUANTITY') {
        setQuantityDialogOpen(true);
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
        <SingleEquipmentListBlock
          mode="REMOVED"
          items={removedItems}
          totalQty={detail.removedTotalQty}
          canManage={canManage}
          locked={locked}
          busy={removingUnitId !== null}
          removingUnitId={removingUnitId}
          onRemoveUnit={(target, unitId) =>
            void handleRemoveUnit(target, unitId)
          }
          lookupBar={renderLookupBar('REMOVED')}
        />
      ) : null}

      {addedItems.length > 0 ? (
        <SingleEquipmentListBlock
          mode="ADDED"
          items={addedItems}
          totalQty={detail.addedTotalQty}
          canManage={canManage}
          locked={locked}
          busy={removingUnitId !== null}
          removingUnitId={removingUnitId}
          onRemoveUnit={(target, unitId) =>
            void handleRemoveUnit(target, unitId)
          }
          onSelectItem={(target) => setPickerItemId(target.id)}
          lookupBar={renderLookupBar('ADDED')}
        />
      ) : null}

      <SeparationItemPickerDialog
        open={pickerItem !== null}
        onOpenChange={(open) => {
          if (!open) setPickerItemId(null);
        }}
        listId={detail.id}
        item={pickerItem}
        onConfirmed={async () => {
          await onRefresh();
          onNotice?.('Saída confirmada na separação.');
        }}
      />

      <SeparationQuantityDialog
        open={quantityDialogOpen && lookupResult?.status === 'MODEL_QUANTITY'}
        onOpenChange={(open) => {
          setQuantityDialogOpen(open);
          if (!open) setLookupResult(null);
        }}
        listId={detail.id}
        lookup={lookupResult}
        onConfirmed={async (_response, meta) => {
          setQuantityDialogOpen(false);
          setLookupResult(null);
          setCodes((current) => ({ ...current, [meta.mode]: '' }));
          await onRefresh();
          onNotice?.(
            meta.mode === 'ADDED'
              ? `${meta.quantity} un. de ${meta.name} (${meta.code}) confirmadas na separação.`
              : `${meta.quantity} un. de ${meta.name} (${meta.code}) devolvidas ao estoque.`,
          );
        }}
      />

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

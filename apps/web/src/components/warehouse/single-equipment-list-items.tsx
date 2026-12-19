import { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  Clock3,
  PackageCheck,
} from 'lucide-react';
import type {
  WarehouseSeparationListDetail,
  WarehouseSeparationListDetailItem,
} from '@portalone/shared';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

function SingleEquipmentListItemRow({
  item,
  canManage,
  locked,
  lockTitle,
  busy,
  onUpdateItem,
}: {
  item: WarehouseSeparationListDetailItem;
  canManage: boolean;
  locked: boolean;
  lockTitle?: string;
  busy: boolean;
  onUpdateItem: (
    itemId: string,
    input: { isChecked?: boolean; processedQuantity?: number },
  ) => Promise<void>;
}) {
  const [draft, setDraft] = useState(String(item.processedQuantity));

  useEffect(() => {
    setDraft(String(item.processedQuantity));
  }, [item.processedQuantity]);

  const disabled = locked || !canManage || busy;
  const disabledTitle = locked
    ? lockTitle
    : !canManage
      ? 'Você não tem permissão para conferir itens desta lista.'
      : undefined;
  const percent =
    item.quantity > 0
      ? Math.min(100, Math.round((item.processedQuantity / item.quantity) * 100))
      : 0;

  function commitValue(rawValue: string) {
    if (disabled) {
      setDraft(String(item.processedQuantity));
      return;
    }
    const parsed = Math.max(
      0,
      Math.min(item.quantity, Number.parseInt(rawValue, 10) || 0),
    );
    setDraft(String(parsed));
    if (parsed !== item.processedQuantity) {
      void onUpdateItem(item.id, { processedQuantity: parsed });
    }
  }

  return (
    <li
      data-single-list-item={item.id}
      data-item-action={item.actionType}
      data-item-checked={item.isChecked ? 'true' : 'false'}
      data-item-processed={`${item.processedQuantity}/${item.quantity}`}
      className="min-w-0 rounded-2xl border border-zinc-200/85 bg-white p-3 shadow-2xs sm:p-4"
    >
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="break-words text-sm font-bold text-zinc-900">
            {item.equipmentNameSnapshot}
          </p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500">
            <span>
              Quantidade:{' '}
              <strong className="sv-stencil text-zinc-800">
                {item.quantity}
              </strong>
            </span>
            <span>
              Processado:{' '}
              <strong className="sv-stencil text-zinc-800">
                {item.processedQuantity}/{item.quantity}
              </strong>
            </span>
            {item.processedAt ? (
              <span className="inline-flex items-center gap-1">
                <Clock3 className="size-3 text-amber-600" />
                {formatDateTime(item.processedAt)}
              </span>
            ) : null}
            {item.processedByName ? (
              <span className="truncate">{item.processedByName}</span>
            ) : null}
          </p>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200/80">
            <span
              className={cn(
                'block h-full rounded-full transition-[width]',
                item.isChecked && percent >= 100
                  ? 'bg-emerald-500'
                  : item.actionType === 'REMOVED'
                    ? 'bg-rose-500'
                    : 'bg-amber-500',
              )}
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <label
            htmlFor={`single-list-item-check-${item.id}`}
            className={cn(
              'inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-2.5 text-[11px] font-semibold transition-colors',
              item.isChecked
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-zinc-200 bg-[#faf9f6] text-zinc-700',
              disabled && 'cursor-not-allowed opacity-60',
            )}
          >
            <Checkbox
              id={`single-list-item-check-${item.id}`}
              checked={item.isChecked}
              disabled={disabled}
              title={disabledTitle}
              onCheckedChange={(checked) =>
                void onUpdateItem(item.id, { isChecked: checked === true })
              }
              aria-label={`Conferir ${item.equipmentNameSnapshot}`}
            />
            Conferido
          </label>

          <div className="inline-flex items-center rounded-xl border border-zinc-200 bg-[#faf9f6] p-0.5">
            <Input
              value={draft}
              onChange={(event) => {
                setDraft(
                  event.target.value.replace(/[^\d]/g, '').slice(0, 4),
                );
              }}
              onBlur={(event) => commitValue(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  (event.currentTarget as HTMLInputElement).blur();
                }
              }}
              inputMode="numeric"
              disabled={disabled}
              title={disabledTitle}
              className="h-9 w-14 border-0 bg-transparent px-1.5 text-center text-xs font-bold shadow-none focus-visible:ring-0"
              aria-label={`Quantidade processada de ${item.equipmentNameSnapshot}`}
              data-processed-input={item.id}
            />
            <span className="pr-1.5 text-[10px] font-semibold text-zinc-500">
              /{item.quantity}
            </span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-10 rounded-xl bg-white"
            disabled={disabled || item.isChecked}
            title={
              disabled && disabledTitle
                ? disabledTitle
                : 'Marcar 100% processado e conferido'
            }
            onClick={() => void onUpdateItem(item.id, { isChecked: true })}
          >
            {item.isChecked ? (
              <CheckCircle2 className="size-3.5 text-emerald-600" />
            ) : (
              <PackageCheck className="size-3.5 text-amber-600" />
            )}
            100%
          </Button>
        </div>
      </div>
    </li>
  );
}

export function SingleEquipmentListItems({
  detail,
  canManage,
  locked,
  lockTitle,
  busyItemId,
  onUpdateItem,
}: {
  detail: WarehouseSeparationListDetail;
  canManage: boolean;
  locked: boolean;
  lockTitle?: string;
  busyItemId?: string | null;
  onUpdateItem: (
    itemId: string,
    input: { isChecked?: boolean; processedQuantity?: number },
  ) => Promise<void>;
}) {
  const removedItems = detail.items.filter(
    (item) => item.actionType === 'REMOVED',
  );
  const addedItems = detail.items.filter(
    (item) => item.actionType === 'ADDED',
  );

  return (
    <div className="space-y-4" data-single-list-items="true">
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
              {removedItems.length} linha(s) · {detail.removedTotalQty}{' '}
              unidade(s)
            </span>
          </div>
          <ul className="space-y-2.5">
            {removedItems.map((item) => (
              <SingleEquipmentListItemRow
                key={item.id}
                item={item}
                canManage={canManage}
                locked={locked}
                lockTitle={lockTitle}
                busy={busyItemId === item.id}
                onUpdateItem={onUpdateItem}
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
          <ul className="space-y-2.5">
            {addedItems.map((item) => (
              <SingleEquipmentListItemRow
                key={item.id}
                item={item}
                canManage={canManage}
                locked={locked}
                lockTitle={lockTitle}
                busy={busyItemId === item.id}
                onUpdateItem={onUpdateItem}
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
    </div>
  );
}

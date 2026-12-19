import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Loader2,
  Lock,
  PackageCheck,
  PlayCircle,
  Printer,
  Truck,
} from 'lucide-react';
import {
  EQUIPMENT_LIST_STATUS_LABELS,
  type EquipmentList,
  type EquipmentListItem,
  type EquipmentListStatus,
} from '@portalone/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

const LIST_STATUS_STYLES: Record<EquipmentListStatus, string> = {
  EDITING: 'border-red-300 bg-red-50 text-red-950',
  SENT: 'border-sky-300 bg-sky-50 text-sky-900',
  IN_SEPARATION: 'border-violet-300 bg-violet-50 text-violet-900',
  COMPLETED: 'border-emerald-300 bg-emerald-50 text-emerald-900',
};

const SEPARATION_NOT_STARTED_TITLE =
  'Clique em Iniciar separação antes de separar os itens desta lista.';

function WarehouseChecklistItemRow({
  item,
  list,
  disabled,
  busy,
  renderActions,
  lockMessage,
  onUpdateItem,
}: {
  item: EquipmentListItem;
  list: EquipmentList;
  disabled: boolean;
  busy: boolean;
  renderActions: boolean;
  lockMessage?: string;
  onUpdateItem: (
    listId: string,
    itemId: string,
    input: { isChecked?: boolean; processedQuantity?: number },
  ) => Promise<void>;
}) {
  const [draft, setDraft] = useState(String(item.processedQuantity));

  useEffect(() => {
    setDraft(String(item.processedQuantity));
  }, [item.processedQuantity]);

  const itemBusy = busy;
  const isDisabled = disabled || itemBusy;
  const disabledTitle = disabled ? lockMessage : undefined;
  const actionKey = `${item.id}`;
  const percent =
    item.quantity > 0
      ? Math.min(100, Math.round((item.processedQuantity / item.quantity) * 100))
      : 0;

  function commitValue(rawValue: string) {
    if (isDisabled) {
      setDraft(String(item.processedQuantity));
      return;
    }
    const parsed = Math.max(
      0,
      Math.min(item.quantity, Number.parseInt(rawValue, 10) || 0),
    );
    setDraft(String(parsed));
    if (parsed !== item.processedQuantity) {
      void onUpdateItem(list.id, item.id, { processedQuantity: parsed });
    }
  }

  return (
    <li
      data-warehouse-equipment-item={item.id}
      data-item-action={item.actionType}
      data-item-checked={item.isChecked ? 'true' : 'false'}
      data-item-processed={`${item.processedQuantity}/${item.quantity}`}
      className="min-w-0 rounded-2xl border border-zinc-200/85 bg-white p-3 shadow-2xs"
    >
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="break-words text-sm font-bold text-zinc-900">
              {item.equipmentName}
            </span>
            {item.targetType === 'CASE_MODEL' ? (
              <Badge variant="outline" className="text-[9px]">
                Case
              </Badge>
            ) : null}
            {item.actionType === 'REMOVED' ? (
              <Badge variant="warning" className="text-[9px]">
                Retirar / devolver
              </Badge>
            ) : (
              <Badge variant="success" className="text-[9px]">
                Adicionar / separar
              </Badge>
            )}
          </p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-zinc-500">
            <span>
              Qtd.:{' '}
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
            {item.processedBy ? (
              <span className="truncate">{item.processedBy.name}</span>
            ) : null}
          </p>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200/80">
            <span
              className={cn(
                'block h-full rounded-full transition-[width]',
                item.isChecked && percent >= 100
                  ? 'bg-emerald-500'
                  : 'bg-amber-500',
              )}
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <label
            htmlFor={`warehouse-item-check-${item.id}`}
            className={cn(
              'inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-2.5 text-[11px] font-semibold transition-colors',
              item.isChecked
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-zinc-200 bg-[#faf9f6] text-zinc-700',
              (disabled || itemBusy) && 'cursor-not-allowed opacity-60',
            )}
          >
            <Checkbox
              id={`warehouse-item-check-${item.id}`}
              checked={item.isChecked}
              disabled={isDisabled}
              title={disabledTitle}
              onCheckedChange={(checked) =>
                void onUpdateItem(list.id, item.id, {
                  isChecked: checked === true,
                })
              }
              aria-label={`Conferir ${item.equipmentName}`}
            />
            Conferido
          </label>

          <div className="inline-flex items-center rounded-xl border border-zinc-200 bg-[#faf9f6] p-0.5">
            <Input
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value.replace(/[^\d]/g, '').slice(0, 4));
              }}
              onBlur={(event) => commitValue(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  (event.currentTarget as HTMLInputElement).blur();
                }
              }}
              inputMode="numeric"
              disabled={isDisabled}
              title={disabledTitle}
              className="h-9 w-14 border-0 bg-transparent px-1.5 text-center text-xs font-bold shadow-none focus-visible:ring-0"
              aria-label={`Quantidade processada de ${item.equipmentName}`}
              data-processed-input={actionKey}
            />
            <span className="pr-1.5 text-[10px] font-semibold text-zinc-500">
              /{item.quantity}
            </span>
          </div>

          {renderActions ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 rounded-xl bg-white"
              disabled={isDisabled || item.isChecked}
              title={
                disabled && lockMessage
                  ? lockMessage
                  : 'Marcar 100% processado e conferido'
              }
              onClick={() =>
                void onUpdateItem(list.id, item.id, { isChecked: true })
              }
            >
              {item.isChecked ? (
                <CheckCircle2 className="size-3.5 text-emerald-600" />
              ) : (
                <PackageCheck className="size-3.5 text-amber-600" />
              )}
              100%
            </Button>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export function WarehouseEquipmentListsOperations({
  lists,
  canManage,
  terminal,
  busy,
  eventLocked = false,
  lockMessage,
  focusListId = null,
  onStartSeparation,
  onUpdateItem,
  onPrint,
}: {
  lists: EquipmentList[];
  canManage: boolean;
  terminal: boolean;
  busy: string | null;
  eventLocked?: boolean;
  lockMessage?: string;
  focusListId?: string | null;
  onStartSeparation?: (list: EquipmentList) => void | Promise<void>;
  onUpdateItem: (
    listId: string,
    itemId: string,
    input: { isChecked?: boolean; processedQuantity?: number },
  ) => Promise<void>;
  onPrint: (list: EquipmentList) => void;
}) {
  const orderedLists = useMemo(
    () => [...lists].sort((left, right) => right.listNumber - left.listNumber),
    [lists],
  );
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (orderedLists.length === 0) return;
    setExpandedIds((current) => {
      let changed = false;
      const next = { ...current };
      for (const list of orderedLists) {
        const shouldExpand =
          list.status !== 'COMPLETED' || list.id === orderedLists[0]?.id;
        if (shouldExpand && next[list.id] === undefined) {
          next[list.id] = true;
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [orderedLists]);

  useEffect(() => {
    if (!focusListId) return;
    setExpandedIds((current) => ({ ...current, [focusListId]: true }));
    const timer = window.setTimeout(() => {
      document
        .getElementById(`warehouse-list-${focusListId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [focusListId, lists]);

  if (orderedLists.length === 0) {
    return (
      <section className="sv-surface space-y-2 rounded-3xl p-4 sm:p-5">
        <p className="sv-eyebrow">LISTAS DE EQUIPAMENTOS RECEBIDAS</p>
        <h2 className="text-base font-bold text-zinc-900 sm:text-lg">
          Separar e conferir listas versionadas
        </h2>
        <p className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] px-4 py-5 text-center text-xs text-zinc-500">
          Nenhuma lista versionada recebida da Logística para este evento.
        </p>
      </section>
    );
  }

  return (
    <section
      data-warehouse-equipment-lists="true"
      data-warehouse-event-locked={eventLocked ? 'true' : 'false'}
      className="sv-surface min-w-0 space-y-3.5 rounded-3xl p-4 sm:p-5"
    >
      <div className="min-w-0 space-y-1">
        <p className="sv-eyebrow flex items-center gap-1.5">
          <PackageCheck className="size-3.5 text-amber-600" />
          SEPARAÇÃO E CONFERÊNCIA DAS LISTAS VERSIONADAS
        </p>
        <h2 className="text-base font-bold text-zinc-900 sm:text-lg">
          Listas recebidas da Logística
        </h2>
        <p className="text-xs leading-5 text-zinc-500">
          Blocos <strong>Retirados (devolver)</strong> e{' '}
          <strong>Adicionados (separar)</strong> exigem conferência dupla:
          quantidade processada e item conferido. A lista só é concluída com
          100% dos itens.
        </p>
      </div>

      <div className="space-y-3">
        {orderedLists.map((list) => {
          const open =
            expandedIds[list.id] ??
            (list.status !== 'COMPLETED' || list.id === orderedLists[0]?.id);
          const addedItems = list.items.filter(
            (item) => item.actionType === 'ADDED',
          );
          const removedItems = list.items.filter(
            (item) => item.actionType === 'REMOVED',
          );
          const percent =
            list.totalQty > 0
              ? Math.min(
                  100,
                  Math.round((list.processedQty / list.totalQty) * 100),
                )
              : 0;
          const lockedEditing = list.status === 'EDITING';
          const pendingStart =
            list.status === 'SENT' && list.separationStartedAt === null;
          const listBusy = Boolean(busy);
          const rowLockMessage = lockedEditing
            ? 'Lista em edição pela Logística — aguardando reenvio'
            : eventLocked
              ? (lockMessage ?? 'Lista em edição pela Logística — separação bloqueada até o reenvio')
              : pendingStart
                ? SEPARATION_NOT_STARTED_TITLE
                : undefined;
          const controlsDisabled =
            !canManage ||
            terminal ||
            lockedEditing ||
            eventLocked ||
            pendingStart ||
            listBusy;
          const renderActions = canManage && !terminal;

          return (
            <article
              key={list.id}
              id={`warehouse-list-${list.id}`}
              data-warehouse-equipment-list={list.id}
              data-warehouse-list-status={list.status}
              data-warehouse-list-number={list.listNumber}
              data-warehouse-list-locked={
                lockedEditing || pendingStart ? 'true' : 'false'
              }
              className={cn(
                'min-w-0 scroll-mt-24 overflow-hidden rounded-2xl border shadow-xs',
                lockedEditing
                  ? 'border-red-300/90 bg-red-50/70'
                  : list.status === 'COMPLETED'
                    ? 'border-emerald-200/90 bg-white'
                    : list.status === 'SENT'
                      ? 'border-sky-300/80 bg-white'
                      : 'border-violet-300/80 bg-white',
              )}
            >
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-2 p-3.5 sm:p-4">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedIds((current) => ({
                      ...current,
                      [list.id]: !open,
                    }))
                  }
                  aria-expanded={open}
                  className="flex min-h-10 min-w-0 flex-1 items-start gap-2.5 text-left"
                >
                  <ChevronDown
                    className={cn(
                      'mt-0.5 size-4 shrink-0 text-zinc-500 transition-transform',
                      open && 'rotate-180 text-amber-600',
                    )}
                  />
                  <span className="min-w-0 flex-1 space-y-1.5">
                    <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
                        {list.listLabel}
                      </span>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold',
                          LIST_STATUS_STYLES[list.status],
                        )}
                      >
                        {list.status === 'COMPLETED' ? (
                          <CheckCircle2 className="size-3.5" />
                        ) : list.status === 'EDITING' ? (
                          <Lock className="size-3.5" />
                        ) : list.status === 'IN_SEPARATION' ? (
                          <PackageCheck className="size-3.5" />
                        ) : (
                          <Truck className="size-3.5" />
                        )}
                        {EQUIPMENT_LIST_STATUS_LABELS[list.status]}
                      </span>
                      {list.isDelta ? (
                        <Badge variant="outline" className="text-[10px]">
                          Delta
                        </Badge>
                      ) : null}
                    </span>
                    <span className="block break-words text-sm font-bold text-zinc-900">
                      {list.summaryText}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500">
                      <span className="sv-stencil font-semibold text-zinc-700">
                        {list.progressText}
                      </span>
                      {list.sentAt ? (
                        <span>Enviada {formatDateTime(list.sentAt)}</span>
                      ) : null}
                      {list.separationStartedAt ? (
                        <span>
                          Separação iniciada{' '}
                          {formatDateTime(list.separationStartedAt)}
                        </span>
                      ) : null}
                    </span>
                    <span className="block h-1.5 w-full max-w-md overflow-hidden rounded-full bg-zinc-200/80">
                      <span
                        className={cn(
                          'block h-full rounded-full transition-[width]',
                          percent >= 100
                            ? 'bg-emerald-500'
                            : list.status === 'EDITING'
                              ? 'bg-red-500'
                              : 'bg-amber-500',
                        )}
                        style={{ width: `${percent}%` }}
                      />
                    </span>
                  </span>
                </button>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {list.status === 'SENT' && onStartSeparation ? (
                    <Button
                      type="button"
                      size="sm"
                      className="min-h-10 rounded-full"
                      data-warehouse-list-start={list.id}
                      disabled={!canManage || terminal || listBusy}
                      title={
                        !canManage
                          ? 'Você não tem permissão para iniciar a separação.'
                          : undefined
                      }
                      onClick={() => void onStartSeparation(list)}
                    >
                      {busy === `list-start:${list.id}` ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <PlayCircle className="size-4" />
                      )}
                      Iniciar separação
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full bg-white"
                    onClick={() => onPrint(list)}
                  >
                    <Printer className="size-3.5" />
                    Imprimir lista
                  </Button>
                </div>
              </div>

              {open ? (
                <div className="space-y-3 border-t border-zinc-100 bg-[#faf9f6]/80 p-3.5 sm:p-4">
                  {lockedEditing ? (
                    <div
                      data-warehouse-list-locked="true"
                      className="flex items-start gap-2 rounded-2xl border border-red-300/90 bg-red-100/70 p-3 text-xs text-red-950"
                    >
                      <Lock className="mt-0.5 size-4 shrink-0 text-red-600" />
                      <p>
                        <strong>
                          Em edição pela Logística — aguardando reenvio
                        </strong>
                        . O Armazém não pode processar os itens enquanto a lista
                        estiver em edição; aguarde o reenvio da versão
                        consolidada.
                      </p>
                    </div>
                  ) : pendingStart ? (
                    <div
                      data-warehouse-list-start-pending="true"
                      className="flex items-start gap-2 rounded-2xl border border-sky-300/80 bg-sky-50 p-3 text-xs text-sky-950"
                    >
                      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-sky-700" />
                      <p>
                        <strong>
                          Clique em Iniciar separação antes de separar os itens
                          desta lista.
                        </strong>{' '}
                        A conferência e a quantidade processada ficam liberadas
                        somente após o início da separação no Armazém.
                      </p>
                    </div>
                  ) : null}

                  {removedItems.length > 0 ? (
                    <div className="space-y-2">
                      <p className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-rose-900">
                        <ArrowDownToLine className="size-3.5" />
                        Equipamentos retirados (devolver) —{' '}
                        {removedItems.length} linha(s) · {list.removedTotalQty}{' '}
                        unidade(s)
                      </p>
                      <ul className="space-y-2">
                        {removedItems.map((item) => (
                          <WarehouseChecklistItemRow
                            key={item.id}
                            item={item}
                            list={list}
                            disabled={controlsDisabled || listBusy}
                            busy={listBusy}
                            renderActions={renderActions}
                            lockMessage={rowLockMessage}
                            onUpdateItem={onUpdateItem}
                          />
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {addedItems.length > 0 ? (
                    <div className="space-y-2">
                      <p className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-emerald-900">
                        <ArrowUpFromLine className="size-3.5" />
                        Equipamentos adicionados (separar) —{' '}
                        {addedItems.length} linha(s) · {list.addedTotalQty}{' '}
                        unidade(s)
                      </p>
                      <ul className="space-y-2">
                        {addedItems.map((item) => (
                          <WarehouseChecklistItemRow
                            key={item.id}
                            item={item}
                            list={list}
                            disabled={controlsDisabled || listBusy}
                            busy={listBusy}
                            renderActions={renderActions}
                            lockMessage={rowLockMessage}
                            onUpdateItem={onUpdateItem}
                          />
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {list.items.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-zinc-200 bg-white px-3 py-4 text-center text-xs text-zinc-500">
                      Nenhum item nesta lista.
                    </p>
                  ) : null}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}

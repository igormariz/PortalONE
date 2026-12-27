import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Edit3,
  FileText,
  History,
  Layers,
  Loader2,
  Lock,
  PackageCheck,
  Printer,
  RefreshCw,
  Send,
  Truck,
} from 'lucide-react';
import {
  EQUIPMENT_LIST_STATUS_LABELS,
  formatEquipmentListLabel,
  type EquipmentDeltaItem,
  type EquipmentList,
  type EquipmentListsResponse,
  type EquipmentListStatus,
} from '@portalone/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

const LIST_STATUS_STYLES: Record<EquipmentListStatus, string> = {
  EDITING: 'border-amber-300 bg-amber-50 text-amber-950',
  SENT: 'border-sky-300 bg-sky-50 text-sky-900',
  IN_SEPARATION: 'border-violet-300 bg-violet-50 text-violet-900',
  COMPLETED: 'border-emerald-300 bg-emerald-50 text-emerald-900',
};

function ListStatusBadge({ status }: { status: EquipmentListStatus }) {
  return (
    <span
      data-list-status={status}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold',
        LIST_STATUS_STYLES[status],
      )}
    >
      {status === 'COMPLETED' ? (
        <CheckCircle2 className="size-3.5" />
      ) : status === 'EDITING' ? (
        <Edit3 className="size-3.5" />
      ) : status === 'IN_SEPARATION' ? (
        <PackageCheck className="size-3.5" />
      ) : (
        <Truck className="size-3.5" />
      )}
      {EQUIPMENT_LIST_STATUS_LABELS[status]}
    </span>
  );
}

function DeltaItemsList({
  title,
  items,
  tone,
  emptyLabel,
}: {
  title: string;
  items: EquipmentDeltaItem[];
  tone: 'added' | 'removed';
  emptyLabel: string;
}) {
  return (
    <div
      data-delta-tone={tone}
      className={cn(
        'min-w-0 rounded-2xl border p-3',
        tone === 'added'
          ? 'border-emerald-200/90 bg-emerald-50/50'
          : 'border-rose-200/90 bg-rose-50/50',
      )}
    >
      <p
        className={cn(
          'flex items-center gap-1.5 text-xs font-bold',
          tone === 'added' ? 'text-emerald-900' : 'text-rose-900',
        )}
      >
        {tone === 'added' ? (
          <ArrowUpFromLine className="size-3.5" />
        ) : (
          <ArrowDownToLine className="size-3.5" />
        )}
        {title}
      </p>
      {items.length === 0 ? (
        <p className="mt-1.5 text-[11px] text-zinc-500">{emptyLabel}</p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {items.map((item) => (
            <li
              key={`${item.targetType}-${item.equipmentId ?? item.caseModelId}`}
              className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-white/85 px-2.5 py-1.5 text-xs"
            >
              <span className="min-w-0 flex-1 truncate font-medium text-zinc-800">
                {item.equipmentName}
                {item.targetType === 'CASE_MODEL' ? (
                  <Badge variant="outline" className="ml-1.5 text-[9px]">
                    Case
                  </Badge>
                ) : null}
              </span>
              <span
                className={cn(
                  'sv-stencil shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold',
                  tone === 'added'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800',
                )}
              >
                {tone === 'added' ? '+' : '−'}
                {item.quantity}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ListCard({
  list,
  expanded,
  onToggle,
  canManage,
  terminal,
  busy,
  onReopen,
  onPrint,
}: {
  list: EquipmentList;
  expanded: boolean;
  onToggle: () => void;
  canManage: boolean;
  terminal: boolean;
  busy: string | null;
  onReopen: (listId: string) => Promise<void>;
  onPrint: (list: EquipmentList) => void;
}) {
  const addedItems = list.items.filter((item) => item.actionType === 'ADDED');
  const removedItems = list.items.filter(
    (item) => item.actionType === 'REMOVED',
  );
  const percent =
    list.totalQty > 0
      ? Math.min(100, Math.round((list.processedQty / list.totalQty) * 100))
      : 0;
  const canReopen =
    canManage &&
    !terminal &&
    list.status === 'SENT' &&
    list.separationStartedAt === null;

  return (
    <article
      data-equipment-list-id={list.id}
      data-equipment-list-number={list.listNumber}
      data-equipment-list-status={list.status}
      className={cn(
        'min-w-0 overflow-hidden rounded-2xl border bg-white shadow-xs transition-colors',
        list.status === 'EDITING'
          ? 'border-amber-300/90'
          : list.status === 'SENT'
            ? 'border-sky-300/80'
            : list.status === 'IN_SEPARATION'
              ? 'border-violet-300/80'
              : 'border-zinc-200/85',
      )}
    >
      <div className="flex min-w-0 flex-col gap-2 p-3.5 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:p-4">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className="flex min-h-10 min-w-0 flex-1 items-start gap-2.5 text-left"
        >
          <ChevronDown
            className={cn(
              'mt-0.5 size-4 shrink-0 text-zinc-500 transition-transform',
              expanded && 'rotate-180 text-amber-600',
            )}
          />
          <span className="min-w-0 flex-1 space-y-1.5">
            <span className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
                {list.listLabel}
              </span>
              <ListStatusBadge status={list.status} />
              {list.isDelta ? (
                <Badge variant="outline" className="text-[10px]">
                  Delta
                </Badge>
              ) : null}
            </span>
            <span className="block break-words text-sm font-bold text-zinc-900">
              {list.summaryText}
            </span>
            <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500">
              <span className="sv-stencil font-semibold text-zinc-700">
                {list.progressText}
              </span>
              <span>
                {list.items.length} item(ns) · Enviada{' '}
                {formatDateTime(list.sentAt)}
              </span>
            </span>
            <span className="block h-1.5 w-full max-w-md overflow-hidden rounded-full bg-zinc-200/80">
              <span
                className={cn(
                  'block h-full rounded-full transition-[width]',
                  percent >= 100
                    ? 'bg-emerald-500'
                    : list.status === 'EDITING'
                      ? 'bg-amber-400'
                      : 'bg-amber-500',
                )}
                style={{ width: `${percent}%` }}
              />
            </span>
          </span>
        </button>

        <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:shrink-0">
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
          {canReopen ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-full border-amber-300 bg-amber-50/70 text-amber-950 hover:bg-amber-100"
              onClick={() => void onReopen(list.id)}
              disabled={busy === `reopen:${list.id}`}
            >
              {busy === `reopen:${list.id}` ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Edit3 className="size-3.5" />
              )}
              Editar lista
            </Button>
          ) : null}
        </div>
      </div>

      {expanded ? (
        <div className="space-y-3 border-t border-zinc-100 bg-[#faf9f6]/80 p-3.5 sm:p-4">
          <div className="grid gap-2 text-[11px] text-zinc-600 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-zinc-200/80 bg-white px-2.5 py-2">
              <p className="font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                Enviada
              </p>
              <p className="mt-0.5 font-medium text-zinc-800">
                {formatDateTime(list.sentAt)}
              </p>
              <p className="truncate text-zinc-500">
                {list.sentBy?.name ?? 'Sem responsável'}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200/80 bg-white px-2.5 py-2">
              <p className="font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                Edição iniciada
              </p>
              <p className="mt-0.5 font-medium text-zinc-800">
                {formatDateTime(list.editingStartedAt)}
              </p>
              <p className="truncate text-zinc-500">
                {list.editingStartedBy?.name ?? 'Não reaberta'}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200/80 bg-white px-2.5 py-2">
              <p className="font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                Separação iniciada
              </p>
              <p className="mt-0.5 font-medium text-zinc-800">
                {formatDateTime(list.separationStartedAt)}
              </p>
              <p className="truncate text-zinc-500">
                {list.separationStartedBy?.name ?? 'Aguardando Armazém'}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200/80 bg-white px-2.5 py-2">
              <p className="font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                Separação concluída
              </p>
              <p className="mt-0.5 font-medium text-zinc-800">
                {formatDateTime(list.separationCompletedAt)}
              </p>
              <p className="truncate text-zinc-500">
                {list.separationCompletedBy?.name ?? 'Em andamento'}
              </p>
            </div>
          </div>

          <div className="grid gap-2.5 lg:grid-cols-2">
            {removedItems.length > 0 ? (
              <div className="min-w-0 space-y-1.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-rose-800">
                  <ArrowDownToLine className="size-3.5" />
                  Retirados ({removedItems.length} linha(s) ·{' '}
                  {list.removedTotalQty} un.)
                </p>
                <ul className="space-y-1.5">
                  {removedItems.map((item) => (
                    <li
                      key={item.id}
                      className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-rose-200/80 bg-white px-2.5 py-2 text-xs"
                    >
                      <span className="min-w-0 flex-1 truncate font-medium text-zinc-800">
                        {item.equipmentName}
                        {item.targetType === 'CASE_MODEL' ? (
                          <Badge variant="outline" className="ml-1.5 text-[9px]">
                            Case
                          </Badge>
                        ) : null}
                      </span>
                      <span className="sv-stencil shrink-0 text-[11px] font-bold text-rose-800">
                        {item.processedQuantity}/{item.quantity}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {addedItems.length > 0 ? (
              <div className="min-w-0 space-y-1.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                  <ArrowUpFromLine className="size-3.5" />
                  Adicionados ({addedItems.length} linha(s) ·{' '}
                  {list.addedTotalQty} un.)
                </p>
                <ul className="space-y-1.5">
                  {addedItems.map((item) => (
                    <li
                      key={item.id}
                      className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-white px-2.5 py-2 text-xs"
                    >
                      <span className="min-w-0 flex-1 truncate font-medium text-zinc-800">
                        {item.equipmentName}
                        {item.targetType === 'CASE_MODEL' ? (
                          <Badge variant="outline" className="ml-1.5 text-[9px]">
                            Case
                          </Badge>
                        ) : null}
                      </span>
                      <span className="sv-stencil shrink-0 text-[11px] font-bold text-emerald-800">
                        {item.processedQuantity}/{item.quantity}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          {list.items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-200 bg-white px-3 py-4 text-center text-xs text-zinc-500">
              Nenhum item nesta lista.
            </p>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export function EquipmentListsPanel({
  data,
  loading,
  canManage,
  terminal,
  windowDefined,
  demandsCount,
  busy,
  onSend,
  onReopen,
  onPrint,
  onRefresh,
}: {
  data: EquipmentListsResponse | null;
  loading: boolean;
  canManage: boolean;
  terminal: boolean;
  windowDefined: boolean;
  demandsCount: number;
  busy: string | null;
  onSend: () => Promise<void>;
  onReopen: (listId: string) => Promise<void>;
  onPrint: (list: EquipmentList) => void;
  onRefresh: () => void;
}) {
  const lists = data?.lists ?? [];
  const pendingDelta = data?.pendingDelta ?? null;
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (lists.length === 0) return;
    const latest = lists[lists.length - 1];
    if (!latest) return;
    setExpandedIds((current) => {
      if (current[latest.id] !== undefined) return current;
      return { ...current, [latest.id]: true };
    });
  }, [lists]);

  const editingList = useMemo(
    () => lists.find((list) => list.status === 'EDITING') ?? null,
    [lists],
  );
  const blockingSentList = useMemo(
    () =>
      lists.find(
        (list) => list.status === 'SENT' && list.separationStartedAt === null,
      ) ?? null,
    [lists],
  );
  const latestList = lists.length > 0 ? lists[lists.length - 1] : null;
  const nextListLabel = formatEquipmentListLabel(
    pendingDelta?.nextListNumber ??
      (lists.length > 0
        ? Math.max(...lists.map((list) => list.listNumber)) + 1
        : 1),
  );
  const orderedLists = useMemo(
    () => [...lists].sort((left, right) => right.listNumber - left.listNumber),
    [lists],
  );

  const canSend = canManage && !terminal && windowDefined;
  const showDeltaPreview =
    Boolean(pendingDelta?.hasChanges) &&
    (editingList !== null || (!blockingSentList && lists.length > 0));

  return (
    <section
      data-equipment-lists-panel="true"
      className="sv-surface min-w-0 space-y-4 rounded-3xl p-4 sm:p-5"
    >
      <div className="flex min-w-0 flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="sv-eyebrow flex items-center gap-1.5">
            <Layers className="size-3.5 text-amber-600" />
            LISTAS VERSIONADAS DE EQUIPAMENTOS
          </p>
          <h2 className="text-base font-bold text-zinc-900 sm:text-lg">
            Envio e histórico ao Armazém
          </h2>
          <p className="max-w-2xl text-xs leading-5 text-zinc-500">
            Cada envio gera uma versão numerada. Alterações após o envio
            inicial viram uma lista delta com itens adicionados e retirados.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full bg-white"
            onClick={onRefresh}
            disabled={loading}
          >
            <RefreshCw
              className={cn('size-3.5', loading && 'animate-spin')}
            />
            Atualizar
          </Button>

          {canManage && !terminal && editingList ? (
            <Button
              type="button"
              size="sm"
              className="rounded-full"
              onClick={() => void onSend()}
              disabled={Boolean(busy) || !canSend}
              data-send-equipment-list="true"
            >
              {busy === 'send-equipment-list' ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Send className="size-3.5" />
              )}
              Reenviar {editingList.listLabel} ao armazém
            </Button>
          ) : null}

          {canManage && !terminal && !editingList && blockingSentList ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-full border-amber-300 bg-amber-50/70 text-amber-950 hover:bg-amber-100"
              onClick={() => void onReopen(blockingSentList.id)}
              disabled={Boolean(busy)}
              data-reopen-equipment-list="true"
            >
              {busy === `reopen:${blockingSentList.id}` ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Edit3 className="size-3.5" />
              )}
              Editar lista
            </Button>
          ) : null}

          {canManage &&
          !terminal &&
          !editingList &&
          !blockingSentList &&
          lists.length === 0 ? (
            <Button
              type="button"
              size="sm"
              className="rounded-full"
              onClick={() => void onSend()}
              disabled={
                Boolean(busy) || !windowDefined || demandsCount === 0
              }
              title={
                !windowDefined
                  ? 'Defina a janela logística antes de enviar.'
                  : demandsCount === 0
                    ? 'Adicione ao menos uma demanda antes de enviar.'
                    : undefined
              }
              data-send-equipment-list="true"
            >
              {busy === 'send-equipment-list' ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Send className="size-3.5" />
              )}
              Enviar Lista 01 ao armazém
            </Button>
          ) : null}

          {canManage &&
          !terminal &&
          !editingList &&
          !blockingSentList &&
          lists.length > 0 &&
          pendingDelta?.hasChanges ? (
            <Button
              type="button"
              size="sm"
              className="rounded-full"
              onClick={() => void onSend()}
              disabled={Boolean(busy) || !windowDefined}
              data-send-equipment-list="true"
            >
              {busy === 'send-equipment-list' ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Send className="size-3.5" />
              )}
              Enviar {nextListLabel} ao armazém
            </Button>
          ) : null}
        </div>
      </div>

      {!windowDefined ? (
        <div className="flex items-start gap-2 rounded-2xl border border-amber-300/80 bg-amber-50 p-3 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <p>
            A janela logística (saída e retorno do armazém) precisa ser
            definida antes do envio da lista.
          </p>
        </div>
      ) : null}

      {editingList ? (
        <div className="flex flex-wrap items-start justify-between gap-2 rounded-2xl border border-amber-300/80 bg-amber-50 p-3 text-xs text-amber-950">
          <p className="flex min-w-0 flex-1 items-start gap-2">
            <Edit3 className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <span>
              A <strong>{editingList.listLabel}</strong> está em edição. Altere
              as Demandas Planejadas e clique em{' '}
              <strong>Reenviar {editingList.listLabel} ao armazém</strong> para
              consolidar as mudanças.
            </span>
          </p>
        </div>
      ) : blockingSentList ? (
        <div className="flex flex-wrap items-start justify-between gap-2 rounded-2xl border border-sky-200/90 bg-sky-50/70 p-3 text-xs text-sky-950">
          <p className="flex min-w-0 flex-1 items-start gap-2">
            <Lock className="mt-0.5 size-4 shrink-0 text-sky-600" />
            <span>
              As Demandas Planejadas estão bloqueadas enquanto a{' '}
              <strong>{blockingSentList.listLabel}</strong> aguarda o início
              da separação no Armazém. Use <strong>Editar lista</strong> para
              reabrir ou aguarde o Armazém iniciar a separação para gerar um
              delta.
            </span>
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-full border-amber-300 bg-white text-amber-950 hover:bg-amber-50"
            onClick={() => void onReopen(blockingSentList.id)}
            disabled={Boolean(busy) || !canManage || terminal}
          >
            <Edit3 className="size-3.5" />
            Editar lista
          </Button>
        </div>
      ) : null}

      {showDeltaPreview && pendingDelta ? (
        <div
          data-pending-delta="true"
          className="space-y-2.5 rounded-2xl border border-amber-200/90 bg-white/75 p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-bold text-zinc-900">
              <History className="size-3.5 text-amber-600" />
              {editingList
                ? `Alterações que serão reenviadas na ${editingList.listLabel}`
                : `Alterações pendentes para a ${nextListLabel}`}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
              <span className="sv-stencil rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">
                +{pendingDelta.addedTotalQty} adicionado(s)
              </span>
              <span className="sv-stencil rounded-full bg-rose-100 px-2 py-0.5 text-rose-800">
                −{pendingDelta.removedTotalQty} retirado(s)
              </span>
            </div>
          </div>
          <div className="grid gap-2.5 md:grid-cols-2">
            <DeltaItemsList
              title="Equipamentos retirados"
              items={pendingDelta.removedItems}
              tone="removed"
              emptyLabel="Nenhum equipamento retirado."
            />
            <DeltaItemsList
              title="Equipamentos adicionados"
              items={pendingDelta.addedItems}
              tone="added"
              emptyLabel="Nenhum equipamento adicionado."
            />
          </div>
        </div>
      ) : null}

      {loading && lists.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] py-8 text-xs text-zinc-500">
          <Loader2 className="size-4 animate-spin text-amber-600" />
          Carregando listas versionadas...
        </div>
      ) : lists.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] px-4 py-6 text-center">
          <FileText className="mx-auto size-6 text-amber-500" />
          <p className="mt-2 text-sm font-semibold text-zinc-900">
            Nenhuma lista enviada ao Armazém
          </p>
          <p className="mx-auto mt-1 max-w-lg text-xs leading-5 text-zinc-500">
            Monte as Demandas Planejadas e envie a Lista 01 para iniciar a
            separação física no Armazém.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5" data-equipment-lists-history="true">
          {orderedLists.map((list) => (
            <ListCard
              key={list.id}
              list={list}
              expanded={Boolean(expandedIds[list.id])}
              onToggle={() =>
                setExpandedIds((current) => ({
                  ...current,
                  [list.id]: !current[list.id],
                }))
              }
              canManage={canManage}
              terminal={terminal}
              busy={busy}
              onReopen={onReopen}
              onPrint={onPrint}
            />
          ))}
        </div>
      )}

      {!canManage && latestList ? (
        <p className="flex items-center gap-1.5 text-[11px] text-zinc-500">
          <Clock3 className="size-3.5 text-amber-600" />
          Última lista: <strong>{latestList.listLabel}</strong> ·{' '}
          {EQUIPMENT_LIST_STATUS_LABELS[latestList.status]} ·{' '}
          {latestList.progressText}
        </p>
      ) : null}
    </section>
  );
}

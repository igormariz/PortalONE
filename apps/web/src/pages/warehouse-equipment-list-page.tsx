import { useCallback, useEffect, useState } from 'react';
import type { EquipmentListStatus, WarehouseSeparationListDetail } from '@portalone/shared';
import {
  Loader2,
  Lock,
  PackageCheck,
  PlayCircle,
  Printer,
  X,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { usePermission } from '@/auth/use-permission';
import {
  EventEquipmentListPrintView,
  type EventEquipmentListPrintList,
} from '@/components/events/event-equipment-list-print-view';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SingleEquipmentListItems } from '@/components/warehouse/single-equipment-list-items';
import { formatDateShort, formatDateTime, getErrorMessage } from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  getWarehouseSeparationListDetail,
  startWarehouseEquipmentListSeparation,
  updateWarehouseEquipmentListItem,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

const SINGLE_LIST_STATUS_LABELS: Record<EquipmentListStatus, string> = {
  EDITING: 'Em edição pela Logística',
  SENT: 'Aguardando início',
  IN_SEPARATION: 'Em separação',
  COMPLETED: 'Separada',
};

const SINGLE_LIST_STATUS_STYLES: Record<EquipmentListStatus, string> = {
  EDITING: 'border-red-300 bg-red-50 text-red-950',
  SENT: 'border-sky-300 bg-sky-50 text-sky-950',
  IN_SEPARATION: 'border-violet-300 bg-violet-50 text-violet-950',
  COMPLETED: 'border-emerald-300 bg-emerald-50 text-emerald-950',
};

function toPrintList(
  detail: WarehouseSeparationListDetail,
): EventEquipmentListPrintList {
  return {
    id: detail.id,
    listLabel: detail.listLabel,
    status: detail.status,
    isDelta: detail.isDelta,
    summaryText: detail.listSummary,
    progressText: `${detail.checkedItemsCount} / ${detail.totalItemsCount} itens concluídos`,
    sentAt: detail.sentAt,
    sentBy: detail.sentByName ? { name: detail.sentByName } : null,
    separationStartedAt: detail.separationStartedAt,
    separationStartedBy: detail.separationStartedByName
      ? { name: detail.separationStartedByName }
      : null,
    separationCompletedAt: detail.separationCompletedAt,
    separationCompletedBy: detail.separationCompletedByName
      ? { name: detail.separationCompletedByName }
      : null,
    addedTotalQty: detail.addedTotalQty,
    removedTotalQty: detail.removedTotalQty,
    items: detail.items.map((item) => ({
      id: item.id,
      actionType: item.actionType,
      equipmentName: item.equipmentNameSnapshot,
      targetType: null,
      quantity: item.quantity,
      processedQuantity: item.processedQuantity,
      isChecked: item.isChecked,
      processedAt: item.processedAt,
      processedBy: item.processedByName
        ? { name: item.processedByName }
        : null,
    })),
  };
}

export function WarehouseEquipmentListPage() {
  const { listId } = useParams<{ listId: string }>();
  const canManage = usePermission('equipment:manage');
  const [detail, setDetail] = useState<WarehouseSeparationListDetail | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [printList, setPrintList] = useState<EventEquipmentListPrintList | null>(
    null,
  );

  const load = useCallback(async (silent = false) => {
    if (!listId) return;
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const result = await getWarehouseSeparationListDetail(listId);
      setDetail(result);
    } catch (caught) {
      if (!silent) {
        setError(getErrorMessage(caught));
        setDetail(null);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [listId]);

  useEffect(() => {
    void load();
  }, [load]);

  useRealtimeSubscription({
    domains: ['equipment_lists'],
    eventId: detail?.eventId ?? null,
    debounceMs: 150,
    onEvent: () => {
      void load(true);
    },
  });

  async function handleStartSeparation() {
    if (!listId || busyAction) return;
    setBusyAction('start');
    setError(null);
    setNotice(null);
    try {
      await startWarehouseEquipmentListSeparation(listId);
      await load();
      setNotice(
        `Separação da ${detail?.listLabel ?? 'lista'} iniciada no Armazém.`,
      );
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleUpdateItem(
    itemId: string,
    input: { isChecked?: boolean; processedQuantity?: number },
  ) {
    if (!listId || busyItemId) return;
    setBusyItemId(itemId);
    setError(null);
    try {
      await updateWarehouseEquipmentListItem(listId, itemId, input);
      await load();
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusyItemId(null);
    }
  }

  function handlePrint() {
    if (!detail) return;
    setPrintList(toPrintList(detail));
    window.setTimeout(() => window.print(), 150);
  }

  if (loading && !detail) {
    return (
      <div className="min-w-0 space-y-4 pb-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button asChild variant="outline" size="sm" className="rounded-full">
            <Link to="/armazem?tab=expedicao">← Voltar para Expedição</Link>
          </Button>
        </div>
        <div className="sv-surface flex min-h-[50vh] items-center justify-center rounded-3xl p-6">
          <div className="text-center">
            <Loader2 className="mx-auto size-7 animate-spin text-amber-600" />
            <p className="mt-2 text-sm text-zinc-500">
              Carregando lista de separação...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="min-w-0 space-y-4 pb-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button asChild variant="outline" size="sm" className="rounded-full">
            <Link to="/armazem?tab=expedicao">← Voltar para Expedição</Link>
          </Button>
        </div>
        <div className="rounded-3xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error ?? 'Lista de equipamentos não encontrada.'}
        </div>
      </div>
    );
  }

  const locked =
    detail.status === 'EDITING' || detail.status === 'SENT';
  const lockTitle =
    detail.status === 'EDITING'
      ? 'Lista em edição pela Logística — separação bloqueada até o reenvio'
      : detail.status === 'SENT'
        ? 'Clique em Iniciar separação antes de separar os itens desta lista.'
        : undefined;
  const progressPercent =
    detail.totalItemsCount > 0
      ? Math.min(
          100,
          Math.round(
            (detail.checkedItemsCount / detail.totalItemsCount) * 100,
          ),
        )
      : 0;

  return (
    <div
      className="min-w-0 space-y-5 pb-8"
      data-single-list-page="true"
      data-single-list-id={detail.id}
    >
      <div className="sv-no-print flex flex-wrap items-center justify-between gap-2">
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link to="/armazem?tab=expedicao" data-single-list-back="true">
            ← Voltar para Expedição
          </Link>
        </Button>
        <Button
          type="button"
          size="sm"
          className="rounded-full"
          onClick={handlePrint}
          data-single-list-print="true"
        >
          <Printer className="size-4" />
          Imprimir lista
        </Button>
      </div>

      {notice ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-sm text-emerald-900">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded-md p-1 text-emerald-700 hover:bg-emerald-100"
            aria-label="Fechar aviso"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="rounded-md p-1 text-rose-700 hover:bg-rose-100"
            aria-label="Fechar erro"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      <section
        data-single-list-header="true"
        className="sv-surface sv-spotlight-cone min-w-0 space-y-4 rounded-3xl p-4 sm:p-6"
      >
        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-1.5">
            <p className="sv-eyebrow flex items-center gap-1.5">
              <PackageCheck className="size-3.5 text-amber-600" />
              LISTA DE SEPARAÇÃO DO ARMAZÉM
            </p>
            <h1
              data-single-list-title="true"
              className="break-words text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl"
            >
              {detail.listSummary}
            </h1>
            <p className="text-xs text-zinc-500">
              {detail.eventCode} · {detail.eventName}
            </p>
          </div>
          <Badge
            variant="outline"
            data-single-list-status-badge={detail.status}
            className={cn(
              'w-fit shrink-0 gap-1.5 px-3 py-1 text-xs font-bold',
              SINGLE_LIST_STATUS_STYLES[detail.status],
            )}
          >
            {SINGLE_LIST_STATUS_LABELS[detail.status]}
          </Badge>
        </div>

        <dl className="grid min-w-0 gap-2.5 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div className="min-w-0" data-single-list-field="event-code">
            <dt className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              ID do evento
            </dt>
            <dd className="sv-stencil mt-0.5 truncate text-xs font-bold text-zinc-900">
              {detail.eventCode}
            </dd>
          </div>
          <div className="min-w-0" data-single-list-field="event-date">
            <dt className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Data do evento
            </dt>
            <dd className="sv-stencil mt-0.5 truncate text-xs font-semibold text-zinc-900">
              {formatDateShort(detail.eventDate)}
            </dd>
          </div>
          <div className="min-w-0" data-single-list-field="coordinator">
            <dt className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Coordenador
            </dt>
            <dd
              className="mt-0.5 truncate text-xs font-medium text-zinc-900"
              title={detail.coordinatorName ?? undefined}
            >
              {detail.coordinatorName ?? '—'}
            </dd>
          </div>
          <div className="min-w-0" data-single-list-field="producer">
            <dt className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Produtor
            </dt>
            <dd
              className="mt-0.5 truncate text-xs font-medium text-zinc-900"
              title={detail.producerName ?? undefined}
            >
              {detail.producerName ?? '—'}
            </dd>
          </div>
          <div className="min-w-0" data-single-list-field="event-line">
            <dt className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Linha do evento
            </dt>
            <dd className="mt-0.5 truncate text-xs font-medium text-zinc-900">
              {detail.eventLineName ?? '—'}
            </dd>
          </div>
          {detail.venueName ? (
            <div className="min-w-0" data-single-list-field="venue">
              <dt className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
                Local
              </dt>
              <dd
                className="mt-0.5 truncate text-xs font-medium text-zinc-900"
                title={detail.venueName}
              >
                {detail.venueName}
              </dd>
            </div>
          ) : null}
        </dl>

        <div className="grid min-w-0 gap-2.5 sm:grid-cols-3">
          <div
            data-single-list-meta="sent"
            className="min-w-0 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3"
          >
            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Enviada por / em
            </p>
            <p className="mt-0.5 break-words text-xs font-semibold text-zinc-800">
              {detail.sentByName ?? '—'} · {formatDateTime(detail.sentAt)}
            </p>
          </div>
          <div
            data-single-list-meta="separation-start"
            className="min-w-0 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3"
          >
            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Início da separação por / em
            </p>
            <p className="mt-0.5 break-words text-xs font-semibold text-zinc-800">
              {detail.separationStartedByName ?? '—'} ·{' '}
              {formatDateTime(detail.separationStartedAt)}
            </p>
          </div>
          <div
            data-single-list-meta="separation-complete"
            className="min-w-0 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3"
          >
            <p className="font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
              Término da separação por / em
            </p>
            <p className="mt-0.5 break-words text-xs font-semibold text-zinc-800">
              {detail.separationCompletedByName ?? '—'} ·{' '}
              {formatDateTime(detail.separationCompletedAt)}
            </p>
          </div>
        </div>

        <div className="space-y-1.5" data-single-list-progress="true">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-zinc-600">
              Progresso desta lista
            </span>
            <span className="sv-stencil font-bold text-zinc-900">
              {detail.checkedItemsCount} / {detail.totalItemsCount} itens
              concluídos
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-zinc-200/80">
            <span
              className={cn(
                'block h-full rounded-full transition-[width]',
                detail.status === 'EDITING'
                  ? 'bg-red-500'
                  : progressPercent >= 100
                    ? 'bg-emerald-500'
                    : 'bg-amber-500',
              )}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </section>

      {detail.status === 'EDITING' ? (
        <div
          data-single-list-edit-banner="true"
          className="flex items-start gap-3 rounded-3xl border border-red-300 bg-red-50/90 p-4 text-sm text-red-950 shadow-xs"
        >
          <Lock className="mt-0.5 size-5 shrink-0 text-red-700" />
          <div className="min-w-0">
            <p className="font-bold">
              {`${detail.listLabel} em edição pela Logística — separação bloqueada até o reenvio`}
            </p>
            <p className="mt-0.5 text-xs leading-5 text-red-900/90">
              Edição aberta por{' '}
              <strong>{detail.editingByName ?? 'Logística'}</strong>
              {detail.editingStartedAt
                ? ` em ${formatDateTime(detail.editingStartedAt)}`
                : ''}
              . Os itens desta lista ficam bloqueados até o reenvio pela
              Logística.
            </p>
          </div>
        </div>
      ) : detail.status === 'SENT' ? (
        <div
          data-single-list-start-panel="true"
          className="flex flex-col gap-3 rounded-3xl border border-sky-300/80 bg-sky-50/80 p-4 text-sm text-sky-950 shadow-xs sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0">
            <p className="font-bold">Lista aguardando início da separação</p>
            <p className="mt-0.5 text-xs leading-5 text-sky-900/90">
              Clique em <strong>Iniciar separação</strong> para liberar a
              conferência dos itens desta lista no Armazém.
            </p>
          </div>
          <Button
            type="button"
            className="min-h-11 w-full shrink-0 rounded-full sm:w-auto"
            data-single-list-start={detail.id}
            disabled={!canManage || busyAction !== null}
            title={
              !canManage
                ? 'Você não tem permissão para iniciar a separação.'
                : undefined
            }
            onClick={() => void handleStartSeparation()}
          >
            {busyAction === 'start' ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <PlayCircle className="size-4" />
            )}
            Iniciar separação
          </Button>
        </div>
      ) : null}

      <SingleEquipmentListItems
        detail={detail}
        canManage={canManage}
        locked={locked}
        lockTitle={lockTitle}
        busyItemId={busyItemId}
        onUpdateItem={handleUpdateItem}
      />

      {printList ? (
        <EventEquipmentListPrintView
          eventCode={detail.eventCode}
          eventName={detail.eventName}
          clientName={null}
          venueName={detail.venueName ?? '—'}
          venueCityUf={null}
          eventStartAt={detail.eventDate}
          eventEndAt={null}
          departureAt={null}
          returnAt={null}
          list={printList}
        />
      ) : null}
    </div>
  );
}

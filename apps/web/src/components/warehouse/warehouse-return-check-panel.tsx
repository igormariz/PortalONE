import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  WarehouseReturnCheckConfirmResponse,
  WarehouseReturnCheckEvent,
  WarehouseReturnCheckHistoryFilter,
  WarehouseReturnCheckHistoryItem,
  WarehouseReturnCheckItem,
  WarehouseReturnCheckMode,
  WarehouseReturnCheckPendingEvent,
  WarehouseReturnCheckQuantityModel,
} from '@portalone/shared';
import {
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  QrCode,
  ScanLine,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import {
  StudioEmptyState,
} from '@/components/warehouse/studio-primitives';
import { WarehouseModelImage } from '@/components/warehouse/warehouse-common';
import { EquipmentListQrScannerDialog } from '@/components/warehouse/equipment-list-qr-scanner-dialog';
import { ReturnCheckDialog } from '@/components/warehouse/return-check-dialog';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import {
  formatDateShort,
  formatDateTime,
  getErrorMessage,
} from '@/lib/format';
import {
  listWarehouseReturnCheckHistory,
  listWarehouseReturnCheckItems,
  lookupWarehouseReturnCheckItem,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

function formatReturnDateTime(value: string): string {
  return formatDateTime(value).replace(',', '');
}

export function WarehouseReturnCheckPanel({
  events,
  eventsLoading,
  canManage,
  refreshTick,
  realtimeTick,
  onRefreshEvents,
}: {
  events: WarehouseReturnCheckEvent[];
  eventsLoading: boolean;
  canManage: boolean;
  refreshTick: number;
  realtimeTick: number;
  onRefreshEvents: () => Promise<void> | void;
}) {
  const [mode, setMode] = useState<WarehouseReturnCheckMode>('EVENT');
  const [selectedEventId, setSelectedEventId] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebouncedValue(searchInput, 300);
  const [items, setItems] = useState<WarehouseReturnCheckItem[]>([]);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [historyItems, setHistoryItems] = useState<
    WarehouseReturnCheckHistoryItem[]
  >([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyOutcome, setHistoryOutcome] =
    useState<WarehouseReturnCheckHistoryFilter>('ALL');
  const [panelError, setPanelError] = useState<string | null>(null);
  const [panelNotice, setPanelNotice] = useState<string | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogItem, setDialogItem] =
    useState<WarehouseReturnCheckItem | null>(null);
  const [dialogPendingEvents, setDialogPendingEvents] = useState<
    WarehouseReturnCheckPendingEvent[]
  >([]);
  const [dialogModelQuantity, setDialogModelQuantity] =
    useState<WarehouseReturnCheckQuantityModel | null>(null);

  const itemsRequestRef = useRef(0);
  const historyRequestRef = useRef(0);

  const selectedEvent =
    events.find((event) => event.eventId === selectedEventId) ?? null;
  const canLoadList = mode === 'FREE' || Boolean(selectedEventId);

  const loadItems = useCallback(
    async (silent = false) => {
      if (!canLoadList) {
        itemsRequestRef.current += 1;
        setItems([]);
        setItemsLoading(false);
        return;
      }
      const requestId = ++itemsRequestRef.current;
      if (!silent) setItemsLoading(true);
      try {
        const response = await listWarehouseReturnCheckItems({
          mode,
          eventId: mode === 'EVENT' ? selectedEventId : undefined,
          search: debouncedSearch.trim() || undefined,
          limit: 100,
        });
        if (requestId !== itemsRequestRef.current) return;
        setItems(response.items);
      } catch (caught) {
        if (requestId !== itemsRequestRef.current) return;
        if (!silent) setPanelError(getErrorMessage(caught));
      } finally {
        if (requestId === itemsRequestRef.current) {
          setItemsLoading(false);
        }
      }
    },
    [canLoadList, mode, selectedEventId, debouncedSearch],
  );

  const loadHistory = useCallback(
    async (silent = false) => {
      if (!canLoadList) {
        historyRequestRef.current += 1;
        setHistoryItems([]);
        setHistoryLoading(false);
        return;
      }
      const requestId = ++historyRequestRef.current;
      if (!silent) setHistoryLoading(true);
      try {
        const response = await listWarehouseReturnCheckHistory({
          eventId: mode === 'EVENT' ? selectedEventId : undefined,
          outcome: historyOutcome,
          search: undefined,
          limit: 50,
        });
        if (requestId !== historyRequestRef.current) return;
        setHistoryItems(response.items);
      } catch (caught) {
        if (requestId !== historyRequestRef.current) return;
        if (!silent) setPanelError(getErrorMessage(caught));
      } finally {
        if (requestId === historyRequestRef.current) {
          setHistoryLoading(false);
        }
      }
    },
    [canLoadList, mode, selectedEventId, historyOutcome],
  );

  const loadItemsRef = useRef(loadItems);
  const loadHistoryRef = useRef(loadHistory);
  useEffect(() => {
    loadItemsRef.current = loadItems;
    loadHistoryRef.current = loadHistory;
  });

  useEffect(() => {
    void loadItems(false);
  }, [loadItems, refreshTick]);

  useEffect(() => {
    void loadHistory(false);
  }, [loadHistory, refreshTick]);

  useEffect(() => {
    if (realtimeTick === 0) return;
    void loadItemsRef.current(true);
    void loadHistoryRef.current(true);
  }, [realtimeTick]);

  function changeMode(nextMode: WarehouseReturnCheckMode) {
    if (nextMode === mode) return;
    setMode(nextMode);
    setPanelError(null);
    setPanelNotice(null);
    setSearchInput('');
    setCodeInput('');
  }

  function openItem(item: WarehouseReturnCheckItem) {
    setPanelError(null);
    let pendingEvents: WarehouseReturnCheckPendingEvent[] = [];
    if (item.targetType === 'MODEL_QUANTITY' && mode === 'FREE') {
      pendingEvents = items
        .filter(
          (entry) =>
            entry.targetType === 'MODEL_QUANTITY' &&
            entry.equipmentModelId === item.equipmentModelId,
        )
        .map((entry) => ({
          eventId: entry.eventId,
          eventCode: entry.eventCode,
          eventName: entry.eventName,
          eventDate: entry.eventDate,
          pendingQuantity: entry.quantity,
        }));
      if (!pendingEvents.some((entry) => entry.eventId === item.eventId)) {
        pendingEvents.push({
          eventId: item.eventId,
          eventCode: item.eventCode,
          eventName: item.eventName,
          eventDate: item.eventDate,
          pendingQuantity: item.quantity,
        });
      }
    }
    setDialogPendingEvents(pendingEvents);
    setDialogModelQuantity(null);
    setDialogItem(item);
    setDialogOpen(true);
  }

  async function handleLookup(rawCode?: string) {
    if (lookupBusy) return;
    const code = (rawCode ?? codeInput).trim();
    if (!code) {
      setPanelError(
        'Digite o código do equipamento / case ou use a câmera para ler o QR Code.',
      );
      return;
    }
    if (mode === 'EVENT' && !selectedEventId) {
      setPanelError('Selecione o evento para localizar o item pendente.');
      return;
    }
    setPanelError(null);
    setPanelNotice(null);
    setLookupBusy(true);
    try {
      const response = await lookupWarehouseReturnCheckItem({
        mode,
        eventId: mode === 'EVENT' ? selectedEventId : undefined,
        code,
      });
      setDialogItem(response.item);
      setDialogPendingEvents(response.pendingEvents);
      setDialogModelQuantity(response.modelQuantity);
      setDialogOpen(true);
      setCodeInput('');
    } catch (caught) {
      setPanelError(getErrorMessage(caught));
    } finally {
      setLookupBusy(false);
    }
  }

  function handleDecoded(text: string) {
    setScannerOpen(false);
    setCodeInput(text);
    void handleLookup(text);
  }

  async function refreshAfterMutation() {
    await Promise.all([
      loadItemsRef.current(true),
      loadHistoryRef.current(true),
      Promise.resolve(onRefreshEvents()),
    ]);
  }

  async function handleConfirmed(
    response: WarehouseReturnCheckConfirmResponse,
  ) {
    setDialogOpen(false);
    setDialogItem(null);
    setDialogPendingEvents([]);
    setDialogModelQuantity(null);
    setCodeInput('');
    const { check } = response;
    const checkLabel =
      check.targetType === 'MODEL_QUANTITY'
        ? `${check.itemCode} — ${check.itemName} (${check.quantity} un.)`
        : check.itemCode;
    setPanelError(null);
    setPanelNotice(
      check.outcome === 'MAINTENANCE'
        ? `${checkLabel} enviado para manutenção.${check.notes ? ` Observação: ${check.notes}` : ''}`
        : `${checkLabel} conferido em conformidade e disponível para a Logística.`,
    );
    await refreshAfterMutation();
  }

  async function handleStaleRefresh() {
    await refreshAfterMutation();
  }

  return (
    <section
      data-warehouse-return-panel="true"
      className="min-w-0 space-y-4"
    >
      <div className="sv-glass-bar min-w-0 space-y-3 rounded-3xl p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 space-y-1.5">
            <p className="sv-eyebrow flex items-center gap-1.5">
              <ClipboardCheck className="size-3.5 text-amber-600" />
              CONFERÊNCIA DE RETORNO DE EQUIPAMENTOS
            </p>
            <div
              role="group"
              aria-label="Modo de conferência de retorno"
              className="inline-flex w-full max-w-sm items-center gap-1 rounded-2xl border border-zinc-200/80 bg-[#efede7]/85 p-1.5"
            >
              <button
                type="button"
                aria-pressed={mode === 'EVENT'}
                data-return-mode="EVENT"
                onClick={() => changeMode('EVENT')}
                className={cn(
                  'inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-3 py-2 text-xs font-semibold transition-all sm:text-sm',
                  mode === 'EVENT'
                    ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-900/10'
                    : 'text-zinc-600 hover:bg-white/60 hover:text-zinc-900',
                )}
              >
                Por evento
              </button>
              <button
                type="button"
                aria-pressed={mode === 'FREE'}
                data-return-mode="FREE"
                onClick={() => changeMode('FREE')}
                className={cn(
                  'inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-3 py-2 text-xs font-semibold transition-all sm:text-sm',
                  mode === 'FREE'
                    ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-900/10'
                    : 'text-zinc-600 hover:bg-white/60 hover:text-zinc-900',
                )}
              >
                Conferência livre
              </button>
            </div>
          </div>

          {mode === 'EVENT' ? (
            <div className="min-w-0 space-y-1.5 lg:w-[400px]">
              <label
                htmlFor="return-check-event-select"
                className="block font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase"
              >
                Evento em conferência
              </label>
              <Select
                id="return-check-event-select"
                data-return-event-select="true"
                value={selectedEventId}
                onChange={(event) => {
                  setSelectedEventId(event.target.value);
                  setPanelError(null);
                  setPanelNotice(null);
                }}
                aria-label="Selecionar evento para conferência de retorno"
                className="bg-white"
              >
                <option value="">
                  {eventsLoading
                    ? 'Carregando eventos...'
                    : 'Selecione o evento...'}
                </option>
                {events.map((event) => (
                  <option key={event.eventId} value={event.eventId}>
                    {event.eventCode} · {event.eventName}
                    {event.pendingCount > 0
                      ? ` · ${event.pendingCount} pendente(s)`
                      : ''}
                  </option>
                ))}
              </Select>
            </div>
          ) : (
            <p className="max-w-md text-xs leading-5 text-zinc-500">
              A conferência livre localiza qualquer equipamento pendente de
              retorno, de todos os eventos.
            </p>
          )}
        </div>

        <div className="min-w-0 rounded-2xl border border-amber-200/80 bg-white/90 p-2 shadow-2xs sm:p-3">
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void handleLookup();
            }}
            className="flex min-w-0 flex-row items-center gap-1 sm:gap-2"
          >
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              className="h-11 w-11 min-h-11 shrink-0 rounded-xl border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100"
              aria-label="Ler QR Code para conferência de retorno"
              title="Ler QR Code com a câmera"
              data-return-qr-button="true"
              disabled={lookupBusy}
              onClick={() => setScannerOpen(true)}
            >
              <QrCode className="size-5" />
            </Button>
            <Input
              value={codeInput}
              onChange={(event) => setCodeInput(event.target.value)}
              placeholder="Código ou número (ex.: 1 ou 00001)"
              aria-label="Código do equipamento ou case para conferir o retorno"
              data-return-code-input="true"
              autoComplete="off"
              className="min-h-11 min-w-0 flex-1 rounded-xl bg-white px-2 font-mono text-[11px] sm:px-3 sm:text-sm"
            />
            <Button
              type="submit"
              className="min-h-11 w-auto shrink-0 gap-1 rounded-xl px-2.5 text-xs font-bold sm:gap-1.5 sm:px-4 sm:text-sm"
              data-return-lookup-button="true"
              disabled={lookupBusy}
            >
              {lookupBusy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ScanLine className="size-4 shrink-0" />
              )}
              Localizar
            </Button>
          </form>
        </div>

        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
          <Input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder={
              mode === 'FREE'
                ? 'Buscar por nome, categoria, código ou evento...'
                : 'Buscar por nome, categoria ou código...'
            }
            aria-label="Buscar itens pendentes de retorno"
            data-return-search-input="true"
            autoComplete="off"
            className="bg-white pr-9 pl-9"
          />
          {searchInput ? (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              aria-label="Limpar busca de itens pendentes"
              className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {panelNotice ? (
        <div
          data-return-panel-notice="true"
          className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-sm text-emerald-900"
        >
          <span className="break-words">{panelNotice}</span>
          <button
            type="button"
            onClick={() => setPanelNotice(null)}
            className="rounded-md p-1 text-emerald-700 hover:bg-emerald-100"
            aria-label="Fechar aviso da conferência de retorno"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      {panelError ? (
        <div
          data-return-panel-error="true"
          role="alert"
          className="flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <span className="break-words">{panelError}</span>
          <button
            type="button"
            onClick={() => setPanelError(null)}
            className="shrink-0 rounded-md p-1 text-rose-700 hover:bg-rose-100"
            aria-label="Fechar erro da conferência de retorno"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      <div
        data-return-items-section="true"
        className="sv-surface min-w-0 space-y-3 rounded-3xl p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-zinc-900">
              Itens pendentes de retorno
            </h2>
            <p
              data-return-pending-summary="true"
              className="mt-0.5 text-xs leading-5 text-zinc-500"
            >
              {mode === 'EVENT'
                ? selectedEvent
                  ? `${selectedEvent.eventCode} · ${selectedEvent.eventName} · ${items.length} pendente(s) exibido(s)`
                  : 'Selecione um evento para listar os itens pendentes.'
                : `Conferência livre · ${items.length} item(ns) pendente(s) exibido(s)`}
            </p>
          </div>
          {itemsLoading ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
              <Loader2 className="size-3.5 animate-spin text-amber-600" />
              Carregando...
            </span>
          ) : null}
        </div>

        {!canManage ? (
          <p className="rounded-2xl border border-amber-200/80 bg-amber-50/80 px-3.5 py-2.5 text-xs leading-5 text-amber-900">
            Você pode consultar os itens pendentes, mas não tem permissão para
            confirmar retornos.
          </p>
        ) : null}

        {itemsLoading && items.length === 0 ? (
          <div
            data-return-items-loading="true"
            className="flex min-h-32 items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-4 text-xs text-zinc-500"
          >
            <Loader2 className="size-4 animate-spin text-amber-600" />
            Carregando itens pendentes...
          </div>
        ) : mode === 'EVENT' && !selectedEventId ? (
          <StudioEmptyState
            icon={<ClipboardCheck className="size-5" />}
            title="Selecione um evento"
            description="Escolha o evento acima para listar os equipamentos e cases pendentes de conferência de retorno."
          />
        ) : items.length === 0 ? (
          <div data-return-items-empty="true">
            <StudioEmptyState
              icon={<CheckCircle2 className="size-5" />}
              title="Nenhum item pendente de retorno"
              description={
                debouncedSearch.trim()
                  ? 'Nenhum equipamento corresponde à busca informada.'
                  : 'Não há equipamentos ou cases aguardando conferência de retorno neste momento.'
              }
            />
          </div>
        ) : (
          <div
            data-return-items-list="true"
            className="min-w-0 space-y-2"
          >
            <div className="hidden items-center gap-3 rounded-2xl border border-zinc-200/70 bg-[#faf9f6] px-3 py-2 font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase md:grid md:grid-cols-[52px_minmax(0,1.4fr)_minmax(0,0.9fr)_auto]">
              <span aria-hidden="true" />
              <span>Equipamento</span>
              <span>Evento</span>
              <span className="text-right">Ação</span>
            </div>
            {items.map((item) => {
              const isCase = item.targetType === 'CASE';
              const isQuantity = item.targetType === 'MODEL_QUANTITY';
              return (
                <div
                  key={`${item.targetType}:${item.allocationId ?? item.equipmentModelId ?? item.code}:${item.eventId}`}
                  role="button"
                  tabIndex={0}
                  data-return-item="true"
                  data-return-item-code={item.code}
                  data-return-item-type={item.targetType}
                  data-return-item-allocation={item.allocationId ?? ''}
                  data-return-item-quantity={item.quantity}
                  aria-label={`Conferir retorno de ${item.code} ${item.name}`}
                  onClick={() => openItem(item)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      openItem(item);
                    }
                  }}
                  className="grid min-w-0 cursor-pointer grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-2xl border border-zinc-200/80 bg-white p-3 shadow-2xs transition-colors hover:border-amber-300 hover:bg-amber-50/30 md:grid-cols-[52px_minmax(0,1.4fr)_minmax(0,0.9fr)_auto] md:gap-3 md:px-3 md:py-2.5"
                >
                  <WarehouseModelImage
                    path={item.photoUrl}
                    alt={item.name}
                    icon={isCase ? 'case' : 'item'}
                    className="size-11 rounded-xl md:size-12"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-950">
                        {item.code}
                      </span>
                      {isCase ? (
                        <span
                          data-return-item-case-badge="true"
                          className="inline-flex h-4 shrink-0 items-center rounded-full border border-amber-300/80 bg-amber-50 px-1.5 text-[9px] leading-none font-bold text-amber-900"
                        >
                          Case
                        </span>
                      ) : null}
                      {isQuantity ? (
                        <span
                          data-return-item-quantity-badge="true"
                          className="sv-stencil inline-flex h-4 shrink-0 items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-1.5 text-[9px] leading-none font-bold text-sky-900"
                        >
                          {item.quantity} un.
                        </span>
                      ) : null}
                      {item.categoryName ? (
                        <span
                          data-return-item-category="true"
                          title={item.categoryName}
                          className="inline-flex min-w-0 shrink items-center rounded-full border border-zinc-200/80 bg-[#faf9f6] px-1.5 py-0.5 text-[9px] leading-none font-semibold text-zinc-600"
                        >
                          <span className="truncate">{item.categoryName}</span>
                        </span>
                      ) : null}
                    </div>
                    <p className="text-sm leading-snug font-bold break-words text-zinc-900">
                      {item.name}
                    </p>
                    <p className="min-w-0 truncate text-[10px] font-medium text-zinc-500 md:hidden">
                      {item.eventCode} · {item.eventName}
                    </p>
                  </div>
                  <div className="hidden min-w-0 md:block">
                    <p className="sv-stencil text-xs font-bold text-zinc-900">
                      {item.eventCode}
                    </p>
                    <p
                      className="truncate text-[11px] text-zinc-500"
                      title={item.eventName}
                    >
                      {item.eventName}
                    </p>
                    <p className="sv-stencil text-[10px] text-zinc-400">
                      {formatDateShort(item.eventDate)}
                    </p>
                  </div>
                  <div className="flex items-center justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-11 rounded-full border-amber-300/80 bg-amber-50/60 px-3 text-xs font-bold text-amber-950 hover:bg-amber-100"
                      data-return-check-button="true"
                      onClick={(event) => {
                        event.stopPropagation();
                        openItem(item);
                      }}
                    >
                      <CheckCircle2 className="size-3.5" />
                      Conferir
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div
        data-return-history="true"
        className="sv-surface min-w-0 space-y-3 rounded-3xl p-4 sm:p-5"
      >
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-zinc-900">
              Histórico de conferências
            </h2>
            <p className="mt-0.5 text-xs leading-5 text-zinc-500">
              Retornos já conferidos no Armazém, com desfecho, observação e
              responsável.
            </p>
          </div>
          <div className="w-full sm:w-56">
            <Select
              data-return-history-outcome="true"
              aria-label="Filtrar histórico por desfecho"
              value={historyOutcome}
              onChange={(event) =>
                setHistoryOutcome(
                  event.target.value as WarehouseReturnCheckHistoryFilter,
                )
              }
              className="bg-white"
            >
              <option value="ALL">Todos os desfechos</option>
              <option value="OK">Em conformidade</option>
              <option value="MAINTENANCE">Manutenção</option>
            </Select>
          </div>
        </div>

        {historyLoading && historyItems.length === 0 ? (
          <div
            data-return-history-loading="true"
            className="flex min-h-24 items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-4 text-xs text-zinc-500"
          >
            <Loader2 className="size-4 animate-spin text-amber-600" />
            Carregando histórico...
          </div>
        ) : mode === 'EVENT' && !selectedEventId ? (
          <p
            data-return-history-prompt="true"
            className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] px-4 py-5 text-center text-xs leading-5 text-zinc-500"
          >
            Selecione um evento para ver o histórico de conferências dele.
          </p>
        ) : historyItems.length === 0 ? (
          <div data-return-history-empty="true">
            <StudioEmptyState
              icon={<Wrench className="size-5" />}
              title="Nenhuma conferência registrada"
              description={
                historyOutcome === 'ALL'
                  ? 'Os retornos conferidos aparecem aqui com o desfecho e o responsável.'
                  : 'Nenhuma conferência encontrada para o desfecho selecionado.'
              }
            />
          </div>
        ) : (
          <div
            data-return-history-list="true"
            className="min-w-0 space-y-2"
          >
            {historyItems.map((item) => (
              <div
                key={item.id}
                data-return-history-item="true"
                data-return-history-outcome={item.outcome}
                data-return-history-code={item.itemCode}
                className="min-w-0 rounded-2xl border border-zinc-200/80 bg-white p-3 shadow-2xs"
              >
                <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-950">
                        {item.itemCode}
                      </span>
                      <span className="min-w-0 text-sm font-bold break-words text-zinc-900">
                        {item.itemName}
                      </span>
                      {item.targetType === 'MODEL_QUANTITY' ||
                      item.quantity > 1 ? (
                        <span
                          data-return-history-quantity={item.quantity}
                          className="sv-stencil inline-flex shrink-0 items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-900"
                        >
                          {item.quantity} un.
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] leading-4 text-zinc-500">
                      <span className="sv-stencil font-semibold text-zinc-700">
                        {item.eventCode}
                      </span>{' '}
                      · {item.eventName} ·{' '}
                      {item.mode === 'EVENT'
                        ? 'Por evento'
                        : 'Conferência livre'}
                    </p>
                  </div>
                  <Badge
                    variant={item.outcome === 'OK' ? 'success' : 'warning'}
                    data-return-history-badge={item.outcome}
                  >
                    {item.outcome === 'OK' ? (
                      <CheckCircle2 className="size-3" />
                    ) : (
                      <Wrench className="size-3" />
                    )}
                    {item.outcome === 'OK'
                      ? 'Em conformidade'
                      : 'Manutenção'}
                  </Badge>
                </div>
                {item.notes ? (
                  <p
                    data-return-history-notes="true"
                    className="mt-2 rounded-xl border border-amber-200/70 bg-amber-50/60 px-2.5 py-1.5 text-xs leading-5 break-words text-amber-950"
                  >
                    {item.notes}
                  </p>
                ) : null}
                <p className="mt-2 text-[11px] leading-4 font-medium text-zinc-500">
                  Conferido por{' '}
                  <span className="font-semibold text-zinc-800">
                    {item.checkedByName}
                  </span>{' '}
                  em{' '}
                  <span className="sv-stencil text-zinc-700">
                    {formatReturnDateTime(item.checkedAt)}
                  </span>
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      <EquipmentListQrScannerDialog
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        onDecoded={handleDecoded}
      />

      <ReturnCheckDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) {
            setDialogItem(null);
            setDialogPendingEvents([]);
            setDialogModelQuantity(null);
          }
        }}
        item={dialogItem}
        modelQuantity={dialogModelQuantity}
        pendingEvents={dialogPendingEvents}
        mode={mode}
        eventId={selectedEventId}
        canManage={canManage}
        onConfirmed={handleConfirmed}
        onStaleRefresh={handleStaleRefresh}
      />
    </section>
  );
}

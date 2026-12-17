import { useEffect, useState } from 'react';
import type {
  EventStatusFilter,
  WarehouseCaseModel,
  WarehouseCategory,
  WarehouseDispatchEventSummary,
  WarehouseDispatchKpi,
  WarehouseDispatchStatusFilter,
  WarehouseItemKind,
  WarehouseItemModel,
  WarehouseSummary,
} from '@portalone/shared';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Box,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  Loader2,
  MapPin,
  Pencil,
  Plug,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  UserRound,
  X,
} from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useCanDeleteRecords, usePermission } from '@/auth/use-permission';
import {
  LOGISTICS_EVENT_STATUS_LABELS,
  LogisticsEventStatusBadge,
  WAREHOUSE_DISPATCH_STATUS_LABELS,
  WarehouseDispatchStatusBadge,
} from '@/components/logistics/logistics-common';
import { EventStatusBadges } from '@/components/events/event-status-badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import {
  SearchableSelect,
  type SearchableSelectOption,
} from '@/components/ui/searchable-select';
import {
  WarehouseCaseModelDialog,
} from '@/components/warehouse/case-model-dialog';
import { WarehouseCategoryDialog } from '@/components/warehouse/category-dialog';
import { WarehouseItemModelDialog } from '@/components/warehouse/item-model-dialog';
import {
  AvailabilityBadge,
  CategoryPill,
  DateTicketStamp,
  StudioEmptyState,
  StudioKpiCard,
  StudioPageHeader,
  StudioSlidingTabs,
} from '@/components/warehouse/studio-primitives';
import { WarehouseModelImage } from '@/components/warehouse/warehouse-common';
import { formatModelDimensions } from '@/components/warehouse/warehouse-common';
import {
  categoryOption,
  renderCategoryOption,
} from '@/components/warehouse/warehouse-search-options';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import {
  deleteWarehouseCaseModel,
  deleteWarehouseCategory,
  deleteWarehouseItemModel,
  getWarehouseSummary,
  listWarehouseCaseModels,
  listWarehouseCategories,
  listWarehouseDispatchEvents,
  listWarehouseItemModels,
  setWarehouseCaseModelActive,
  setWarehouseCategoryActive,
  setWarehouseItemModelActive,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

type TabKey =
  | 'expedicao'
  | 'cases'
  | 'equipamentos-acessorios'
  | 'categorias';
type ItemKindFilter = 'ALL' | WarehouseItemKind;
type WarehouseDeleteTarget =
  | { kind: 'category'; item: WarehouseCategory }
  | { kind: 'item-model'; item: WarehouseItemModel }
  | { kind: 'case-model'; item: WarehouseCaseModel };

const VALID_TABS: TabKey[] = [
  'expedicao',
  'cases',
  'equipamentos-acessorios',
  'categorias',
];

const LEGACY_TAB_MAP: Record<string, TabKey> = {
  modelos: 'equipamentos-acessorios',
  equipamentos: 'equipamentos-acessorios',
};

const DISPATCH_FILTERS: Array<{
  value: WarehouseDispatchStatusFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'Todos' },
  {
    value: 'AGUARDANDO_SEPARACAO',
    label: WAREHOUSE_DISPATCH_STATUS_LABELS.AGUARDANDO_SEPARACAO,
  },
  {
    value: 'EM_SEPARACAO',
    label: WAREHOUSE_DISPATCH_STATUS_LABELS.EM_SEPARACAO,
  },
  {
    value: 'PRONTO_SAIDA',
    label: WAREHOUSE_DISPATCH_STATUS_LABELS.PRONTO_SAIDA,
  },
  { value: 'EM_CAMPO', label: WAREHOUSE_DISPATCH_STATUS_LABELS.EM_CAMPO },
  { value: 'DEVOLVIDO', label: WAREHOUSE_DISPATCH_STATUS_LABELS.DEVOLVIDO },
  { value: 'COM_AVARIA', label: WAREHOUSE_DISPATCH_STATUS_LABELS.COM_AVARIA },
];

const EVENT_STATUS_FILTERS: Array<{ value: EventStatusFilter; label: string }> =
  [
    { value: 'ALL', label: 'Qualquer status' },
    {
      value: 'PLANEJAMENTO',
      label: LOGISTICS_EVENT_STATUS_LABELS.PLANEJAMENTO,
    },
    {
      value: 'EM_EXECUCAO',
      label: LOGISTICS_EVENT_STATUS_LABELS.EM_EXECUCAO,
    },
    { value: 'FINALIZADO', label: LOGISTICS_EVENT_STATUS_LABELS.FINALIZADO },
  ];

function resolveTab(raw: string | null): TabKey {
  if (!raw) return 'expedicao';
  if (LEGACY_TAB_MAP[raw]) return LEGACY_TAB_MAP[raw];
  if (VALID_TABS.includes(raw as TabKey)) return raw as TabKey;
  return 'expedicao';
}

export function WarehousePage() {
  const canManage = usePermission('equipment:manage');
  const canDeleteRecords = useCanDeleteRecords();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = resolveTab(searchParams.get('tab'));

  const [summary, setSummary] = useState<WarehouseSummary | null>(null);
  const [categories, setCategories] = useState<WarehouseCategory[]>([]);
  const [notice, setNotice] = useState<string | null>(() => {
    const state = location.state as { notice?: string } | null;
    return state?.notice ?? null;
  });
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [deleteTarget, setDeleteTarget] =
    useState<WarehouseDeleteTarget | null>(null);

  useEffect(() => {
    const state = location.state as { notice?: string } | null;
    if (state?.notice) {
      setNotice(state.notice);
      navigate(`${location.pathname}${location.search}`, {
        replace: true,
        state: null,
      });
    }
  }, [location.pathname, location.search, location.state, navigate]);

  // Expedição filters & data
  const [dispatchSearch, setDispatchSearch] = useState('');
  const debouncedDispatchSearch = useDebouncedValue(dispatchSearch, 300);
  const [dispatchStatus, setDispatchStatus] =
    useState<WarehouseDispatchStatusFilter>('AGUARDANDO_SEPARACAO');
  const [dispatchEventStatus, setDispatchEventStatus] =
    useState<EventStatusFilter>('ALL');
  const [dispatchDateFrom, setDispatchDateFrom] = useState('');
  const [dispatchDateTo, setDispatchDateTo] = useState('');
  const [dispatchPage, setDispatchPage] = useState(1);
  const [dispatchItems, setDispatchItems] = useState<
    WarehouseDispatchEventSummary[]
  >([]);
  const [dispatchTotal, setDispatchTotal] = useState(0);
  const [dispatchKpis, setDispatchKpis] = useState<WarehouseDispatchKpi>({
    awaitingSeparation: 0,
    readyForCheckout: 0,
    inField: 0,
    withDamage: 0,
  });
  const [dispatchLoading, setDispatchLoading] = useState(false);

  // Modelos filters & data
  const [modelSearch, setModelSearch] = useState('');
  const debouncedModelSearch = useDebouncedValue(modelSearch, 300);
  const [modelCategoryId, setModelCategoryId] = useState('');
  const [modelCategoryOption, setModelCategoryOption] =
    useState<SearchableSelectOption | null>(null);
  const [itemKindFilter, setItemKindFilter] = useState<ItemKindFilter>('ALL');
  const [includeArchivedModels, setIncludeArchivedModels] = useState(false);
  const [itemModels, setItemModels] = useState<WarehouseItemModel[]>([]);
  const [caseModels, setCaseModels] = useState<WarehouseCaseModel[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);

  // Categorias filter
  const [includeArchivedCategories, setIncludeArchivedCategories] =
    useState(false);

  // Dialog states
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<WarehouseCategory | null>(null);

  const [itemModelDialogOpen, setItemModelDialogOpen] = useState(false);
  const [editingItemModel, setEditingItemModel] =
    useState<WarehouseItemModel | null>(null);
  const [defaultNewItemKind, setDefaultNewItemKind] =
    useState<WarehouseItemKind>('EQUIPAMENTO');

  const [caseModelDialogOpen, setCaseModelDialogOpen] = useState(false);
  const [editingCaseModel, setEditingCaseModel] =
    useState<WarehouseCaseModel | null>(null);

  function setTab(next: TabKey) {
    const params = new URLSearchParams(searchParams);
    params.set('tab', next);
    setSearchParams(params, { replace: true });
  }

  function notifySaved(message: string) {
    setNotice(message);
    setError(null);
    setRefreshTick((current) => current + 1);
  }

  useEffect(() => {
    let active = true;
    Promise.all([getWarehouseSummary(), listWarehouseCategories()])
      .then(([summaryData, categoryRows]) => {
        if (!active) return;
        setSummary(summaryData);
        setCategories(categoryRows);
      })
      .catch((caught) => {
        if (!active) return;
        setError(getErrorMessage(caught));
      });
    return () => {
      active = false;
    };
  }, [refreshTick]);

  useEffect(() => {
    if (activeTab !== 'expedicao') return;
    let active = true;
    setDispatchLoading(true);
    listWarehouseDispatchEvents({
      q: debouncedDispatchSearch || undefined,
      eventStatus: dispatchEventStatus,
      dispatchStatus,
      dateFrom: dispatchDateFrom || undefined,
      dateTo: dispatchDateTo || undefined,
      page: dispatchPage,
      pageSize: 20,
    })
      .then((res) => {
        if (!active) return;
        setDispatchItems(res.items);
        setDispatchTotal(res.total);
        setDispatchKpis(res.kpis);
      })
      .catch((caught) => {
        if (!active) return;
        setError(getErrorMessage(caught));
      })
      .finally(() => {
        if (active) setDispatchLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    activeTab,
    debouncedDispatchSearch,
    dispatchEventStatus,
    dispatchStatus,
    dispatchDateFrom,
    dispatchDateTo,
    dispatchPage,
    refreshTick,
  ]);

  useEffect(() => {
    if (
      activeTab !== 'cases' &&
      activeTab !== 'equipamentos-acessorios'
    ) {
      return;
    }
    let active = true;
    setModelsLoading(true);
    const isActiveParam = includeArchivedModels ? 'all' : 'true';
    const caseModelsPromise =
      activeTab === 'cases'
        ? listWarehouseCaseModels({
            categoryId: modelCategoryId || undefined,
            q: debouncedModelSearch || undefined,
            isActive: isActiveParam,
          })
        : Promise.resolve([] as WarehouseCaseModel[]);
    const itemModelsPromise =
      activeTab === 'equipamentos-acessorios'
        ? listWarehouseItemModels({
            categoryId: modelCategoryId || undefined,
            q: debouncedModelSearch || undefined,
            isActive: isActiveParam,
            itemKind: itemKindFilter === 'ALL' ? undefined : itemKindFilter,
          })
        : Promise.resolve([] as WarehouseItemModel[]);

    Promise.all([caseModelsPromise, itemModelsPromise])
      .then(([caseModelRows, itemModelRows]) => {
        if (!active) return;
        setCaseModels(caseModelRows);
        setItemModels(itemModelRows);
      })
      .catch((caught) => {
        if (!active) return;
        setError(getErrorMessage(caught));
      })
      .finally(() => {
        if (active) setModelsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    activeTab,
    modelCategoryId,
    debouncedModelSearch,
    includeArchivedModels,
    itemKindFilter,
    refreshTick,
  ]);

  async function toggleCategoryArchive(category: WarehouseCategory) {
    try {
      await setWarehouseCategoryActive(category.id, !category.isActive);
      notifySaved(
        category.isActive ? 'Categoria arquivada.' : 'Categoria reativada.',
      );
    } catch (caught) {
      setError(getErrorMessage(caught));
    }
  }

  async function toggleCaseModelArchive(model: WarehouseCaseModel) {
    try {
      await setWarehouseCaseModelActive(model.id, !model.isActive);
      notifySaved(
        model.isActive
          ? 'Modelo de case arquivado.'
          : 'Modelo de case reativado.',
      );
    } catch (caught) {
      setError(getErrorMessage(caught));
    }
  }

  async function toggleItemModelArchive(model: WarehouseItemModel) {
    try {
      await setWarehouseItemModelActive(model.id, !model.isActive);
      notifySaved(
        model.isActive ? 'Modelo arquivado.' : 'Modelo reativado.',
      );
    } catch (caught) {
      setError(getErrorMessage(caught));
    }
  }

  const visibleCategories = includeArchivedCategories
    ? categories
    : categories.filter((category) => category.isActive);

  const totalUnavailableUnits =
    (summary?.assets.maintenance ?? 0) +
    (summary?.assets.damaged ?? 0) +
    (summary?.cases.maintenance ?? 0) +
    (summary?.cases.damaged ?? 0);

  return (
    <div className="min-w-0 space-y-6 pb-8">
      <StudioPageHeader
        eyebrow="CONTROLE FÍSICO DO GALPÃO & CATÁLOGO TÉCNICO"
        title="Armazém & Expedição"
        subtitle="Gerencie modelos de cases e de equipamentos & acessórios, a conferência física dos cases e a expedição de listas enviadas pela Logística."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => setRefreshTick((current) => current + 1)}
            >
              <RefreshCw className="size-4" />
              Atualizar
            </Button>

            {canManage && activeTab === 'cases' ? (
              <Button
                type="button"
                size="sm"
                className="rounded-full"
                onClick={() => {
                  setEditingCaseModel(null);
                  setCaseModelDialogOpen(true);
                }}
              >
                <Plus className="size-4" />
                Novo Case
              </Button>
            ) : null}

            {canManage && activeTab === 'equipamentos-acessorios' ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => {
                    setEditingItemModel(null);
                    setDefaultNewItemKind('ACESSORIO');
                    setItemModelDialogOpen(true);
                  }}
                >
                  <Plug className="size-4 text-amber-600" />
                  Novo Acessório
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => {
                    setEditingItemModel(null);
                    setDefaultNewItemKind('EQUIPAMENTO');
                    setItemModelDialogOpen(true);
                  }}
                >
                  <Cpu className="size-4 text-amber-600" />
                  Novo Equipamento
                </Button>
              </>
            ) : null}

            {canManage && activeTab === 'categorias' ? (
              <Button
                type="button"
                size="sm"
                className="rounded-full"
                onClick={() => {
                  setEditingCategory(null);
                  setCategoryDialogOpen(true);
                }}
              >
                <Plus className="size-4" />
                Nova Categoria
              </Button>
            ) : null}
          </>
        }
      />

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

      {/* Studio KPI Hero Row */}
      {activeTab === 'expedicao' ? (
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StudioKpiCard
            label="Aguardando Separação"
            value={dispatchKpis.awaitingSeparation}
            caption="Listas enviadas pela Logística"
            icon={<ClipboardCheck className="size-4" />}
            spotlight
          />
          <StudioKpiCard
            label="Prontos p/ Saída"
            value={dispatchKpis.readyForCheckout}
            caption="100% separados para check-out"
            icon={<CheckCircle2 className="size-4" />}
            tone="emerald"
          />
          <StudioKpiCard
            label="Eventos em Campo"
            value={dispatchKpis.inField}
            caption="Equipamentos com saída ativa"
            icon={<Truck className="size-4" />}
            tone="amber"
          />
          <StudioKpiCard
            label="Com Avaria"
            value={dispatchKpis.withDamage}
            caption="Eventos com pendência técnica"
            icon={<AlertTriangle className="size-4" />}
            tone="rose"
          />
        </section>
      ) : (
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StudioKpiCard
            label="Equipamentos Ativos"
            value={summary?.assets.available ?? 0}
            caption={`de ${summary?.assets.total ?? 0} equipamentos cadastrados`}
            icon={<Box className="size-4" />}
            spotlight
          />
          <StudioKpiCard
            label="Cases Completos"
            value={summary?.cases.complete ?? 0}
            caption={`de ${summary?.cases.total ?? 0} cases físicos`}
            icon={<Boxes className="size-4" />}
            tone="emerald"
          />
          <StudioKpiCard
            label="Cases Incompletos"
            value={summary?.cases.incomplete ?? 0}
            caption="Com equipamentos ou acessórios faltantes"
            icon={<Sparkles className="size-4" />}
            tone="amber"
          />
          <StudioKpiCard
            label="Manutenção / Avaria"
            value={totalUnavailableUnits}
            caption={`${summary?.assets.damaged ?? 0} equipamentos · ${summary?.cases.damaged ?? 0} cases avariados`}
            icon={<AlertTriangle className="size-4" />}
            tone="rose"
          />
        </section>
      )}

      {/* Main 4-Tab Studio Bar */}
      <StudioSlidingTabs<TabKey>
        ariaLabel="Seções do Armazém"
        activeTab={activeTab}
        onChange={setTab}
        tabs={[
          {
            id: 'expedicao',
            label: 'Expedição',
            count: dispatchTotal || undefined,
            icon: <Truck className="size-4" />,
          },
          {
            id: 'cases',
            label: 'Cases',
            count: summary?.caseModels.active,
            icon: <Boxes className="size-4" />,
          },
          {
            id: 'equipamentos-acessorios',
            label: 'Equipamentos & Acessórios',
            count: summary?.itemModels.active,
            icon: <Cpu className="size-4" />,
          },
          {
            id: 'categorias',
            label: 'Categorias',
            count: summary?.categories.active,
            icon: <Tag className="size-4" />,
          },
        ]}
      />

      {/* =====================================================================
       * TAB 1: EXPEDIÇÃO
       * ===================================================================== */}
      {activeTab === 'expedicao' ? (
        <section className="space-y-4">
          <div className="sv-glass-bar space-y-3 rounded-3xl p-4">
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[1fr_200px_200px]">
              <div className="relative min-w-0">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
                <Input
                  value={dispatchSearch}
                  onChange={(event) => {
                    setDispatchSearch(event.target.value);
                    setDispatchPage(1);
                  }}
                  placeholder="Buscar evento, código EVT, cliente, local ou cidade..."
                  aria-label="Buscar eventos na expedição"
                  className="pl-9"
                />
              </div>
              <DatePicker
                value={dispatchDateFrom}
                onChange={(val) => {
                  setDispatchDateFrom(val);
                  setDispatchPage(1);
                }}
                placeholder="Início a partir de"
                aria-label="Filtrar data inicial"
              />
              <DatePicker
                value={dispatchDateTo}
                onChange={(val) => {
                  setDispatchDateTo(val);
                  setDispatchPage(1);
                }}
                placeholder="Fim até"
                aria-label="Filtrar data final"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {DISPATCH_FILTERS.map((filter) => {
                  const active = dispatchStatus === filter.value;
                  return (
                    <button
                      key={filter.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setDispatchStatus(filter.value);
                        setDispatchPage(1);
                      }}
                      className={cn(
                        'min-h-9 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                        active
                          ? 'border-amber-400 bg-amber-50 text-amber-950'
                          : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                      )}
                    >
                      {filter.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {EVENT_STATUS_FILTERS.map((filter) => {
                  const active = dispatchEventStatus === filter.value;
                  return (
                    <button
                      key={filter.value}
                      type="button"
                      onClick={() => {
                        setDispatchEventStatus(filter.value);
                        setDispatchPage(1);
                      }}
                      className={cn(
                        'min-h-8 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
                        active
                          ? 'border-zinc-900 bg-zinc-900 text-white'
                          : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                      )}
                    >
                      {filter.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {dispatchLoading ? (
            <div className="sv-surface flex min-h-48 items-center justify-center gap-2 rounded-3xl p-6 text-sm text-zinc-500">
              <Loader2 className="size-4 animate-spin text-amber-600" />
              Carregando fila de expedição...
            </div>
          ) : dispatchItems.length === 0 ? (
            <StudioEmptyState
              icon={<Truck className="size-5" />}
              title="Nenhuma lista na fila de expedição"
              description="Assim que a Logística enviar uma lista de equipamentos (status ENVIADA), o evento aparecerá aqui para separação e conferência."
            />
          ) : (
            <div className="space-y-3">
              {dispatchItems.map((item) => {
                const percent =
                  item.demandedUnits > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (item.allocatedUnits / item.demandedUnits) * 100,
                        ),
                      )
                    : 0;

                return (
                  <article
                    key={item.eventId}
                    data-warehouse-edit-locked={
                      item.isLockedForLogisticsEdit ? 'true' : 'false'
                    }
                    className="sv-surface-interactive rounded-3xl p-4 sm:p-5"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex min-w-0 items-start gap-3.5">
                        <DateTicketStamp
                          isoDate={
                            item.logisticsDepartureAt ?? item.eventStartAt
                          }
                          highlight={item.dispatchStatus === 'EM_CAMPO'}
                        />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="sv-stencil rounded-full border border-amber-300/70 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                              {item.eventCode}
                            </span>
                            <WarehouseDispatchStatusBadge
                              status={item.dispatchStatus}
                            />
                            <LogisticsEventStatusBadge
                              status={item.eventStatus}
                            />
                            <EventStatusBadges
                              summary={item.statusSummary}
                              compact
                            />
                            {item.isLockedForLogisticsEdit ? (
                              <Badge
                                variant="warning"
                                data-warehouse-edit-badge="true"
                                title={
                                  item.editingListNumber
                                    ? `Lista ${String(
                                        item.editingListNumber,
                                      ).padStart(2, '0')} em edição na Logística`
                                    : 'Lista em edição na Logística'
                                }
                              >
                                Em edição na Logística
                              </Badge>
                            ) : null}
                          </div>

                          <h3 className="truncate text-base font-bold text-zinc-900 sm:text-lg">
                            {item.eventName}
                          </h3>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600">
                            <span className="inline-flex min-w-0 items-center gap-1.5">
                              <UserRound className="size-3.5 shrink-0 text-amber-600" />
                              <span className="truncate font-medium">
                                {item.clientDisplayName}
                              </span>
                            </span>
                            <span className="inline-flex min-w-0 items-center gap-1.5">
                              <MapPin className="size-3.5 shrink-0 text-amber-600" />
                              <span className="truncate">
                                {item.venueName}
                                {item.venueCityUf
                                  ? ` · ${item.venueCityUf}`
                                  : ''}
                              </span>
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                            <span className="rounded-lg border border-zinc-200 bg-[#faf9f6] px-2.5 py-1 text-zinc-600">
                              Saída:{' '}
                              <strong className="sv-stencil text-zinc-900">
                                {item.logisticsDepartureAt
                                  ? formatDateTime(item.logisticsDepartureAt)
                                  : 'Pendente'}
                              </strong>
                            </span>
                            <span className="rounded-lg border border-amber-200 bg-amber-50/60 px-2.5 py-1 text-amber-900">
                              Retorno:{' '}
                              <strong className="sv-stencil">
                                {item.logisticsReturnAt
                                  ? formatDateTime(item.logisticsReturnAt)
                                  : 'Pendente'}
                              </strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col gap-3 border-t border-zinc-100 pt-3 lg:w-80 lg:shrink-0 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-zinc-600">
                              Separação física
                            </span>
                            <span className="sv-stencil font-bold text-zinc-900">
                              {item.allocatedUnits}/{item.demandedUnits} (
                              {percent}%)
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all',
                                item.damagedUnits > 0
                                  ? 'bg-rose-500'
                                  : percent >= 100
                                    ? 'bg-emerald-500'
                                    : 'bg-amber-500',
                              )}
                              style={{ width: `${percent}%` }}
                            />
                          </div>
                          <div className="flex flex-wrap gap-3 text-[11px] text-zinc-500">
                            <span>Em campo: {item.checkedOutUnits}</span>
                            <span>Devolvidos: {item.returnedUnits}</span>
                            {item.damagedUnits > 0 ? (
                              <span className="font-semibold text-rose-600">
                                Avariados: {item.damagedUnits}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            asChild
                            size="sm"
                            className="flex-1 rounded-full"
                          >
                            <Link to={`/armazem/expedicao/${item.eventId}`}>
                              Separar / Expedir
                              <ArrowRight className="size-4" />
                            </Link>
                          </Button>
                          <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="rounded-full"
                          >
                            <Link
                              to={`/armazem/expedicao/${item.eventId}/conferencia`}
                            >
                              <QrCode className="size-4 text-amber-600" />
                              Conferência
                            </Link>
                          </Button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}

              {dispatchTotal > 20 ? (
                <div className="flex items-center justify-between pt-2 text-xs text-zinc-500">
                  <span>
                    Mostrando {dispatchItems.length} de {dispatchTotal} evento(s)
                  </span>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={dispatchPage <= 1}
                      onClick={() => setDispatchPage((p) => Math.max(1, p - 1))}
                    >
                      Anterior
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={dispatchPage * 20 >= dispatchTotal}
                      onClick={() => setDispatchPage((p) => p + 1)}
                    >
                      Próxima
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </section>
      ) : null}

      {/* =====================================================================
       * TAB 2/3: CASES (modelos) E EQUIPAMENTOS & ACESSÓRIOS (modelos)
       * ===================================================================== */}
      {activeTab === 'cases' || activeTab === 'equipamentos-acessorios' ? (
        <section className="space-y-4">
          <div className="sv-glass-bar space-y-3 rounded-3xl p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-600">
                <Checkbox
                  checked={includeArchivedModels}
                  onCheckedChange={(checked) =>
                    setIncludeArchivedModels(checked === true)
                  }
                />
                Exibir modelos arquivados
              </label>
            </div>

            <div className="grid gap-3 md:grid-cols-[1fr_280px]">
              <div className="relative min-w-0">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
                <Input
                  value={modelSearch}
                  onChange={(event) => setModelSearch(event.target.value)}
                  placeholder="Buscar por nome, marca, código comercial ou categoria..."
                  aria-label="Buscar modelos"
                  className="pl-9"
                />
              </div>

              <SearchableSelect
                value={modelCategoryId || null}
                selectedOption={modelCategoryOption}
                onChange={(val, opt) => {
                  setModelCategoryId(val ?? '');
                  setModelCategoryOption(opt);
                }}
                loadOptions={async (query) => {
                  const all = await listWarehouseCategories();
                  const q = query.trim().toLowerCase();
                  const filtered = all.filter(
                    (cat) =>
                      !q ||
                      cat.name.toLowerCase().includes(q) ||
                      cat.prefix.toLowerCase().includes(q),
                  );
                  return { options: filtered.map(categoryOption) };
                }}
                renderOption={renderCategoryOption}
                placeholder="Todas as categorias"
                searchPlaceholder="Filtrar categoria..."
                allowClear
                aria-label="Filtrar modelos por categoria"
              />
            </div>

            {activeTab === 'equipamentos-acessorios' ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { value: 'ALL' as const, label: 'Todos' },
                  { value: 'EQUIPAMENTO' as const, label: 'Equipamentos' },
                  {
                    value: 'ACESSORIO' as const,
                    label: 'Acessórios (Só em Cases)',
                  },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setItemKindFilter(opt.value)}
                    className={cn(
                      'min-h-9 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                      itemKindFilter === opt.value
                        ? 'border-amber-400 bg-amber-50 text-amber-950'
                        : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {modelsLoading ? (
            <div className="sv-surface flex min-h-48 items-center justify-center gap-2 rounded-3xl p-6 text-sm text-zinc-500">
              <Loader2 className="size-4 animate-spin text-amber-600" />
              Carregando catálogo técnico...
            </div>
          ) : activeTab === 'cases' ? (
            caseModels.length === 0 ? (
              <StudioEmptyState
                icon={<Boxes className="size-5" />}
                title="Nenhum modelo de case cadastrado"
                description="Defina modelos de case com sua receita de equipamentos (Em Case) e acessórios internos."
                action={
                  canManage ? (
                    <Button
                      type="button"
                      size="sm"
                      className="rounded-full"
                      onClick={() => {
                        setEditingCaseModel(null);
                        setCaseModelDialogOpen(true);
                      }}
                    >
                      <Plus className="size-4" />
                      Novo Case
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {caseModels.map((model) => {
                  const equipItems = model.items.filter(
                    (i) => i.itemModelKind === 'EQUIPAMENTO',
                  );
                  const accItems = model.items.filter(
                    (i) => i.itemModelKind === 'ACESSORIO',
                  );
                  const dimensions = formatModelDimensions(model);
                  return (
                    <article
                      key={model.id}
                      onClick={() =>
                        navigate(`/armazem/cases/${model.id}`)
                      }
                      className={cn(
                        'sv-surface-interactive flex min-w-0 cursor-pointer flex-col justify-between rounded-3xl p-5',
                        !model.isActive && 'opacity-65',
                      )}
                    >
                      <div className="space-y-3.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3.5">
                            <WarehouseModelImage
                              path={model.thumbPath}
                              alt={model.name}
                              className="size-15 rounded-2xl"
                              icon="case"
                            />
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <CategoryPill
                                  name={model.categoryName}
                                  prefix={model.categoryPrefix}
                                  color={model.categoryColor}
                                />
                                {!model.isActive ? (
                                  <Badge variant="muted">Arquivado</Badge>
                                ) : null}
                              </div>
                              <h3 className="truncate text-base font-bold text-zinc-900">
                                {model.name}
                              </h3>
                            </div>
                          </div>

                          <AvailabilityBadge
                            available={model.caseCounts.available}
                            total={model.caseCounts.total}
                            label="cases"
                          />
                        </div>

                        {model.description ? (
                          <p className="line-clamp-2 text-xs leading-5 text-zinc-600">
                            {model.description}
                          </p>
                        ) : null}

                        {dimensions ? (
                          <span className="sv-stencil inline-flex rounded-full border border-zinc-200 bg-[#faf9f6] px-2.5 py-0.5 text-[10px] font-semibold text-zinc-600">
                            {dimensions}
                          </span>
                        ) : null}

                        <div className="space-y-2 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                            <span>Receita do Case</span>
                            <div className="flex flex-wrap items-center gap-2">
                              {model.maxCreatableCases !== null ? (
                                <span
                                  className={cn(
                                    'sv-stencil rounded-full border px-2 py-0.5 text-[10px] font-bold normal-case',
                                    model.maxCreatableCases > 0
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                      : 'border-amber-200 bg-amber-50 text-amber-800',
                                  )}
                                >
                                  Máx. novos: {model.maxCreatableCases} case(s)
                                </span>
                              ) : null}
                              <span className="sv-stencil">
                                {model.caseCounts.complete} completo(s) ·{' '}
                                {model.caseCounts.incomplete} incompleto(s)
                              </span>
                            </div>
                          </div>

                          {model.items.length === 0 ? (
                            <p className="text-xs text-zinc-400">
                              Receita ainda não configurada.
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              {equipItems.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {equipItems.map((item) => (
                                    <span
                                      key={item.id}
                                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800"
                                    >
                                      <Cpu className="size-3 text-amber-600" />
                                      <strong className="sv-stencil">
                                        {item.expectedQuantity}x
                                      </strong>{' '}
                                      {item.itemModelName}
                                    </span>
                                  ))}
                                </div>
                              ) : null}
                              {accItems.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {accItems.map((item) => (
                                    <span
                                      key={item.id}
                                      className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1 text-xs font-medium text-amber-950"
                                    >
                                      <Plug className="size-3 text-amber-600" />
                                      <strong className="sv-stencil">
                                        {item.expectedQuantity}x
                                      </strong>{' '}
                                      {item.itemModelName}
                                      <span className="text-[10px] opacity-70">
                                        (Acess.)
                                      </span>
                                    </span>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
                        <Button
                          asChild
                          variant="outline"
                          size="sm"
                          className="rounded-full border-amber-300/80 bg-amber-50/50 text-amber-950 hover:bg-amber-50"
                        >
                          <Link
                            to={`/armazem/cases/${model.id}`}
                            onClick={(event) => event.stopPropagation()}
                          >
                            <Boxes className="size-3.5" />
                            Gerenciar cases
                            <ArrowRight className="size-3.5" />
                          </Link>
                        </Button>

                        {canManage || canDeleteRecords ? (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {canManage ? (
                              <>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="rounded-full"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setEditingCaseModel(model);
                                    setCaseModelDialogOpen(true);
                                  }}
                                >
                                  <Pencil className="size-3.5" />
                                  Editar
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="rounded-full"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    void toggleCaseModelArchive(model);
                                  }}
                                >
                                  {model.isActive ? (
                                    <>
                                      <Archive className="size-3.5" />
                                      Arquivar
                                    </>
                                  ) : (
                                    <>
                                      <RotateCcw className="size-3.5" />
                                      Reativar
                                    </>
                                  )}
                                </Button>
                              </>
                            ) : null}
                            {canDeleteRecords ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="rounded-full text-red-600 hover:bg-red-50 hover:text-red-700"
                                data-delete-record-button="true"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setDeleteTarget({
                                    kind: 'case-model',
                                    item: model,
                                  });
                                }}
                              >
                                <Trash2 className="size-3.5" />
                                Excluir
                              </Button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : itemModels.length === 0 ? (
            <StudioEmptyState
              icon={<Cpu className="size-5" />}
              title="Nenhum modelo encontrado"
              description="Cadastre modelos de Equipamentos (Individuais ou Em Case) ou Acessórios exclusivos para Cases."
              action={
                canManage ? (
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-full"
                    onClick={() => {
                      setEditingItemModel(null);
                      setDefaultNewItemKind('EQUIPAMENTO');
                      setItemModelDialogOpen(true);
                    }}
                  >
                    <Plus className="size-4" />
                    Novo modelo
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {itemModels.map((model) => {
                const isAccessory = model.itemKind === 'ACESSORIO';
                const dimensions = formatModelDimensions(model);
                return (
                  <article
                    key={model.id}
                    onClick={() => navigate(`/armazem/modelos/${model.id}`)}
                    className={cn(
                      'sv-surface-interactive flex min-w-0 cursor-pointer flex-col justify-between rounded-3xl p-4 sm:p-5',
                      !model.isActive && 'opacity-65',
                    )}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start gap-3">
                        <WarehouseModelImage
                          path={model.thumbPath}
                          alt={model.name}
                          className="size-14 rounded-2xl"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <CategoryPill
                              name={model.categoryName}
                              prefix={model.categoryPrefix}
                              color={model.categoryColor}
                            />
                            <Badge
                              variant={
                                isAccessory || model.equipmentMode === 'EM_CASE'
                                  ? 'warning'
                                  : 'secondary'
                              }
                              className="text-[10px]"
                            >
                              {isAccessory
                                ? 'Acessório'
                                : model.equipmentMode === 'EM_CASE'
                                  ? 'Em Case'
                                  : 'Individual'}
                            </Badge>
                            {!model.isActive ? (
                              <Badge variant="muted">Arquivado</Badge>
                            ) : null}
                          </div>
                          <h3 className="truncate text-sm font-bold text-zinc-900 sm:text-base">
                            {model.name}
                          </h3>
                          {model.brand || model.modelCode ? (
                            <p className="truncate text-xs text-zinc-500">
                              {[model.brand, model.modelCode]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3 text-xs">
                        {isAccessory ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-medium text-amber-900">
                              <Plug className="size-3.5 text-amber-600" />
                              Só em Cases (sem código individual)
                            </span>
                            <span className="sv-stencil font-bold text-amber-950">
                              {model.caseAccessoryQuantity} em cases
                            </span>
                          </div>
                        ) : model.equipmentMode === 'EM_CASE' ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-medium text-amber-900">
                              <Boxes className="size-3.5 text-amber-600" />
                              Equipamento em Case (código/QR)
                            </span>
                            <AvailabilityBadge
                              available={model.assetCounts.available}
                              total={model.assetCounts.total}
                            />
                          </div>
                        ) : model.trackByAsset ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700">
                              <QrCode className="size-3.5 text-amber-600" />
                              Individual (código/QR)
                            </span>
                            <AvailabilityBadge
                              available={model.assetCounts.available}
                              total={model.assetCounts.total}
                            />
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-zinc-700">
                              Individual (por quantidade)
                            </span>
                            <span className="sv-stencil font-bold text-zinc-900">
                              {model.bulkStockQuantity} un. estoque
                            </span>
                          </div>
                        )}
                      </div>

                      {model.description ? (
                        <p className="line-clamp-2 text-xs text-zinc-500">
                          {model.description}
                        </p>
                      ) : null}
                      {dimensions ? (
                        <span className="sv-stencil inline-flex rounded-full border border-zinc-200 bg-[#faf9f6] px-2.5 py-0.5 text-[10px] font-semibold text-zinc-600">
                          {dimensions}
                        </span>
                      ) : null}
                    </div>

                    <div
                      className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="rounded-full border-amber-300/80 bg-amber-50/50 text-amber-950 hover:bg-amber-50"
                      >
                        <Link to={`/armazem/modelos/${model.id}`}>
                          {!isAccessory && model.trackByAsset
                            ? 'Gerenciar equipamentos'
                            : 'Abrir modelo'}
                          <ArrowRight className="size-3.5" />
                        </Link>
                      </Button>

                      {canManage || canDeleteRecords ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {canManage ? (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="rounded-full"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setEditingItemModel(model);
                                  setItemModelDialogOpen(true);
                                }}
                              >
                                <Pencil className="size-3.5" />
                                Editar
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="rounded-full"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  void toggleItemModelArchive(model);
                                }}
                              >
                                {model.isActive ? (
                                  <>
                                    <Archive className="size-3.5" />
                                    Arquivar
                                  </>
                                ) : (
                                  <>
                                    <RotateCcw className="size-3.5" />
                                    Reativar
                                  </>
                                )}
                              </Button>
                            </>
                          ) : null}
                          {canDeleteRecords ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              className="rounded-full text-red-600 hover:bg-red-50 hover:text-red-700"
                              data-delete-record-button="true"
                              aria-label={`Excluir modelo ${model.name}`}
                              title={`Excluir ${model.name}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                setDeleteTarget({
                                  kind: 'item-model',
                                  item: model,
                                });
                              }}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* =====================================================================
       * TAB 5: CATEGORIAS
       * ===================================================================== */}
      {activeTab === 'categorias' ? (
        <section className="space-y-4">
          <div className="sv-glass-bar flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4">
            <p className="text-xs text-zinc-600">
              Cada categoria define o prefixo sequencial de equipamentos (
              <span className="sv-stencil font-semibold">PRE-0001</span>) e
              cases (<span className="sv-stencil font-semibold">PRE-C001</span>)
              e sua cor visual.
            </p>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-600">
              <Checkbox
                checked={includeArchivedCategories}
                onCheckedChange={(checked) =>
                  setIncludeArchivedCategories(checked === true)
                }
              />
              Exibir categorias arquivadas
            </label>
          </div>

          {visibleCategories.length === 0 ? (
            <StudioEmptyState
              icon={<Tag className="size-5" />}
              title="Nenhuma categoria cadastrada"
              description="Crie categorias como LED, Áudio, Iluminação e Estrutura para organizar o catálogo do Armazém."
              action={
                canManage ? (
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-full"
                    onClick={() => {
                      setEditingCategory(null);
                      setCategoryDialogOpen(true);
                    }}
                  >
                    <Plus className="size-4" />
                    Nova Categoria
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibleCategories.map((category) => (
                <article
                  key={category.id}
                  className={cn(
                    'sv-surface-interactive flex flex-col justify-between rounded-3xl p-5',
                    !category.isActive && 'opacity-60',
                  )}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="sv-stencil flex h-12 min-w-12 items-center justify-center rounded-2xl px-2.5 text-sm font-bold text-white shadow-sm"
                          style={{ backgroundColor: category.color }}
                        >
                          {category.prefix}
                        </span>
                        <div className="min-w-0">
                          <h3 className="truncate text-base font-bold text-zinc-900">
                            {category.name}
                          </h3>
                          <p className="sv-stencil text-[11px] text-zinc-500">
                            {category.prefix}-0001 · {category.prefix}-C001
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant={category.isActive ? 'success' : 'muted'}
                      >
                        {category.isActive ? 'Ativa' : 'Arquivada'}
                      </Badge>
                    </div>

                    {category.description ? (
                      <p className="text-xs leading-5 text-zinc-600">
                        {category.description}
                      </p>
                    ) : (
                      <p className="text-xs text-zinc-400">
                        Sem descrição complementar.
                      </p>
                    )}
                  </div>

                  {canManage || canDeleteRecords ? (
                    <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-zinc-100 pt-3">
                      {canManage ? (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="rounded-full"
                            onClick={() => {
                              setEditingCategory(category);
                              setCategoryDialogOpen(true);
                            }}
                          >
                            <Pencil className="size-3.5" />
                            Editar
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="rounded-full"
                            onClick={() => void toggleCategoryArchive(category)}
                          >
                            {category.isActive ? (
                              <>
                                <Archive className="size-3.5" />
                                Arquivar
                              </>
                            ) : (
                              <>
                                <RotateCcw className="size-3.5" />
                                Reativar
                              </>
                            )}
                          </Button>
                        </>
                      ) : null}
                      {canDeleteRecords ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="rounded-full text-red-600 hover:bg-red-50 hover:text-red-700"
                          data-delete-record-button="true"
                          onClick={() =>
                            setDeleteTarget({
                              kind: 'category',
                              item: category,
                            })
                          }
                        >
                          <Trash2 className="size-3.5" />
                          Excluir
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* Modals */}
      <WarehouseCategoryDialog
        open={categoryDialogOpen}
        onOpenChange={setCategoryDialogOpen}
        category={editingCategory}
        onSaved={notifySaved}
      />

      <WarehouseItemModelDialog
        open={itemModelDialogOpen}
        onOpenChange={setItemModelDialogOpen}
        categories={categories}
        itemModel={editingItemModel}
        defaultKind={defaultNewItemKind}
        onSaved={(message, savedModel, isNew) => {
          if (isNew) {
            navigate(`/armazem/modelos/${savedModel.id}`, {
              state: { notice: message },
            });
            return;
          }
          notifySaved(message);
        }}
      />

      <WarehouseCaseModelDialog
        open={caseModelDialogOpen}
        onOpenChange={setCaseModelDialogOpen}
        categories={categories}
        caseModel={editingCaseModel}
        onSaved={(message, savedModel, options) => {
          if (options.isNew) {
            navigate(`/armazem/cases/${savedModel.id}`, {
              state: { notice: message },
            });
            return;
          }
          notifySaved(message);
        }}
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        entityLabel={
          deleteTarget?.kind === 'category'
            ? 'categoria'
            : deleteTarget?.kind === 'item-model'
              ? 'modelo de equipamento'
              : 'modelo de case'
        }
        itemName={
          deleteTarget?.kind === 'category'
            ? deleteTarget.item.name
            : deleteTarget?.kind === 'item-model'
              ? deleteTarget.item.name
              : (deleteTarget?.item.name ?? '')
        }
        itemCode={
          deleteTarget?.kind === 'category'
            ? deleteTarget.item.prefix
            : deleteTarget?.kind === 'item-model'
              ? deleteTarget.item.categoryPrefix
              : (deleteTarget?.item.categoryPrefix ?? null)
        }
        onConfirm={async () => {
          if (!deleteTarget) return;
          if (deleteTarget.kind === 'category') {
            await deleteWarehouseCategory(deleteTarget.item.id);
            notifySaved(
              `Categoria "${deleteTarget.item.name}" excluída permanentemente.`,
            );
            return;
          }
          if (deleteTarget.kind === 'item-model') {
            await deleteWarehouseItemModel(deleteTarget.item.id);
            notifySaved(
              `Modelo "${deleteTarget.item.name}" excluído permanentemente.`,
            );
            return;
          }
          await deleteWarehouseCaseModel(deleteTarget.item.id);
          notifySaved(
            `Modelo de case "${deleteTarget.item.name}" excluído permanentemente.`,
          );
        }}
      />
    </div>
  );
}

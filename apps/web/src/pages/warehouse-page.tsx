import { useCallback, useEffect, useState } from 'react';
import type {
  WarehouseCaseModel,
  WarehouseCategory,
  WarehouseEquipmentModelsBulkUpdateResponse,
  WarehouseItemModel,
  WarehouseReturnCheckEvent,
  WarehouseSeparationListQueueItem,
  WarehouseSeparationListQueueStatusFilter,
  WarehouseSummary,
} from '@portalone/shared';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  ListChecks,
  Loader2,
  Pencil,
  PlayCircle,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useCanDeleteRecords, usePermission } from '@/auth/use-permission';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { useValidationAlert } from '@/components/ui/floating-alert';
import { Input } from '@/components/ui/input';
import {
  SearchableSelect,
  type SearchableSelectOption,
} from '@/components/ui/searchable-select';
import {
  WarehouseCaseModelDialog,
} from '@/components/warehouse/case-model-dialog';
import { WarehouseCategoryDialog } from '@/components/warehouse/category-dialog';
import { BulkEditEquipmentModelsDialog } from '@/components/warehouse/bulk-edit-item-models-dialog';
import { WarehouseItemModelDialog } from '@/components/warehouse/item-model-dialog';
import {
  WarehouseCatalogViewToggle,
  useWarehouseCatalogView,
} from '@/components/warehouse/warehouse-catalog-view';
import {
  WarehouseCaseModelsTable,
  WarehouseItemModelsTable,
} from '@/components/warehouse/warehouse-catalog-tables';
import { WarehouseReturnCheckPanel } from '@/components/warehouse/warehouse-return-check-panel';
import { useWarehouseActiveUnit } from '@/components/warehouse/warehouse-unit-gate';
import { WarehouseQrImage } from '@/components/warehouse/warehouse-qr-code';
import {
  AvailabilityBadge,
  CategoryPill,
  StudioEmptyState,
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
import { formatDateShort, getErrorMessage } from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  deleteWarehouseCaseModel,
  deleteWarehouseCategory,
  deleteWarehouseItemModel,
  getWarehouseSummary,
  listWarehouseCaseModels,
  listWarehouseCategories,
  listWarehouseItemModels,
  listWarehouseReturnCheckEvents,
  listWarehouseSeparationLists,
  setWarehouseCaseModelActive,
  setWarehouseCategoryActive,
  setWarehouseItemModelActive,
  startWarehouseEquipmentListSeparation,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

type TabKey =
  | 'expedicao'
  | 'cases'
  | 'equipamentos'
  | 'categorias';
type ExpeditionSubTab = 'separation' | 'return-check';
type WarehouseDeleteTarget =
  | { kind: 'category'; item: WarehouseCategory }
  | { kind: 'item-model'; item: WarehouseItemModel }
  | { kind: 'case-model'; item: WarehouseCaseModel };

const VALID_TABS: TabKey[] = [
  'expedicao',
  'cases',
  'equipamentos',
  'categorias',
];

const LEGACY_TAB_MAP: Record<string, TabKey> = {
  modelos: 'equipamentos',
  equipamentos: 'equipamentos',
};

const SEPARATION_QUEUE_FILTERS: Array<{
  value: WarehouseSeparationListQueueStatusFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'Todas' },
  { value: 'SENT', label: 'Aguardando início' },
  { value: 'EDITING', label: 'Em edição na Logística' },
  { value: 'IN_SEPARATION', label: 'Em separação' },
  { value: 'COMPLETED', label: 'Separadas' },
];

const QUEUE_GRID_CLASS =
  'lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.72fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.85fr)_minmax(185px,auto)]';

function resolveTab(raw: string | null): TabKey {
  if (!raw) return 'expedicao';
  if (LEGACY_TAB_MAP[raw]) return LEGACY_TAB_MAP[raw];
  if (VALID_TABS.includes(raw as TabKey)) return raw as TabKey;
  return 'expedicao';
}

function resolveExpeditionSubTab(raw: string | null): ExpeditionSubTab {
  return raw === 'return-check' ? 'return-check' : 'separation';
}

export function WarehousePage() {
  const canManage = usePermission('equipment:manage');
  const canDeleteRecords = useCanDeleteRecords();
  const activeUnit = useWarehouseActiveUnit();
  const { showValidationAlert } = useValidationAlert();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = resolveTab(searchParams.get('tab'));
  const activeSubTab = resolveExpeditionSubTab(searchParams.get('subtab'));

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

  // Fila de listas de separação (Expedição)
  const [queueSearch, setQueueSearch] = useState('');
  const debouncedQueueSearch = useDebouncedValue(queueSearch, 300);
  const [queueStatus, setQueueStatus] =
    useState<WarehouseSeparationListQueueStatusFilter>('ALL');
  const [queueItems, setQueueItems] = useState<
    WarehouseSeparationListQueueItem[]
  >([]);
  const [queueTotal, setQueueTotal] = useState(0);
  const [queueLoading, setQueueLoading] = useState(false);
  const [startingListId, setStartingListId] = useState<string | null>(null);

  // Conferência de retorno (Expedição)
  const [returnCheckEvents, setReturnCheckEvents] = useState<
    WarehouseReturnCheckEvent[]
  >([]);
  const [returnCheckPendingTotal, setReturnCheckPendingTotal] = useState(0);
  const [returnCheckEventsLoading, setReturnCheckEventsLoading] =
    useState(false);
  const [returnCheckRealtimeTick, setReturnCheckRealtimeTick] = useState(0);

  // Modelos filters & data
  const [modelSearch, setModelSearch] = useState('');
  const debouncedModelSearch = useDebouncedValue(modelSearch, 300);
  const [modelCategoryId, setModelCategoryId] = useState('');
  const [modelCategoryOption, setModelCategoryOption] =
    useState<SearchableSelectOption | null>(null);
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

  const [caseModelDialogOpen, setCaseModelDialogOpen] = useState(false);
  const [editingCaseModel, setEditingCaseModel] =
    useState<WarehouseCaseModel | null>(null);

  const [selectedModels, setSelectedModels] = useState<
    Record<string, WarehouseItemModel>
  >({});
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [itemModelsView, setItemModelsView] = useWarehouseCatalogView(
    'portalone:warehouse:equipamentos-view',
  );
  const [caseModelsView, setCaseModelsView] = useWarehouseCatalogView(
    'portalone:warehouse:cases-view',
  );

  function setTab(next: TabKey) {
    const params = new URLSearchParams(searchParams);
    params.set('tab', next);
    if (next !== 'expedicao') params.delete('subtab');
    setSearchParams(params, { replace: true });
  }

  function setExpeditionSubTab(next: ExpeditionSubTab) {
    const params = new URLSearchParams(searchParams);
    params.set('tab', 'expedicao');
    params.set('subtab', next);
    setSearchParams(params, { replace: true });
  }

  const loadReturnCheckEvents = useCallback(async (silent = false) => {
    if (!silent) setReturnCheckEventsLoading(true);
    try {
      const response = await listWarehouseReturnCheckEvents({ limit: 100 });
      setReturnCheckEvents(response.items);
      setReturnCheckPendingTotal(response.pendingTotal);
    } catch (caught) {
      if (!silent) setError(getErrorMessage(caught));
    } finally {
      if (!silent) setReturnCheckEventsLoading(false);
    }
  }, []);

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
    setQueueLoading(true);
    listWarehouseSeparationLists({
      search: debouncedQueueSearch || undefined,
      status: queueStatus,
    })
      .then((res) => {
        if (!active) return;
        setQueueItems(res.items);
        setQueueTotal(res.total);
      })
      .catch((caught) => {
        if (!active) return;
        setError(getErrorMessage(caught));
      })
      .finally(() => {
        if (active) setQueueLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, debouncedQueueSearch, queueStatus, refreshTick]);

  useEffect(() => {
    if (activeTab !== 'expedicao') return;
    void loadReturnCheckEvents(false);
  }, [activeTab, refreshTick, loadReturnCheckEvents]);

  async function handleStartSeparation(item: WarehouseSeparationListQueueItem) {
    if (!canManage || startingListId) return;
    setStartingListId(item.listId);
    setError(null);
    try {
      await startWarehouseEquipmentListSeparation(item.listId);
      setStartingListId(null);
      navigate(`/armazem/expedicao/listas/${item.listId}`);
    } catch (caught) {
      setError(getErrorMessage(caught));
      setStartingListId(null);
      setRefreshTick((current) => current + 1);
    }
  }

  function openSeparationQueueItem(item: WarehouseSeparationListQueueItem) {
    navigate(`/armazem/expedicao/listas/${item.listId}`);
  }

  useEffect(() => {
    if (activeTab !== 'cases' && activeTab !== 'equipamentos') {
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
      activeTab === 'equipamentos'
        ? listWarehouseItemModels({
            categoryId: modelCategoryId || undefined,
            q: debouncedModelSearch || undefined,
            isActive: isActiveParam,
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
    refreshTick,
  ]);

  useEffect(() => {
    setSelectedModels({});
    setBulkEditOpen(false);
  }, [activeUnit.id]);

  useEffect(() => {
    if (activeTab !== 'equipamentos') {
      setSelectedModels({});
      setBulkEditOpen(false);
    }
  }, [activeTab]);

  useEffect(() => {
    setSelectedModels((current) => {
      if (Object.keys(current).length === 0) return current;
      let changed = false;
      const next = { ...current };
      for (const model of itemModels) {
        if (next[model.id] && next[model.id] !== model) {
          next[model.id] = model;
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [itemModels]);

  const refreshCatalogSilently = useCallback(async () => {
    try {
      const [summaryData, categoryRows] = await Promise.all([
        getWarehouseSummary(),
        listWarehouseCategories(),
      ]);
      setSummary(summaryData);
      setCategories(categoryRows);
    } catch {
      // keep current data when a silent background refresh fails
    }
  }, []);

  const refreshQueueSilently = useCallback(async () => {
    if (activeTab !== 'expedicao') return;
    try {
      const res = await listWarehouseSeparationLists({
        search: debouncedQueueSearch || undefined,
        status: queueStatus,
      });
      setQueueItems(res.items);
      setQueueTotal(res.total);
    } catch {
      // keep current data when a silent background refresh fails
    }
  }, [activeTab, debouncedQueueSearch, queueStatus]);

  const refreshModelsSilently = useCallback(async () => {
    if (activeTab !== 'cases' && activeTab !== 'equipamentos') {
      return;
    }
    const isActiveParam = includeArchivedModels ? 'all' : 'true';
    try {
      const [caseModelRows, itemModelRows] = await Promise.all([
        activeTab === 'cases'
          ? listWarehouseCaseModels({
              categoryId: modelCategoryId || undefined,
              q: debouncedModelSearch || undefined,
              isActive: isActiveParam,
            })
          : Promise.resolve([] as WarehouseCaseModel[]),
        activeTab === 'equipamentos'
          ? listWarehouseItemModels({
              categoryId: modelCategoryId || undefined,
              q: debouncedModelSearch || undefined,
              isActive: isActiveParam,
            })
          : Promise.resolve([] as WarehouseItemModel[]),
      ]);
      setCaseModels(caseModelRows);
      setItemModels(itemModelRows);
    } catch {
      // keep current data when a silent background refresh fails
    }
  }, [
    activeTab,
    includeArchivedModels,
    modelCategoryId,
    debouncedModelSearch,
  ]);

  const refreshReturnCheckSilently = useCallback(async () => {
    if (activeTab !== 'expedicao') return;
    await loadReturnCheckEvents(true);
  }, [activeTab, loadReturnCheckEvents]);

  useRealtimeSubscription({
    domains: [
      'equipment_lists',
      'logistics_team',
      'logistics_events',
      'events',
      'warehouse',
      'warehouse_inventory',
      'settings',
    ],
    onEvent: () => {
      void refreshQueueSilently();
      void refreshCatalogSilently();
      void refreshModelsSilently();
      void refreshReturnCheckSilently();
      setReturnCheckRealtimeTick((current) => current + 1);
    },
  });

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

  function toggleModelSelected(model: WarehouseItemModel, checked: boolean) {
    setSelectedModels((current) => {
      const next = { ...current };
      if (checked) {
        next[model.id] = model;
      } else {
        delete next[model.id];
      }
      return next;
    });
  }

  function selectAllVisibleModels() {
    setSelectedModels((current) => {
      const next = { ...current };
      for (const model of itemModels) {
        next[model.id] = model;
      }
      return next;
    });
  }

  function unselectAllVisibleModels() {
    setSelectedModels((current) => {
      const next = { ...current };
      for (const model of itemModels) {
        delete next[model.id];
      }
      return next;
    });
  }

  function clearModelSelection() {
    setSelectedModels({});
    setBulkEditOpen(false);
  }

  function handleBulkModelsCompleted(
    result: WarehouseEquipmentModelsBulkUpdateResponse,
  ) {
    setSelectedModels({});
    setBulkEditOpen(false);
    const summaryParts = [
      `${result.updatedCount} modelo(s) atualizado(s)`,
      result.convertedCount > 0
        ? `${result.convertedCount} convertido(s) para quantidade`
        : null,
      result.deletedIndividualUnitsCount > 0
        ? `${result.deletedIndividualUnitsCount} equipamento(s) individual(is) removido(s)`
        : null,
    ].filter((part): part is string => Boolean(part));
    let summary = `Edição em lote concluída: ${summaryParts.join(', ')}.`;
    if (result.generatedCodes.length > 0) {
      const shownCodes = result.generatedCodes
        .slice(0, 3)
        .map((item) => `${item.name}: ${item.code}`)
        .join(' · ');
      summary +=
        result.generatedCodes.length <= 3
          ? ` Código(s) único(s) do estoque: ${shownCodes}.`
          : ` ${result.generatedCodes.length} código(s) único(s) do estoque foram definidos.`;
    }
    if (result.skippedBlockedModels.length > 0) {
      summary += ` ${result.skippedBlockedModels.length} modelo(s) bloqueado(s) foram ignorados.`;
    }
    notifySaved(summary);
    showValidationAlert({
      title: 'Edição em lote concluída',
      messages: [summary],
      tone: 'success',
    });
  }

  const selectedModelList = Object.values(selectedModels);
  const selectedModelCount = selectedModelList.length;
  const selectedVisibleCount = itemModels.filter((model) =>
    Boolean(selectedModels[model.id]),
  ).length;
  const hasHiddenSelectedModels = selectedModelCount > selectedVisibleCount;
  const allVisibleSelected =
    itemModels.length > 0 &&
    itemModels.every((model) => Boolean(selectedModels[model.id]));
  const showBulkModelsBar =
    canManage &&
    activeTab === 'equipamentos' &&
    (itemModels.length > 0 || selectedModelCount > 0);

  const visibleCategories = includeArchivedCategories
    ? categories
    : categories.filter((category) => category.isActive);

  return (
    <div className="min-w-0 space-y-6 pb-8">
      <StudioPageHeader
        eyebrow="CONTROLE FÍSICO DO GALPÃO & CATÁLOGO TÉCNICO"
        title="Armazém & Expedição"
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

            {canManage && activeTab === 'equipamentos' ? (
              <Button
                type="button"
                size="sm"
                className="rounded-full"
                onClick={() => {
                  setEditingItemModel(null);
                  setItemModelDialogOpen(true);
                }}
              >
                <Cpu className="size-4" />
                Novo Equipamento
              </Button>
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

      {/* Main 4-Tab Studio Bar */}
      <StudioSlidingTabs<TabKey>
        ariaLabel="Seções do Armazém"
        activeTab={activeTab}
        onChange={setTab}
        tabs={[
          {
            id: 'expedicao',
            label: 'Expedição',
            count: queueTotal || undefined,
            icon: <Truck className="size-4" />,
          },
          {
            id: 'cases',
            label: 'Cases',
            count: summary?.caseModels.active,
            icon: <Boxes className="size-4" />,
          },
          {
            id: 'equipamentos',
            label: 'Equipamentos',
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
       * TAB 1: EXPEDIÇÃO — Fila de Listas de Separação
       * ===================================================================== */}
      {activeTab === 'expedicao' ? (
        <div className="min-w-0 space-y-4" data-warehouse-expedition="true">
          <div
            role="tablist"
            aria-label="Subseções da Expedição"
            data-warehouse-expedition-subtabs="true"
            className="flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-zinc-200/80 bg-[#efede7]/85 p-1.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'separation'}
              data-warehouse-subtab="separation"
              onClick={() => setExpeditionSubTab('separation')}
              className={cn(
                'inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm',
                activeSubTab === 'separation'
                  ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-900/10'
                  : 'text-zinc-600 hover:bg-white/60 hover:text-zinc-900',
              )}
            >
              <ListChecks className="size-4 shrink-0" />
              <span>Fila de separação</span>
              {queueTotal > 0 ? (
                <span
                  className={cn(
                    'sv-stencil rounded-full px-2 py-0.5 text-[11px] font-bold',
                    activeSubTab === 'separation'
                      ? 'bg-amber-500/15 text-amber-800'
                      : 'bg-zinc-200/80 text-zinc-600',
                  )}
                >
                  {queueTotal}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'return-check'}
              data-warehouse-subtab="return-check"
              onClick={() => setExpeditionSubTab('return-check')}
              className={cn(
                'inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm',
                activeSubTab === 'return-check'
                  ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-900/10'
                  : 'text-zinc-600 hover:bg-white/60 hover:text-zinc-900',
              )}
            >
              <ClipboardCheck className="size-4 shrink-0" />
              <span>Conferência de retorno</span>
              <span
                data-return-subtab-badge="true"
                className={cn(
                  'sv-stencil rounded-full px-2 py-0.5 text-[11px] font-bold',
                  activeSubTab === 'return-check'
                    ? 'bg-amber-500/15 text-amber-800'
                    : returnCheckPendingTotal > 0
                      ? 'bg-amber-500 text-white'
                      : 'bg-zinc-200/80 text-zinc-600',
                )}
              >
                {returnCheckPendingTotal}
              </span>
            </button>
          </div>

          {activeSubTab === 'separation' ? (
            <section
              className="space-y-4"
              data-warehouse-separation-queue="true"
            >
              <div className="sv-glass-bar space-y-3 rounded-3xl p-4">
            <div className="relative min-w-0">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
              <Input
                value={queueSearch}
                onChange={(event) => setQueueSearch(event.target.value)}
                placeholder="Buscar por código do evento (ex.: E00001 ou 1), coordenador, produtor, linha ou número da lista..."
                aria-label="Buscar listas de separação"
                className="pl-9"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Filtrar listas por status"
                className="flex flex-wrap items-center gap-1.5"
              >
                {SEPARATION_QUEUE_FILTERS.map((filter) => {
                  const active = queueStatus === filter.value;
                  return (
                    <button
                      key={filter.value}
                      type="button"
                      aria-pressed={active}
                      data-separation-filter={filter.value}
                      onClick={() => setQueueStatus(filter.value)}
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
              <span className="sv-stencil text-[11px] font-semibold text-zinc-500">
                {queueTotal} lista(s)
              </span>
            </div>
          </div>

          <div
            className={cn(
              'hidden items-center gap-3 rounded-2xl border border-zinc-200/70 bg-[#faf9f6] px-4 py-2 font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase lg:grid',
              QUEUE_GRID_CLASS,
            )}
          >
            <span>ID do evento</span>
            <span>Data do evento</span>
            <span>Coordenador do evento</span>
            <span>Produtor do evento</span>
            <span>Linha do evento</span>
            <span className="text-right">Ação</span>
          </div>

          {queueLoading ? (
            <div className="sv-surface flex min-h-48 items-center justify-center gap-2 rounded-3xl p-6 text-sm text-zinc-500">
              <Loader2 className="size-4 animate-spin text-amber-600" />
              Carregando listas de separação...
            </div>
          ) : queueItems.length === 0 ? (
            <StudioEmptyState
              icon={<ListChecks className="size-5" />}
              title="Nenhuma lista de separação na fila"
              description="As listas enviadas pela Logística (Lista 01, Lista 02...) aparecem aqui para iniciar a separação e a conferência no Armazém."
            />
          ) : (
            <div
              data-warehouse-separation-queue-list="true"
              className="space-y-3"
            >
              {queueItems.map((item) => {
                const isEditing = item.status === 'EDITING';
                return (
                  <article
                    key={item.listId}
                    data-separation-list-row="true"
                    data-list-id={item.listId}
                    data-list-number={item.listNumber}
                    data-list-status={item.status}
                    data-row-locked={isEditing ? 'true' : 'false'}
                    className={cn(
                      QUEUE_GRID_CLASS,
                      'grid min-w-0 gap-3 rounded-3xl border p-4 shadow-xs transition-colors sm:p-5 lg:items-center',
                      isEditing
                        ? 'border-red-300/90 bg-red-50/90 shadow-[inset_4px_0_0_0_#dc2626]'
                        : 'border-zinc-200/80 bg-white',
                    )}
                  >
                    <div data-separation-field="event-id" className="min-w-0">
                      <p className="mb-1 font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase lg:hidden">
                        ID do evento
                      </p>
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            'sv-stencil rounded-full border px-2.5 py-0.5 text-xs font-bold',
                            isEditing
                              ? 'border-red-300 bg-white/80 text-red-900'
                              : 'border-amber-300/70 bg-amber-50 text-amber-900',
                          )}
                        >
                          {item.eventCode}
                        </span>
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[10px]',
                            isEditing
                              ? 'border-red-300 bg-white/80 text-red-900'
                              : 'border-zinc-200 bg-[#faf9f6] text-zinc-700',
                          )}
                          title={item.listSummary}
                        >
                          {item.listLabel}
                          {item.isDelta ? ' · Delta' : ''}
                        </Badge>
                      </div>
                      <p
                        className={cn(
                          'mt-1 truncate text-xs',
                          isEditing ? 'text-red-900/80' : 'text-zinc-500',
                        )}
                        title={item.eventName}
                      >
                        {item.eventName}
                      </p>
                    </div>

                    <div data-separation-field="event-date" className="min-w-0">
                      <p className="mb-1 font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase lg:hidden">
                        Data do evento
                      </p>
                      <span
                        className={cn(
                          'sv-stencil text-xs font-semibold',
                          isEditing ? 'text-red-900' : 'text-zinc-800',
                        )}
                      >
                        {formatDateShort(item.eventDate)}
                      </span>
                    </div>

                    <div
                      data-separation-field="coordinator"
                      className="min-w-0"
                    >
                      <p className="mb-1 font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase lg:hidden">
                        Coordenador do evento
                      </p>
                      <span
                        className={cn(
                          'block truncate text-sm font-medium',
                          item.coordinatorName
                            ? isEditing
                              ? 'text-red-950'
                              : 'text-zinc-900'
                            : 'text-zinc-400',
                        )}
                        title={item.coordinatorName ?? undefined}
                      >
                        {item.coordinatorName ?? '—'}
                      </span>
                    </div>

                    <div data-separation-field="producer" className="min-w-0">
                      <p className="mb-1 font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase lg:hidden">
                        Produtor do evento
                      </p>
                      <span
                        className={cn(
                          'block truncate text-sm font-medium',
                          item.producerName
                            ? isEditing
                              ? 'text-red-950'
                              : 'text-zinc-900'
                            : 'text-zinc-400',
                        )}
                        title={item.producerName ?? undefined}
                      >
                        {item.producerName ?? '—'}
                      </span>
                    </div>

                    <div data-separation-field="event-line" className="min-w-0">
                      <p className="mb-1 font-mono text-[10px] font-semibold tracking-wider text-zinc-500 uppercase lg:hidden">
                        Linha do evento
                      </p>
                      {item.eventLineName ? (
                        <span
                          className={cn(
                            'inline-flex max-w-full items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
                            isEditing
                              ? 'border-red-300 bg-white/70 text-red-900'
                              : 'border-amber-200 bg-amber-50/70 text-amber-950',
                          )}
                        >
                          <span className="truncate">{item.eventLineName}</span>
                        </span>
                      ) : (
                        <span className="text-sm text-zinc-400">—</span>
                      )}
                    </div>

                    <div
                      data-separation-field="action"
                      className="flex min-w-0 flex-col items-stretch gap-2 lg:items-end"
                    >
                      {item.status === 'SENT' ? (
                        <Button
                          type="button"
                          size="sm"
                          className="min-h-11 w-full rounded-full lg:w-auto"
                          data-start-separation={item.listId}
                          disabled={!canManage || startingListId === item.listId}
                          title={
                            !canManage
                              ? 'Você não tem permissão para iniciar a separação.'
                              : undefined
                          }
                          onClick={() => void handleStartSeparation(item)}
                        >
                          {startingListId === item.listId ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <PlayCircle className="size-4" />
                          )}
                          Iniciar separação
                        </Button>
                      ) : item.status === 'EDITING' ? (
                        <div
                          data-list-editing-notice="true"
                          className="flex w-full min-w-0 items-start gap-2 rounded-2xl border border-red-300/90 bg-red-100/70 px-3 py-2 text-red-900"
                        >
                          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-600" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold">
                              Lista sendo editada pela Logística
                            </p>
                            {item.editingByName ? (
                              <p className="text-[11px] leading-4 text-red-800/90">
                                por {item.editingByName}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      ) : item.status === 'IN_SEPARATION' ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-11 w-full rounded-full bg-white lg:w-auto"
                          data-continue-separation={item.listId}
                          onClick={() => openSeparationQueueItem(item)}
                        >
                          Continuar separação
                          <span className="sv-stencil rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                            {item.checkedItemsCount}/{item.totalItemsCount}
                          </span>
                          <ArrowRight className="size-3.5" />
                        </Button>
                      ) : (
                        <div className="flex w-full flex-wrap items-center gap-2 lg:justify-end">
                          <Badge variant="success" data-separated-badge="true">
                            <CheckCircle2 className="size-3.5" />
                            Separada
                          </Badge>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="min-h-11 rounded-full bg-white"
                            data-view-separation-list={item.listId}
                            onClick={() => openSeparationQueueItem(item)}
                          >
                            Ver lista
                          </Button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
            </section>
          ) : (
            <WarehouseReturnCheckPanel
              events={returnCheckEvents}
              eventsLoading={returnCheckEventsLoading}
              canManage={canManage}
              refreshTick={refreshTick}
              realtimeTick={returnCheckRealtimeTick}
              onRefreshEvents={() => loadReturnCheckEvents(true)}
            />
          )}
        </div>
      ) : null}

      {/* =====================================================================
       * TAB 2/3: CASES (modelos) E EQUIPAMENTOS (modelos)
       * ===================================================================== */}
      {activeTab === 'cases' || activeTab === 'equipamentos' ? (
        <section className="space-y-4">
          <div className="sv-glass-bar space-y-3 rounded-3xl p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-600">
                <Checkbox
                  checked={includeArchivedModels}
                  onCheckedChange={(checked) =>
                    setIncludeArchivedModels(checked === true)
                  }
                />
                Exibir modelos arquivados
              </label>
              <WarehouseCatalogViewToggle
                value={activeTab === 'cases' ? caseModelsView : itemModelsView}
                onChange={
                  activeTab === 'cases' ? setCaseModelsView : setItemModelsView
                }
              />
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

          </div>

          {showBulkModelsBar ? (
            <div
              data-bulk-models-bar="true"
              className="sv-glass-bar flex min-w-0 flex-col gap-2 rounded-3xl px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="min-h-11 rounded-full bg-white sm:min-h-9"
                  data-bulk-models-select-visible="true"
                  disabled={itemModels.length === 0}
                  onClick={
                    allVisibleSelected
                      ? unselectAllVisibleModels
                      : selectAllVisibleModels
                  }
                >
                  {allVisibleSelected
                    ? `Desmarcar visíveis (${itemModels.length})`
                    : `Selecionar todos visíveis (${itemModels.length})`}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="min-h-11 rounded-full sm:min-h-9"
                  data-bulk-models-clear="true"
                  disabled={selectedModelCount === 0}
                  onClick={clearModelSelection}
                >
                  Limpar seleção
                </Button>
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
                <span
                  data-bulk-models-counter="true"
                  className="text-[11px] font-semibold text-zinc-600 sm:text-xs"
                >
                  {selectedModelCount === 0
                    ? '0 modelo(s) selecionado(s)'
                    : hasHiddenSelectedModels
                      ? `${selectedModelCount} selecionado(s) · ${selectedVisibleCount} visíveis`
                      : `${selectedModelCount} modelo(s) selecionado(s)`}
                </span>
                <Button
                  type="button"
                  size="sm"
                  className="min-h-11 rounded-full sm:min-h-9"
                  data-bulk-models-edit="true"
                  disabled={selectedModelCount === 0}
                  onClick={() => setBulkEditOpen(true)}
                >
                  <Pencil className="size-3.5" />
                  Editar em lote ({selectedModelCount})
                </Button>
              </div>
            </div>
          ) : null}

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
                description="Defina modelos de case com sua receita de equipamentos controlados por código individual ou por quantidade."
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
            ) : caseModelsView === 'table' ? (
              <WarehouseCaseModelsTable
                models={caseModels}
                canManage={canManage}
                canDeleteRecords={canDeleteRecords}
                unitId={activeUnit.id}
                onEdit={(model) => {
                  setEditingCaseModel(model);
                  setCaseModelDialogOpen(true);
                }}
                onToggleArchive={(model) => void toggleCaseModelArchive(model)}
                onDelete={(model) =>
                  setDeleteTarget({ kind: 'case-model', item: model })
                }
              />
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {caseModels.map((model) => {
                  const equipItems = model.items;
                  const dimensions = formatModelDimensions(model);
                  return (
                    <article
                      key={model.id}
                      data-case-model-card={model.id}
                      onClick={() =>
                        navigate(
                          `/armazem/cases/${model.id}?unitId=${encodeURIComponent(activeUnit.id)}`,
                        )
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
                            to={`/armazem/cases/${model.id}?unitId=${encodeURIComponent(activeUnit.id)}`}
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
              description="Cadastre modelos de equipamentos controlados por código individual ou por quantidade."
              action={
                canManage ? (
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-full"
                    onClick={() => {
                      setEditingItemModel(null);
                      setItemModelDialogOpen(true);
                    }}
                  >
                    <Plus className="size-4" />
                    Novo modelo
                  </Button>
                ) : undefined
              }
            />
          ) : itemModelsView === 'table' ? (
            <WarehouseItemModelsTable
              models={itemModels}
              selectedModels={selectedModels}
              canManage={canManage}
              canDeleteRecords={canDeleteRecords}
              unitId={activeUnit.id}
              onToggleSelected={toggleModelSelected}
              onSelectAllVisible={selectAllVisibleModels}
              onUnselectAllVisible={unselectAllVisibleModels}
              onEdit={(model) => {
                setEditingItemModel(model);
                setItemModelDialogOpen(true);
              }}
              onToggleArchive={(model) => void toggleItemModelArchive(model)}
              onDelete={(model) =>
                setDeleteTarget({ kind: 'item-model', item: model })
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {itemModels.map((model) => {
                const dimensions = formatModelDimensions(model);
                const isSelected = Boolean(selectedModels[model.id]);
                return (
                  <article
                    key={model.id}
                    onClick={() =>
                      navigate(
                        `/armazem/modelos/${model.id}?unitId=${encodeURIComponent(activeUnit.id)}`,
                      )
                    }
                    data-model-card={model.id}
                    data-model-card-selected={isSelected ? 'true' : 'false'}
                    className={cn(
                      'sv-surface-interactive flex min-w-0 cursor-pointer flex-col justify-between rounded-3xl p-4 sm:p-5',
                      !model.isActive && 'opacity-65',
                      isSelected &&
                        'border-amber-400/80 bg-amber-50/30 ring-1 ring-amber-300/60 shadow-[0_10px_28px_-18px_rgba(217,119,6,0.55)]',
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
                            <Badge variant="secondary" className="text-[10px]">
                              {model.trackByAsset
                                ? 'Código individual'
                                : `Quantidade${
                                    model.code ?? model.bulkCode
                                      ? ` · Cód. ${model.code ?? model.bulkCode}`
                                      : ''
                                  }`}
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
                        {canManage ? (
                          <div
                            className="flex shrink-0 items-start"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={(checked) =>
                                toggleModelSelected(model, checked === true)
                              }
                              aria-label={`Selecionar modelo ${model.name}`}
                              title="Selecionar para edição em lote"
                              data-model-select-checkbox={model.id}
                              className="size-11 rounded-2xl border-amber-300/80 bg-white/95 shadow-[0_4px_14px_-8px_rgba(217,119,6,0.55)] data-[state=checked]:border-amber-500 data-[state=checked]:bg-amber-500 data-[state=checked]:text-white data-[state=checked]:shadow-[0_0_0_4px_rgba(245,158,11,0.16)] sm:size-8 sm:rounded-xl [&_[data-slot=checkbox-indicator]_svg]:size-5 sm:[&_[data-slot=checkbox-indicator]_svg]:size-4"
                            />
                          </div>
                        ) : null}
                      </div>

                      <div className="rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3 text-xs">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700">
                              {model.trackByAsset ? (
                                <QrCode className="size-3.5 text-amber-600" />
                              ) : (
                                <Boxes className="size-3.5 text-amber-600" />
                              )}
                              {model.trackByAsset
                                ? 'Código individual'
                                : 'Controle por quantidade'}
                            </span>
                            <span className="sv-stencil text-right font-bold text-zinc-900">
                              {model.availableForReservationCount} disp. p/ reserva
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-500">
                            {model.inCasesCount > 0 ? (
                              <span
                                data-model-card-in-cases={model.inCasesCount}
                                className="inline-flex items-center rounded-full border border-amber-200/80 bg-amber-50/70 px-2 py-0.5 font-semibold text-amber-900"
                              >
                                {model.inCasesCount} em Cases
                              </span>
                            ) : null}
                            <span className="sv-stencil font-semibold text-zinc-600">
                              {model.totalCount} un.
                            </span>
                            {model.trackByAsset && model.inMaintenanceCount > 0 ? (
                              <span>{model.inMaintenanceCount} em manutenção</span>
                            ) : null}
                            {model.trackByAsset && model.allocatedStandaloneCount > 0 ? (
                              <span>{model.allocatedStandaloneCount} alocado(s)</span>
                            ) : null}
                          </div>
                          {!model.trackByAsset && model.code ? (
                            <div
                              data-model-quantity-code-card={model.code}
                              className="flex items-center gap-2 rounded-xl border border-amber-200/70 bg-white/80 p-2"
                            >
                              <WarehouseQrImage
                                code={model.code}
                                alt={model.name}
                                className="size-12 shrink-0 overflow-hidden rounded-lg border border-zinc-200 bg-white p-0.5"
                              />
                              <div className="min-w-0">
                                <p className="text-[9px] font-semibold tracking-wide text-zinc-500 uppercase">
                                  Código único do estoque
                                </p>
                                <p className="sv-stencil text-xs font-bold text-amber-950">
                                  {model.code}
                                </p>
                                <p className="text-[10px] text-zinc-500">
                                  {model.availableForReservationCount} disp. p/ reserva de{' '}
                                  {model.totalCount} un.
                                </p>
                              </div>
                            </div>
                          ) : null}
                        </div>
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
                        <Link
                          to={`/armazem/modelos/${model.id}?unitId=${encodeURIComponent(activeUnit.id)}`}
                        >
                          Gerenciar equipamentos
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
              Cada categoria organiza o catálogo e sua cor visual. Os códigos do
              Armazém são numéricos em sequência única (ex.:{' '}
              <span className="sv-stencil font-semibold">00001</span>,{' '}
              <span className="sv-stencil font-semibold">00002</span>...).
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
                            Códigos numéricos · sequência única 00001+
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
        onSaved={(message, savedModel, isNew) => {
          if (isNew) {
            navigate(
              `/armazem/modelos/${savedModel.id}?unitId=${encodeURIComponent(activeUnit.id)}`,
              {
                state: { notice: message },
              },
            );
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
            navigate(
              `/armazem/cases/${savedModel.id}?unitId=${encodeURIComponent(activeUnit.id)}`,
              {
                state: { notice: message },
              },
            );
            return;
          }
          notifySaved(message);
        }}
      />

      {canManage ? (
        <BulkEditEquipmentModelsDialog
          open={bulkEditOpen}
          onOpenChange={setBulkEditOpen}
          selectedModels={selectedModelList}
          categories={categories}
          onCompleted={handleBulkModelsCompleted}
        />
      ) : null}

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

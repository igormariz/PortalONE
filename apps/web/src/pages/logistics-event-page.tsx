import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  EquipmentList,
  EquipmentListsResponse,
  LogisticsAllocation,
  LogisticsAllocationBase,
  LogisticsCatalogModel,
  LogisticsDemand,
  LogisticsEventDetailResponse,
  LogisticsEventSummary,
  LogisticsKit,
  WarehouseLocation,
} from '@portalone/shared';
import {
  COMPANY_UNIT_TYPE_LABELS,
  formatEquipmentListLabel,
} from '@portalone/shared';
import {
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Eye,
  FileText,
  Layers,
  List,
  Loader2,
  Lock,
  Minus,
  PackageCheck,
  Plus,
  Search,
  Trash2,
  Truck,
  X,
} from 'lucide-react';

import { Link, useParams } from 'react-router-dom';
import {
  LogisticsAllocationStatusBadge,
  LogisticsUnitBadge,
} from '@/components/logistics/logistics-common';
import { EquipmentListsPanel } from '@/components/logistics/equipment-lists-panel';
import {
  EventLifecycleBadge,
  EventOperationalTags,
} from '@/components/events/event-lifecycle-badge';
import { EventEquipmentListPrintView } from '@/components/events/event-equipment-list-print-view';
import {
  LogisticsDemandDialog,
  LogisticsDemandEditDialog,
  LogisticsKitApplyDialog,
  LogisticsWindowDialog,
} from '@/components/logistics/logistics-dialogs';
import {
  LogisticsAvailabilityDialog,
  type LogisticsAvailabilityTarget,
} from '@/components/logistics/logistics-availability-dialog';
import { ActionConfirmDialog } from '@/components/ui/action-confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useValidationAlert } from '@/components/ui/floating-alert';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import {
  SearchableSelect,
  type SearchableSelectOption,
} from '@/components/ui/searchable-select';
import {
  AvailabilityBadge,
  CategoryPill,
  EventCallSheetHeader,
  PhysicalWarehouseChip,
  RomaneioPackingSheet,
  StudioEmptyState,
  StudioSlidingTabs,
} from '@/components/warehouse/studio-primitives';
import {
  WarehouseIntegrityBadge,
  WarehouseModelImage,
} from '@/components/warehouse/warehouse-common';
import {
  categoryOption,
  renderCategoryOption,
} from '@/components/warehouse/warehouse-search-options';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  applyLogisticsKit,
  createLogisticsDemand,
  deleteLogisticsDemand,
  deleteLogisticsKitGroup,
  getEventEquipmentLists,
  getLogisticsEvent,
  listCompanyUnits,
  listLogisticsCatalogModels,
  listLogisticsKits,
  listLogisticsCatalogCaseModels,
  listLogisticsCatalogCategories,
  listLogisticsCatalogItemModels,
  reopenEventEquipmentList,
  sendEventEquipmentList,
  updateLogisticsDemand,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

type TabId = 'list' | 'tracking' | 'romaneio';
type CatalogSubTab = 'kits' | 'equipment_cases';
type DemandViewTab = 'groups' | 'full';
type DemandModelCodeIndex = {
  items: Record<string, string[]>;
  cases: Record<string, string[]>;
};

const EMPTY_DEMAND_CODE_INDEX: DemandModelCodeIndex = {
  items: {},
  cases: {},
};

function normalizeDemandText(value: string): string {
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

function demandItemName(demand: LogisticsDemand): string {
  return demand.itemModelName ?? demand.caseModelName ?? 'Item';
}

function demandCategoryFilterValue(demand: LogisticsDemand): string {
  if (demand.categoryId) return `id:${demand.categoryId}`;
  if (demand.categoryName) return `name:${demand.categoryName}`;
  return '';
}

function demandCodeValues(
  demand: LogisticsDemand,
  codeIndex: DemandModelCodeIndex,
): string[] {
  const values: string[] = [];
  if (demand.itemModelId) {
    values.push(...(codeIndex.items[demand.itemModelId] ?? []));
  }
  if (demand.caseModelId) {
    values.push(...(codeIndex.cases[demand.caseModelId] ?? []));
  }
  return [...new Set(values)];
}

function catalogModelQuantityKey(
  model: Pick<LogisticsCatalogModel, 'id' | 'targetType'>,
): string {
  return `${model.targetType === 'CASE_MODEL' ? 'case' : 'equipment'}:${model.id}`;
}

function sortCatalogModels(
  models: LogisticsCatalogModel[],
): LogisticsCatalogModel[] {
  return [...models].sort(
    (left, right) =>
      left.name.localeCompare(right.name, 'pt-BR', {
        sensitivity: 'base',
      }) ||
      left.targetType.localeCompare(right.targetType) ||
      left.id.localeCompare(right.id),
  );
}

function clampQuantity(value: number, min: number, max: number): number {
  const safeMax = Math.max(min, Math.trunc(max));
  const parsed = Number.isFinite(value) ? Math.trunc(value) : min;
  return Math.min(safeMax, Math.max(min, parsed));
}

function catalogModelAvailableQuantity(model: LogisticsCatalogModel): number {
  return Math.max(
    0,
    model.availableQuantity ??
      model.availableToAdd ??
      Math.max(0, model.availableForEvent - model.requestedQuantity),
  );
}

function catalogKitAvailableQuantity(kit: LogisticsKit): number {
  return Math.max(
    0,
    kit.availableKitsInWindow ??
      kit.availableForEvent ??
      kit.maxPhysicalKits,
  );
}

function demandMaximumQuantity(demand: LogisticsDemand): number {
  const additionalAvailable = Math.max(
    0,
    demand.availableToAdd ??
      Math.max(0, demand.availableForEvent - demand.quantity),
  );
  return Math.max(
    demand.quantity,
    Math.min(999, demand.quantity + additionalAvailable),
  );
}

function isTerminal(event: LogisticsEventSummary): boolean {
  return event.status === 'FINALIZADO' || event.status === 'CANCELADO';
}

function DemandQuantityStepper({
  demand,
  maxQuantity,
  disabled,
  onStep,
  onCommit,
}: {
  demand: LogisticsDemand;
  maxQuantity: number;
  disabled: boolean;
  onStep: (delta: number) => void;
  onCommit: (quantity: number) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState(String(demand.quantity));
  const focusedRef = useRef(false);
  const itemName = demand.itemModelName ?? demand.caseModelName ?? 'Item';

  useEffect(() => {
    if (!focusedRef.current) {
      setDraft(String(demand.quantity));
      return;
    }
    setDraft((current) => {
      if (current.trim() === '') return current;
      const parsed = Number(current);
      if (!Number.isFinite(parsed)) return String(demand.quantity);
      return String(clampQuantity(parsed, 0, maxQuantity));
    });
  }, [demand.quantity, maxQuantity]);

  function handleBlur() {
    focusedRef.current = false;
    const raw = draft.trim();
    const parsed = raw === '' ? 0 : Number(raw);
    const next = clampQuantity(
      Number.isFinite(parsed) ? parsed : demand.quantity,
      0,
      maxQuantity,
    );
    setDraft(String(next));
    if (next !== demand.quantity) {
      void onCommit(next).then((ok) => {
        if (!ok) setDraft(String(demand.quantity));
      });
    }
  }

  return (
    <div className="inline-flex shrink-0 items-center rounded-lg border border-zinc-200 bg-[#faf9f6] p-0.5">
      <button
        type="button"
        disabled={disabled || demand.quantity <= 0}
        onClick={() => onStep(-1)}
        className="flex size-11 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40 md:size-7"
        aria-label={`Diminuir demanda de ${itemName}`}
      >
        <Minus className="size-3.5" />
      </button>
      <Input
        type="number"
        min={0}
        max={maxQuantity}
        step={1}
        inputMode="numeric"
        value={draft}
        disabled={disabled}
        onFocus={() => {
          focusedRef.current = true;
        }}
        onChange={(event) => {
          const raw = event.target.value;
          if (raw.trim() === '') {
            setDraft('');
            return;
          }
          const parsed = Number(raw);
          if (!Number.isFinite(parsed)) return;
          setDraft(String(clampQuantity(parsed, 0, maxQuantity)));
        }}
        onBlur={handleBlur}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        className="sv-stencil h-11 w-10 min-w-0 rounded-md border-0 bg-transparent px-0.5 text-center text-xs font-bold shadow-none focus-visible:ring-0 md:h-7 md:w-9 md:text-xs [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        aria-label={`Quantidade da demanda de ${itemName}`}
        data-demand-quantity-input={demand.id}
      />
      <button
        type="button"
        disabled={
          disabled || demand.quantity >= maxQuantity || demand.quantity >= 999
        }
        onClick={() => onStep(1)}
        title={
          demand.quantity >= maxQuantity
            ? `Limite disponível: ${maxQuantity} un.`
            : undefined
        }
        className="flex size-11 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40 md:size-7"
        aria-label={`Aumentar demanda de ${itemName}`}
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}

function DemandItemsTable({ children }: { children: ReactNode }) {
  return (
    <div className="min-w-0 overflow-x-hidden">
      <table
        data-demands-table="true"
        className="block w-full min-w-0 border-collapse text-left md:table md:table-fixed"
      >
        <colgroup className="hidden md:table-column-group">
          <col />
          <col className="w-[68px]" />
          <col className="w-[128px]" />
          <col className="w-[88px]" />
        </colgroup>
        <thead className="hidden md:table-header-group">
          <tr className="border-b border-zinc-200/80 bg-[#faf9f6] text-[9px] font-bold tracking-wider text-zinc-500 uppercase">
            <th scope="col" className="px-3 py-1.5 font-semibold">
              Item
            </th>
            <th scope="col" className="px-1.5 py-1.5 text-center font-semibold">
              Disp.
            </th>
            <th scope="col" className="px-1.5 py-1.5 text-center font-semibold">
              Qtd.
            </th>
            <th scope="col" className="px-2 py-1.5 text-right font-semibold">
              Ações
            </th>
          </tr>
        </thead>
        <tbody className="block min-w-0 divide-y divide-zinc-100 md:table-row-group">
          {children}
        </tbody>
      </table>
    </div>
  );
}

function DemandGroupSection({
  groupId,
  isKit,
  open,
  onToggle,
  toggleDisabled = false,
  icon,
  title,
  lineCount,
  countTitle,
  actions,
  children,
}: {
  groupId: string;
  isKit: boolean;
  open: boolean;
  onToggle: () => void;
  toggleDisabled?: boolean;
  icon: ReactNode;
  title: string;
  lineCount: number;
  countTitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      data-kit-group={isKit ? groupId : undefined}
      data-loose-group={isKit ? undefined : 'true'}
      data-demand-group={isKit ? 'kit' : 'loose'}
      className="min-w-0 overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-xs"
    >
      <div className="flex min-w-0 items-center gap-1.5 border-b border-zinc-200/70 bg-[#faf9f6]/90 px-2 py-0.5">
        <button
          type="button"
          onClick={onToggle}
          disabled={toggleDisabled}
          aria-expanded={open}
          data-demand-group-toggle={isKit ? 'kit' : 'loose'}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 rounded-lg px-1 py-1 text-left transition-colors hover:text-zinc-950 focus-visible:ring-2 focus-visible:ring-amber-400/50 focus-visible:outline-none disabled:cursor-default md:min-h-8"
        >
          <ChevronDown
            className={cn(
              'size-3.5 shrink-0 text-zinc-500 transition-transform duration-200',
              open && 'rotate-180 text-amber-600',
            )}
          />
          <span className="shrink-0 text-amber-600">{icon}</span>
          <span
            title={title}
            className="min-w-0 flex-1 truncate text-xs font-bold text-zinc-900"
          >
            {title}
          </span>
          <span
            data-demand-group-line-count={lineCount}
            title={countTitle}
            className="sv-stencil shrink-0 rounded-full border border-zinc-200/80 bg-white px-1.5 py-0.5 text-[10px] leading-none font-semibold text-zinc-600"
          >
            {lineCount} linha(s)
          </span>
        </button>
        {actions ? (
          <div className="flex shrink-0 items-center">{actions}</div>
        ) : null}
      </div>
      {open ? <div className="min-w-0">{children}</div> : null}
    </section>
  );
}

function ReadonlyAllocationSnapshot({
  allocation,
}: {
  allocation: LogisticsAllocation;
}) {
  const hasChildren = allocation.children.length > 0;

  if (!hasChildren) {
    return (
      <p className="mt-3 rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-3 text-xs text-zinc-500">
        Sem equipamentos registrados no snapshot deste case.
      </p>
    );
  }

  return (
    <div className="mt-3 space-y-3 border-t border-zinc-200/80 pt-3">
      {hasChildren ? (
        <div className="space-y-1.5">
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
            Equipamentos no Case ({allocation.children.length})
          </p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {allocation.children.map((child: LogisticsAllocationBase) => (
              <div
                key={child.id}
                className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-[#faf9f6] px-2.5 py-2"
              >
                <div className="min-w-0">
                  <p className="sv-stencil text-xs font-bold text-zinc-900">
                    {child.entityCode}
                  </p>
                  <p className="truncate text-[11px] text-zinc-500">
                    {child.modelName}
                    {child.damageNotes ? ` · ${child.damageNotes}` : ''}
                  </p>
                </div>
                <LogisticsAllocationStatusBadge status={child.status} />
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ReadonlyAllocationCard({
  allocation,
}: {
  allocation: LogisticsAllocation;
}) {
  const [expanded, setExpanded] = useState(false);
  const isCase = allocation.entityType === 'CASE';

  return (
    <div
      data-allocation-id={allocation.id}
      className="sv-surface min-w-0 rounded-2xl p-3.5 sm:p-4"
    >
      <div className="flex min-w-0 items-start gap-3">
        <WarehouseModelImage
          path={allocation.thumbPath}
          alt={allocation.modelName}
          className="size-11 rounded-xl"
          icon={isCase ? 'case' : 'item'}
        />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="sv-stencil text-xs font-bold text-zinc-900">
              {allocation.entityCode}
            </span>
            {allocation.caseNickname ? (
              <span className="text-xs font-medium text-zinc-600">
                ({allocation.caseNickname})
              </span>
            ) : null}
            <LogisticsAllocationStatusBadge status={allocation.status} />
            {isCase && allocation.integrityStatus ? (
              <WarehouseIntegrityBadge status={allocation.integrityStatus} />
            ) : null}
            {allocation.categoryName ? (
              <CategoryPill
                name={allocation.categoryName}
                color={allocation.categoryColor}
              />
            ) : null}
          </div>

          <p className="truncate text-xs font-semibold text-zinc-800">
            {allocation.modelName}
          </p>

          <PhysicalWarehouseChip warehouse={allocation.warehouse} />

          {allocation.damageNotes ? (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">
              <strong>Avaria:</strong> {allocation.damageNotes}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-zinc-500">
            {allocation.checkedOutAt ? (
              <span>
                Saída: <strong>{formatDateTime(allocation.checkedOutAt)}</strong>
              </span>
            ) : null}
            {allocation.checkedInAt ? (
              <span>
                Retorno: <strong>{formatDateTime(allocation.checkedInAt)}</strong>
              </span>
            ) : null}
          </div>
        </div>

        {isCase ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 rounded-xl"
            onClick={() => setExpanded((current) => !current)}
            aria-label={
              expanded
                ? `Recolher conteúdo de ${allocation.entityCode}`
                : `Expandir conteúdo de ${allocation.entityCode}`
            }
            aria-expanded={expanded}
          >
            {expanded ? (
              <>
                <ChevronUp className="size-4" />
                <span className="hidden sm:inline">Ocultar</span>
              </>
            ) : (
              <>
                <ChevronDown className="size-4" />
                <span className="hidden sm:inline">Conteúdo</span>
              </>
            )}
          </Button>
        ) : null}
      </div>

      {isCase && expanded ? (
        <ReadonlyAllocationSnapshot allocation={allocation} />
      ) : null}
    </div>
  );
}

function LogisticsCatalogBuilder({
  eventId,
  refreshKey,
  busy,
  locked = false,
  onOpenDemandModal,
  onOpenKitModal,
  onQuickAddModel,
  onQuickApplyKit,
}: {
  eventId: string;
  refreshKey: number;
  busy: string | null;
  locked?: boolean;
  onOpenDemandModal: () => void;
  onOpenKitModal: () => void;
  onQuickAddModel: (
    model: LogisticsCatalogModel,
    quantity: number,
  ) => Promise<void>;
  onQuickApplyKit: (kit: LogisticsKit, multiplier: number) => Promise<void>;
}) {
  const [subTab, setSubTab] = useState<CatalogSubTab>('equipment_cases');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] =
    useState<SearchableSelectOption | null>(null);
  const [unitId, setUnitId] = useState('');
  const [units, setUnits] = useState<WarehouseLocation[]>([]);

  const [kits, setKits] = useState<LogisticsKit[]>([]);
  const [models, setModels] = useState<LogisticsCatalogModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draftQuantities, setDraftQuantities] = useState<
    Record<string, number>
  >({});
  const [availabilityTarget, setAvailabilityTarget] =
    useState<LogisticsAvailabilityTarget | null>(null);

  useEffect(() => {
    let active = true;
    listCompanyUnits({ isActive: 'true', hasWarehouse: true })
      .then((rows) => {
        if (!active) return;
        setUnits(
          [...rows].sort((left, right) => {
            if (left.unitType !== right.unitType) {
              if (left.unitType === 'MATRIZ') return -1;
              if (right.unitType === 'MATRIZ') return 1;
            }
            return left.name.localeCompare(right.name, 'pt-BR', {
              sensitivity: 'base',
            });
          }),
        );
      })
      .catch(() => {
        if (active) setUnits([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadCatalog = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      if (subTab === 'kits') {
        const loadedKits = await listLogisticsKits({
          eventId,
          q: debouncedSearch.trim() || undefined,
          categoryId: categoryId ?? undefined,
          unitId: unitId || undefined,
          isActive: 'true',
          limit: 40,
        });
        setKits(loadedKits);
      } else {
        const sharedFilters = {
          q: debouncedSearch.trim() || undefined,
          categoryId: categoryId ?? undefined,
          unitId: unitId || undefined,
          limit: 40,
        };
        const [itemModels, caseModels] = await Promise.all([
          listLogisticsCatalogModels(eventId, {
            targetType: 'ITEM_MODEL',
            ...sharedFilters,
          }),
          listLogisticsCatalogModels(eventId, {
            targetType: 'CASE_MODEL',
            ...sharedFilters,
          }),
        ]);
        setModels(sortCatalogModels([...caseModels, ...itemModels]));
      }
    } catch (caught) {
      if (!silent) setError(getErrorMessage(caught));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [eventId, subTab, debouncedSearch, categoryId, unitId]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const loadCatalogRef = useRef(loadCatalog);
  useEffect(() => {
    loadCatalogRef.current = loadCatalog;
  });
  const catalogRefreshMountedRef = useRef(false);
  useEffect(() => {
    if (!catalogRefreshMountedRef.current) {
      catalogRefreshMountedRef.current = true;
      return;
    }
    void loadCatalogRef.current(true);
  }, [refreshKey]);

  useEffect(() => {
    setDraftQuantities((current) => {
      const next = { ...current };
      let changed = false;

      for (const model of models) {
        const key = catalogModelQuantityKey(model);
        const available = catalogModelAvailableQuantity(model);
        const desired =
          available <= 0
            ? 0
            : clampQuantity(current[key] ?? 1, 1, available);
        if (next[key] !== desired) {
          next[key] = desired;
          changed = true;
        }
      }

      for (const kit of kits) {
        const key = `kit:${kit.id}`;
        const available = Math.min(99, catalogKitAvailableQuantity(kit));
        const desired =
          available <= 0
            ? 0
            : clampQuantity(current[key] ?? 1, 1, available);
        if (next[key] !== desired) {
          next[key] = desired;
          changed = true;
        }
      }

      return changed ? next : current;
    });
  }, [models, kits]);

  function effectiveQuantity(key: string, max: number): number {
    if (max <= 0) return 0;
    return clampQuantity(draftQuantities[key] ?? 1, 1, max);
  }

  function setDraftQuantity(key: string, value: number) {
    setDraftQuantities((current) => ({ ...current, [key]: value }));
  }

  return (
    <section
      data-logistics-catalog="true"
      className="sv-surface flex min-w-0 flex-col space-y-3.5 rounded-3xl p-4 sm:p-5"
    >
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="sv-eyebrow">CATÁLOGO DISPONÍVEL NO PERÍODO</p>
          <h2 className="mt-0.5 text-base font-bold break-words text-zinc-900 sm:text-lg">
            Adicionar à Lista de equipamentos
          </h2>
        </div>
        <div className="flex min-w-0 flex-wrap gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-xl"
            onClick={onOpenDemandModal}
            disabled={Boolean(busy) || locked}
          >
            <Plus className="size-3.5" />
            Com Observação
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-xl"
            onClick={onOpenKitModal}
            disabled={Boolean(busy) || locked}
          >
            <Layers className="size-3.5" />
            Aplicar Kit de equipamentos
          </Button>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Tipos do catálogo de reserva"
        className="grid grid-cols-2 gap-1 rounded-2xl border border-zinc-200/80 bg-[#efede7]/85 p-1"
      >
        {(
          [
            { id: 'kits' as const, label: 'Kits de equipamentos', icon: Layers },
            {
              id: 'equipment_cases' as const,
              label: 'Equipamentos e Cases',
              icon: Briefcase,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-catalog-subtab={item.id}
              onClick={() => setSubTab(item.id)}
              className={cn(
                'inline-flex min-h-10 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-center text-[10px] leading-3 font-semibold transition-all sm:flex-row sm:gap-1.5 sm:px-2 sm:text-xs',
                active
                  ? 'bg-white text-zinc-900 shadow-2xs ring-1 ring-zinc-900/10'
                  : 'text-zinc-600 hover:text-zinc-900',
              )}
            >
              <Icon className="size-3.5 shrink-0 text-amber-600" />
              <span className="leading-tight break-words whitespace-normal">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      {locked ? (
        <div className="flex items-start gap-2 rounded-2xl border border-sky-200/90 bg-sky-50/70 p-3 text-xs text-sky-950">
          <Lock className="mt-0.5 size-4 shrink-0 text-sky-600" />
          <p>
            O catálogo está bloqueado enquanto a lista aguarda o início da
            separação no Armazém. Use <strong>Editar lista</strong> para
            reabrir a lista antes de alterar as Demandas Planejadas.
          </p>
        </div>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="relative min-w-0 sm:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={
              subTab === 'kits'
                ? 'Buscar kit por código (ex.: 1 ou 00004), nome ou descrição...'
                : 'Buscar case ou equipamento por código (ex.: 1 ou 00001), nome ou categoria...'
            }
            className="rounded-xl bg-white pl-9"
            aria-label="Buscar no catálogo do período"
          />
        </div>

        <SearchableSelect
          value={categoryId}
          selectedOption={selectedCategory}
          onChange={(value, option) => {
            setCategoryId(value);
            setSelectedCategory(option ?? null);
          }}
          placeholder="Todas as categorias"
          searchPlaceholder="Filtrar categoria..."
          allowClear
          loadOptions={async (query) => {
            const categories = await listLogisticsCatalogCategories();
            const normalized = query.trim().toLowerCase();
            const filtered = categories.filter(
              (item) =>
                !normalized ||
                `${item.name} ${item.prefix}`
                  .toLowerCase()
                  .includes(normalized),
            );
            return {
              options: filtered.map(categoryOption),
              hasMore: false,
            };
          }}
          renderOption={renderCategoryOption}
          aria-label="Filtrar catálogo por categoria"
        />

        <Select
          id="logistics-catalog-unit-filter"
          value={unitId}
          onChange={(event) => setUnitId(event.target.value)}
          aria-label="Filtrar catálogo do período por unidade"
          className="rounded-xl bg-white"
        >
          <option value="">Todas as unidades</option>
          {units.map((unit) => (
            <option key={unit.id} value={unit.id}>
              {unit.name} · {COMPANY_UNIT_TYPE_LABELS[unit.unitType]}
            </option>
          ))}
        </Select>
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="flex items-center justify-center py-10 text-xs text-zinc-500">
          <Loader2 className="mr-2 size-4 animate-spin text-amber-600" />
          Calculando disponibilidade no período...
        </div>
      ) : subTab === 'kits' ? (
        kits.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-6 text-center text-xs text-zinc-500">
            Nenhum Kit de equipamentos ativo encontrado para os filtros
            selecionados.
          </div>
        ) : (
          <div className="sv-subtle-scroll max-h-[560px] min-w-0 space-y-2.5 overflow-y-auto pr-1">
            {kits.map((kit) => {
              const qtyKey = `kit:${kit.id}`;
              const available = catalogKitAvailableQuantity(kit);
              const maxMultiplier = Math.min(99, available);
              const unavailable = maxMultiplier <= 0;
              const qty = effectiveQuantity(qtyKey, maxMultiplier);
              const actionKey = `kit:${kit.id}`;
              return (
                <div
                  key={kit.id}
                  data-catalog-kit-row={kit.id}
                  data-catalog-kit-unit={kit.unitId ?? ''}
                  data-catalog-available={available}
                  data-catalog-has-unavailability={
                    kit.hasUnavailability ? 'true' : 'false'
                  }
                  className={cn(
                    'min-w-0 rounded-2xl border border-zinc-200/90 bg-[#faf9f6] p-3.5 transition-colors hover:border-amber-300',
                    unavailable && 'border-rose-200/90 bg-rose-50/30',
                  )}
                >
                  <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span
                          data-catalog-kit-code={kit.code}
                          className="sv-stencil shrink-0 rounded-full border border-amber-300/80 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900"
                        >
                          {kit.code}
                        </span>
                        <p
                          title={kit.name}
                          className="min-w-0 break-words text-sm font-bold text-zinc-900"
                        >
                          {kit.name}
                        </p>
                        {kit.categoryName ? (
                          <CategoryPill
                            name={kit.categoryName}
                            color={kit.categoryColor}
                          />
                        ) : null}
                        <LogisticsUnitBadge
                          unitName={kit.unitName}
                          unitType={kit.unitType}
                        />
                      </div>
                      <p className="text-[11px] break-words text-zinc-500">
                        {kit.items.length} componente(s):{' '}
                        {kit.items
                          .map(
                            (item) =>
                              `${item.quantity}x ${
                                item.itemModelName ?? item.caseModelName
                              }`,
                          )
                          .join(' · ')}
                      </p>
                      {kit.limitingItems &&
                      kit.limitingItems.length > 0 &&
                      available === 0 ? (
                        <p className="text-[11px] font-medium break-words text-rose-700">
                          Sem saldo na janela:{' '}
                          {kit.limitingItems
                            .map(
                              (item) =>
                                `${item.modelName} (disp.: ${item.availableToAdd}, kit de equipamentos exige: ${item.requiredPerKit})`,
                            )
                            .join(' · ')}
                        </p>
                      ) : null}
                    </div>
                    {available === 0 ? (
                      <Badge variant="destructive" className="text-[11px]">
                        Indisponível na janela
                      </Badge>
                    ) : (
                      <AvailabilityBadge
                        available={available}
                        label="disponíveis na janela"
                      />
                    )}
                  </div>

                  <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-zinc-200/70 pt-2.5">
                    <div className="inline-flex shrink-0 items-center rounded-xl border border-zinc-200 bg-white p-0.5">
                      <button
                        type="button"
                        disabled={
                          Boolean(busy) ||
                          locked ||
                          unavailable ||
                          qty <= 1
                        }
                        onClick={() =>
                          setDraftQuantity(
                            qtyKey,
                            clampQuantity(qty - 1, 1, maxMultiplier),
                          )
                        }
                        className="flex size-11 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 md:size-8"
                        aria-label={`Diminuir multiplicador de ${kit.name}`}
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <Input
                        type="number"
                        min={unavailable ? 0 : 1}
                        max={maxMultiplier}
                        step={1}
                        inputMode="numeric"
                        value={qty}
                        disabled={Boolean(busy) || locked || unavailable}
                        onChange={(event) => {
                          const raw = event.target.value;
                          if (unavailable) {
                            setDraftQuantity(qtyKey, 0);
                            return;
                          }
                          if (raw.trim() === '') {
                            setDraftQuantity(qtyKey, 1);
                            return;
                          }
                          const parsed = Number(raw);
                          if (!Number.isFinite(parsed)) return;
                          setDraftQuantity(
                            qtyKey,
                            clampQuantity(parsed, 1, maxMultiplier),
                          );
                        }}
                        className={cn(
                          'sv-stencil h-11 w-12 rounded-lg border-0 bg-transparent px-1 text-center text-xs font-bold shadow-none focus-visible:ring-0 md:h-8',
                          unavailable && 'text-rose-700',
                        )}
                        aria-label={`Multiplicador de ${kit.name}`}
                        data-catalog-kit-quantity={kit.id}
                      />
                      <button
                        type="button"
                        disabled={
                          Boolean(busy) ||
                          locked ||
                          unavailable ||
                          qty >= maxMultiplier
                        }
                        onClick={() =>
                          setDraftQuantity(
                            qtyKey,
                            clampQuantity(qty + 1, 1, maxMultiplier),
                          )
                        }
                        className="flex size-11 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 md:size-8"
                        aria-label={`Aumentar multiplicador de ${kit.name}`}
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>

                    {kit.hasUnavailability ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-11 min-w-0 rounded-xl md:min-h-8"
                        data-availability-breakdown-trigger={`KIT:${kit.id}`}
                        onClick={() =>
                          setAvailabilityTarget({
                            targetType: 'KIT',
                            targetId: kit.id,
                            name: kit.name,
                          })
                        }
                      >
                        <Eye className="size-3.5" />
                        Ver onde está
                      </Button>
                    ) : null}

                    <Button
                      type="button"
                      size="sm"
                      className="min-w-0 rounded-xl"
                      disabled={
                        Boolean(busy) ||
                        locked ||
                        unavailable ||
                        kit.items.length === 0 ||
                        qty < 1
                      }
                      onClick={() => void onQuickApplyKit(kit, qty)}
                    >
                      {busy === actionKey ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Layers className="size-3.5" />
                      )}
                      Aplicar Kit de equipamentos
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : models.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-6 text-center text-xs text-zinc-500">
          Nenhum modelo encontrado para os filtros selecionados.
        </div>
      ) : (
        <div className="sv-subtle-scroll max-h-[560px] min-w-0 space-y-2 overflow-y-auto pr-1">
          {models.map((model) => {
            const qtyKey = catalogModelQuantityKey(model);
            const available = catalogModelAvailableQuantity(model);
            const unavailable = available <= 0;
            const qty = effectiveQuantity(qtyKey, available);
            const actionKey = `model:${model.targetType}:${model.id}`;
            return (
              <div
                key={`${model.targetType}:${model.id}`}
                data-catalog-model-row={model.id}
                data-catalog-model-type={model.targetType}
                data-catalog-model-unit={model.unitId ?? ''}
                data-catalog-available={available}
                data-catalog-has-unavailability={
                  model.hasUnavailability ? 'true' : 'false'
                }
                className={cn(
                  'flex min-w-0 flex-col gap-2.5 rounded-2xl border border-zinc-200/90 bg-[#faf9f6] p-3 transition-colors hover:border-amber-300 sm:flex-row sm:items-center sm:justify-between',
                  unavailable && 'border-rose-200/90 bg-rose-50/30',
                )}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <WarehouseModelImage
                    path={model.thumbPath}
                    alt={model.name}
                    className="size-11 rounded-xl"
                    icon={model.targetType === 'CASE_MODEL' ? 'case' : 'item'}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <p
                        title={model.name}
                        className="min-w-0 text-sm font-semibold break-words text-zinc-900"
                      >
                        {model.name}
                      </p>
                      {model.targetType === 'CASE_MODEL' ? (
                        <Badge
                          variant="outline"
                          className="gap-1 text-[10px]"
                        >
                          <Briefcase className="size-3" />
                          Case
                        </Badge>
                      ) : null}
                      {!model.trackByAsset ? (
                        <Badge variant="warning" className="text-[10px]">
                          Por quantidade
                        </Badge>
                      ) : null}
                    </div>
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      {model.categoryName ? (
                        <CategoryPill
                          name={model.categoryName}
                          color={model.categoryColor}
                        />
                      ) : null}
                      <LogisticsUnitBadge
                        unitName={model.unitName}
                        unitType={model.unitType}
                      />
                      <AvailabilityBadge
                        available={available}
                        total={model.operationalStock}
                      />
                      {unavailable ? (
                        <Badge variant="destructive" className="text-[10px]">
                          Indisponível no período
                        </Badge>
                      ) : null}
                      {model.requestedQuantity > 0 ? (
                        <span className="sv-stencil rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          Na lista: {model.requestedQuantity}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="flex min-w-0 shrink-0 flex-wrap items-center justify-end gap-1.5">
                  <div className="inline-flex shrink-0 items-center rounded-xl border border-zinc-200 bg-white p-0.5">
                    <button
                      type="button"
                      disabled={
                        Boolean(busy) ||
                        locked ||
                        unavailable ||
                        qty <= 1
                      }
                      onClick={() =>
                        setDraftQuantity(
                          qtyKey,
                          clampQuantity(qty - 1, 1, available),
                        )
                      }
                      className="flex size-11 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 md:size-8"
                      aria-label={`Diminuir quantidade de ${model.name}`}
                    >
                      <Minus className="size-3.5" />
                    </button>
                    <Input
                      type="number"
                      min={unavailable ? 0 : 1}
                      max={available}
                      step={1}
                      inputMode="numeric"
                      value={qty}
                      disabled={Boolean(busy) || locked || unavailable}
                      onChange={(event) => {
                        const raw = event.target.value;
                        if (unavailable) {
                          setDraftQuantity(qtyKey, 0);
                          return;
                        }
                        if (raw.trim() === '') {
                          setDraftQuantity(qtyKey, 1);
                          return;
                        }
                        const parsed = Number(raw);
                        if (!Number.isFinite(parsed)) return;
                        setDraftQuantity(
                          qtyKey,
                          clampQuantity(parsed, 1, available),
                        );
                      }}
                      className={cn(
                        'sv-stencil h-11 w-12 rounded-lg border-0 bg-transparent px-1 text-center text-xs font-bold shadow-none focus-visible:ring-0 md:h-8',
                        unavailable && 'text-rose-700',
                      )}
                      aria-label={`Quantidade de ${model.name}`}
                      data-catalog-model-quantity={model.id}
                    />
                    <button
                      type="button"
                      disabled={
                        Boolean(busy) ||
                        locked ||
                        unavailable ||
                        qty >= available
                      }
                      onClick={() =>
                        setDraftQuantity(
                          qtyKey,
                          clampQuantity(qty + 1, 1, available),
                        )
                      }
                      className="flex size-11 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 md:size-8"
                      aria-label={`Aumentar quantidade de ${model.name}`}
                    >
                      <Plus className="size-3.5" />
                    </button>
                  </div>

                  {model.hasUnavailability ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-11 min-w-0 rounded-xl md:min-h-8"
                      data-availability-breakdown-trigger={`${model.targetType}:${model.id}`}
                      onClick={() =>
                        setAvailabilityTarget({
                          targetType: model.targetType,
                          targetId: model.id,
                          name: model.name,
                        })
                      }
                    >
                      <Eye className="size-3.5" />
                      Ver onde está
                    </Button>
                  ) : null}

                  <Button
                    type="button"
                    size="sm"
                    className="min-w-0 rounded-xl"
                    disabled={
                      Boolean(busy) ||
                      locked ||
                      unavailable ||
                      qty < 1
                    }
                    title={
                      unavailable
                        ? 'Sem disponibilidade no período'
                        : undefined
                    }
                    onClick={() => void onQuickAddModel(model, qty)}
                  >
                    {busy === actionKey ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Plus className="size-3.5" />
                    )}
                    Adicionar
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <LogisticsAvailabilityDialog
        open={Boolean(availabilityTarget)}
        onOpenChange={(open) => {
          if (!open) setAvailabilityTarget(null);
        }}
        eventId={eventId}
        target={availabilityTarget}
        refreshKey={refreshKey}
      />
    </section>
  );
}

export function LogisticsEventPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { showValidationAlert } = useValidationAlert();
  const [detail, setDetail] = useState<LogisticsEventDetailResponse | null>(
    null,
  );
  const [listsData, setListsData] = useState<EquipmentListsResponse | null>(
    null,
  );
  const [listsLoading, setListsLoading] = useState(true);
  const [printList, setPrintList] = useState<EquipmentList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>('list');
  const [busy, setBusy] = useState<string | null>(null);
  const [catalogRefreshKey, setCatalogRefreshKey] = useState(0);
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<string, boolean>
  >({});
  const [demandView, setDemandView] = useState<DemandViewTab>('groups');
  const [demandSearch, setDemandSearch] = useState('');
  const [demandCategoryId, setDemandCategoryId] = useState('');
  const [warehouseCategories, setWarehouseCategories] = useState<
    Array<{ id: string; name: string; isActive: boolean }>
  >([]);
  const [demandCodeIndex, setDemandCodeIndex] =
    useState<DemandModelCodeIndex>(EMPTY_DEMAND_CODE_INDEX);

  const [demandDialog, setDemandDialog] = useState(false);
  const [kitDialog, setKitDialog] = useState(false);
  const [windowDialog, setWindowDialog] = useState(false);
  const [editDemand, setEditDemand] = useState<LogisticsDemand | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    | { kind: 'delete-demand'; demand: LogisticsDemand }
    | { kind: 'delete-group'; groupId: string }
    | { kind: 'send-list'; message: string; label: string }
    | null
  >(null);

  const load = useCallback(async (silent = false) => {
    if (!eventId) return;
    if (!silent) {
      setLoading(true);
      setListsLoading(true);
      setError(null);
    }
    try {
      const [response, listsResponse] = await Promise.all([
        getLogisticsEvent(eventId),
        getEventEquipmentLists(eventId),
      ]);
      setDetail(response);
      setListsData(listsResponse);
      setCatalogRefreshKey((current) => current + 1);
    } catch (caught) {
      if (!silent) setError(getErrorMessage(caught));
    } finally {
      if (!silent) {
        setLoading(false);
        setListsLoading(false);
      }
    }
  }, [eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!eventId) return;
    let active = true;
    void Promise.all([
      listLogisticsCatalogCategories(),
      listLogisticsCatalogItemModels({ isActive: 'all', limit: 100 }),
      listLogisticsCatalogCaseModels({ isActive: 'all', limit: 100 }),
    ])
      .then(([categories, itemModels, caseModels]) => {
        if (!active) return;
        setWarehouseCategories(
          categories.map((category) => ({
            id: category.id,
            name: category.name,
            isActive: category.isActive,
          })),
        );
        const itemCodes: Record<string, string[]> = {};
        for (const model of itemModels) {
          const codes = [
            model.modelCode?.trim() ?? '',
            model.categoryPrefix?.trim() ?? '',
          ].filter(Boolean);
          if (codes.length > 0) {
            itemCodes[model.id] = [...new Set(codes)];
          }
        }
        const caseCodes: Record<string, string[]> = {};
        for (const model of caseModels) {
          const codes = [
            model.codePrefix?.trim() ?? '',
            model.categoryPrefix?.trim() ?? '',
          ].filter(Boolean);
          if (codes.length > 0) {
            caseCodes[model.id] = [...new Set(codes)];
          }
        }
        setDemandCodeIndex({ items: itemCodes, cases: caseCodes });
      })
      .catch(() => {
        if (!active) return;
        setWarehouseCategories([]);
        setDemandCodeIndex(EMPTY_DEMAND_CODE_INDEX);
      });
    return () => {
      active = false;
    };
  }, [eventId]);

  useRealtimeSubscription({
    domains: [
      'equipment_lists',
      'logistics_events',
      'logistics_team',
      'events',
      'contracts',
      'warehouse',
      'warehouse_inventory',
      'maintenance',
      'settings',
    ],
    onEvent: () => {
      void load(true);
    },
  });

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const windowDefined = Boolean(
    detail?.event.logisticsDepartureAt && detail?.event.logisticsReturnAt,
  );
  const terminal = detail ? isTerminal(detail.event) : false;
  const canManage = detail?.canManage ?? false;
  const lists = listsData?.lists ?? [];
  const editingList =
    lists.find((list) => list.status === 'EDITING') ?? null;
  const blockingSentList =
    lists.find(
      (list) => list.status === 'SENT' && list.separationStartedAt === null,
    ) ?? null;
  const demandsLocked =
    !terminal && !editingList && Boolean(blockingSentList);

  const visibleAllocations = (detail?.allocations ?? []).filter(
    (allocation) => allocation.status !== 'CANCELADO',
  );
  const bulkDemands = (detail?.demands ?? []).filter(
    (demand) => !demand.trackByAsset,
  );

  const { kitGroups, looseDemands, totalShortage } = useMemo(() => {
    const kitMap = new Map<string, LogisticsDemand[]>();
    const loose: LogisticsDemand[] = [];
    let shortageSum = 0;

    for (const demand of detail?.demands ?? []) {
      shortageSum += demand.shortage;
      if (demand.bundleGroupId) {
        const list = kitMap.get(demand.bundleGroupId) ?? [];
        list.push(demand);
        kitMap.set(demand.bundleGroupId, list);
      } else {
        loose.push(demand);
      }
    }

    return {
      kitGroups: [...kitMap.entries()].map(([groupId, demands]) => ({
        groupId,
        kitName: demands[0]?.sourceBundleName ?? 'Kit de equipamentos aplicado',
        demands,
      })),
      looseDemands: loose,
      totalShortage: shortageSum,
    };
  }, [detail?.demands]);

  const demandKitNameByGroup = new Map(
    kitGroups.map((group) => [group.groupId, group.kitName]),
  );
  const allDemandEntries = (detail?.demands ?? []).map((demand) => ({
    demand,
    kitName: demand.bundleGroupId
      ? (demand.sourceBundleName ??
        demandKitNameByGroup.get(demand.bundleGroupId) ??
        'Kit de equipamentos aplicado')
      : null,
  }));
  const demandCategoryOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const category of warehouseCategories) {
      if (category.isActive) {
        map.set(`id:${category.id}`, category.name);
      }
    }
    for (const demand of detail?.demands ?? []) {
      const value = demandCategoryFilterValue(demand);
      if (value && !map.has(value)) {
        map.set(value, demand.categoryName ?? 'Sem categoria');
      }
    }
    return [...map.entries()]
      .map(([value, label]) => ({ value, label }))
      .sort((left, right) =>
        left.label.localeCompare(right.label, 'pt-BR', {
          sensitivity: 'base',
        }),
      );
  }, [warehouseCategories, detail?.demands]);
  const normalizedDemandQuery = normalizeDemandText(demandSearch);
  const demandQueryDigits = strippedNumericText(demandSearch);
  const hasDemandFilter =
    normalizedDemandQuery.length > 0 || demandCategoryId.length > 0;

  function demandMatchesFilters(
    demand: LogisticsDemand,
    kitName: string | null,
  ): boolean {
    if (
      demandCategoryId &&
      demandCategoryFilterValue(demand) !== demandCategoryId
    ) {
      return false;
    }
    if (!normalizedDemandQuery) return true;
    const codes = demandCodeValues(demand, demandCodeIndex);
    const searchSource = normalizeDemandText(
      [
        demandItemName(demand),
        demand.categoryName ?? '',
        demand.notes ?? '',
        kitName ?? '',
        ...codes,
      ].join(' '),
    );
    if (searchSource.includes(normalizedDemandQuery)) return true;
    if (!demandQueryDigits) return false;
    return codes.some(
      (code) => strippedNumericText(code) === demandQueryDigits,
    );
  }

  const filteredKitGroups = kitGroups
    .map((group) => ({
      ...group,
      visibleDemands: group.demands.filter((demand) =>
        demandMatchesFilters(demand, group.kitName),
      ),
    }))
    .filter((group) => group.visibleDemands.length > 0);
  const filteredLooseDemands = looseDemands.filter((demand) =>
    demandMatchesFilters(demand, null),
  );
  const fullDemandEntries = [...allDemandEntries]
    .sort((left, right) => {
      const byName = demandItemName(left.demand).localeCompare(
        demandItemName(right.demand),
        'pt-BR',
        { sensitivity: 'base' },
      );
      if (byName !== 0) return byName;
      const byKit = (left.kitName ?? '').localeCompare(
        right.kitName ?? '',
        'pt-BR',
        { sensitivity: 'base' },
      );
      if (byKit !== 0) return byKit;
      const byType = left.demand.targetType.localeCompare(
        right.demand.targetType,
      );
      if (byType !== 0) return byType;
      return left.demand.id.localeCompare(right.demand.id);
    })
    .filter((entry) => demandMatchesFilters(entry.demand, entry.kitName));
  const visibleDemandCount =
    demandView === 'full'
      ? fullDemandEntries.length
      : filteredKitGroups.reduce(
          (sum, group) => sum + group.visibleDemands.length,
          0,
        ) + filteredLooseDemands.length;

  function clearDemandFilters() {
    setDemandSearch('');
    setDemandCategoryId('');
  }

  async function runAction(
    key: string,
    action: () => Promise<void>,
    successMessage: string,
  ): Promise<boolean> {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(successMessage);
      await load();
      return true;
    } catch (caught) {
      const message = getErrorMessage(caught);
      setError(message);
      showValidationAlert({
        title: 'Não foi possível atualizar a reserva',
        messages: [message],
        tone: 'error',
      });
      return false;
    } finally {
      setBusy(null);
    }
  }

  function showStockValidationError(message: string) {
    setError(message);
    showValidationAlert({
      title: 'Estoque insuficiente na janela logística',
      messages: [message],
      tone: 'error',
    });
  }

  async function handleQuickAddModel(
    model: LogisticsCatalogModel,
    quantity: number,
  ) {
    if (!eventId) return;
    const available = catalogModelAvailableQuantity(model);
    if (available <= 0) {
      showStockValidationError(
        `O item "${model.name}" está sem disponibilidade no período.`,
      );
      return;
    }
    if (quantity < 1 || quantity > available) {
      showStockValidationError(
        `A quantidade solicitada (${quantity}) excede a disponibilidade do período (${available} un.).`,
      );
      return;
    }
    await runAction(
      `model:${model.targetType}:${model.id}`,
      () =>
        createLogisticsDemand(eventId, {
          targetType: model.targetType,
          itemModelId: model.targetType === 'ITEM_MODEL' ? model.id : null,
          caseModelId: model.targetType === 'CASE_MODEL' ? model.id : null,
          quantity,
          notes: null,
        }),
      `${quantity}x ${model.name} adicionado(s) à lista.`,
    );
  }

  async function handleQuickApplyKit(kit: LogisticsKit, multiplier: number) {
    if (!eventId) return;
    const available = Math.min(99, catalogKitAvailableQuantity(kit));
    if (available <= 0) {
      showStockValidationError(
        `O Kit de equipamentos "${kit.name}" está sem disponibilidade no período.`,
      );
      return;
    }
    if (multiplier < 1 || multiplier > available) {
      showStockValidationError(
        `O multiplicador solicitado (${multiplier}) excede a disponibilidade do Kit de equipamentos no período (${available}).`,
      );
      return;
    }
    await runAction(
      `kit:${kit.id}`,
      () => applyLogisticsKit(eventId, { kitId: kit.id, multiplier }),
      `Kit de equipamentos "${kit.name}" aplicado ${multiplier}x na lista.`,
    );
  }

  async function handleStepDemandQuantity(
    demand: LogisticsDemand,
    delta: number,
  ) {
    const nextQty = demand.quantity + delta;
    if (nextQty < 0 || nextQty > 999) return;
    const maxQuantity = demandMaximumQuantity(demand);
    if (nextQty > maxQuantity) {
      showStockValidationError(
        `A quantidade máxima disponível para este item é ${maxQuantity} unidade(s).`,
      );
      return;
    }
    await runAction(
      `${demand.id}:step`,
      () => updateLogisticsDemand(demand.id, { quantity: nextQty }),
      nextQty === 0
        ? 'Demanda zerada; a diferença será enviada como item retirado na próxima lista.'
        : 'Quantidade atualizada.',
    );
  }

  async function handleSetDemandQuantity(
    demand: LogisticsDemand,
    quantity: number,
  ): Promise<boolean> {
    const maxQuantity = demandMaximumQuantity(demand);
    if (quantity < 0 || quantity > 999) {
      showStockValidationError(
        `Informe uma quantidade entre 0 e 999 para ${
          demand.itemModelName ?? demand.caseModelName ?? 'o item'
        }.`,
      );
      return false;
    }
    if (quantity > maxQuantity) {
      showStockValidationError(
        `A quantidade máxima disponível para este item é ${maxQuantity} unidade(s).`,
      );
      return false;
    }
    if (quantity === demand.quantity) return true;
    return runAction(
      `${demand.id}:quantity`,
      () => updateLogisticsDemand(demand.id, { quantity }),
      quantity === 0
        ? 'Demanda zerada; a diferença será enviada como item retirado na próxima lista.'
        : 'Quantidade atualizada.',
    );
  }

  function handleDeleteDemand(demand: LogisticsDemand) {
    setConfirmAction({ kind: 'delete-demand', demand });
  }

  function handleDeleteGroup(kitGroupId: string) {
    setConfirmAction({ kind: 'delete-group', groupId: kitGroupId });
  }

  async function handleSendList() {
    if (!eventId) return;
    const pending = listsData?.pendingDelta;
    const label =
      editingList?.listLabel ??
      formatEquipmentListLabel(pending?.nextListNumber ?? 1);
    const message = editingList
      ? `Reenviar ${label} ao Armazém com as alterações das Demandas Planejadas?`
      : `Enviar ${label} ao Armazém? O Armazém poderá iniciar a separação física dos itens.`;
    setConfirmAction({ kind: 'send-list', message, label });
  }

  async function handleConfirmAction() {
    const action = confirmAction;
    if (!action || !eventId) return;

    if (action.kind === 'delete-demand') {
      await runAction(
        `${action.demand.id}:delete`,
        () => deleteLogisticsDemand(action.demand.id),
        'Demanda removida.',
      );
      return;
    }

    if (action.kind === 'delete-group') {
      await runAction(
        `${action.groupId}:group-delete`,
        () => deleteLogisticsKitGroup(eventId, action.groupId),
        'Kit de equipamentos removido da lista.',
      );
      return;
    }

    await runAction(
      'send-equipment-list',
      async () => {
        await sendEventEquipmentList(eventId);
      },
      `${action.label} enviada ao Armazém.`,
    );
  }

  async function handleReopenList(listId: string) {
    if (!eventId) return;
    const list = listsData?.lists.find((entry) => entry.id === listId);
    await runAction(
      `reopen:${listId}`,
      async () => {
        await reopenEventEquipmentList(eventId, listId);
      },
      `${list?.listLabel ?? 'Lista'} reaberta para edição.`,
    );
  }

  function handlePrintList(list: EquipmentList) {
    setPrintList(list);
    window.setTimeout(() => window.print(), 150);
  }

  function handleSaved(message: string) {
    setNotice(message);
    void load();
  }

  function renderDemandRow(
    demand: LogisticsDemand,
    options?: { kitName?: string | null },
  ) {
    const kitName = options?.kitName ?? null;
    const maxQuantity = demandMaximumQuantity(demand);
    const itemName = demandItemName(demand);
    const primaryCode =
      demandCodeValues(demand, demandCodeIndex)[0] ?? null;
    const thumbPath =
      demand.targetType === 'CASE_MODEL'
        ? demand.caseModelThumbPath
        : demand.itemModelThumbPath;
    const editable = canManage && !terminal;
    const availabilityClass =
      demand.shortage > 0 || demand.availableForEvent <= 0
        ? 'border-rose-200 bg-rose-50 text-rose-700'
        : demand.availableForEvent <=
            Math.max(1, Math.floor(demand.operationalStock * 0.25))
          ? 'border-amber-200 bg-amber-50 text-amber-800'
          : 'border-emerald-200/80 bg-emerald-50/70 text-emerald-800';
    const availabilityTitle = [
      `Disponível no período: ${demand.availableForEvent}`,
      `Estoque operacional: ${demand.operationalStock}`,
      demand.shortage > 0 ? `Faltam ${demand.shortage}` : null,
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <tr
        key={demand.id}
        data-demand-id={demand.id}
        data-demand-row="true"
        data-demand-quantity={demand.quantity}
        data-demand-kit-name={kitName ?? undefined}
        data-demand-model-code={primaryCode ?? undefined}
        className="group grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-2 px-3 py-2 transition-colors hover:bg-amber-50/35 md:table-row md:px-0 md:py-0"
      >
        <td className="block min-w-0 md:table-cell md:px-3 md:py-2">
          <div className="flex min-w-0 items-start gap-2">
            <WarehouseModelImage
              path={thumbPath}
              alt={itemName}
              className="size-7 shrink-0 rounded-lg"
              icon={demand.targetType === 'CASE_MODEL' ? 'case' : 'item'}
            />
            <div className="min-w-0 flex-1">
              <p
                title={itemName}
                className="line-clamp-2 min-w-0 text-xs leading-4 font-bold break-words text-zinc-900"
              >
                {itemName}
              </p>
              <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[10px] leading-3 text-zinc-500 md:flex-nowrap md:overflow-hidden">
                {demand.targetType === 'CASE_MODEL' ? (
                  <Badge
                    variant="outline"
                    className="h-4 shrink-0 px-1.5 py-0 text-[9px] leading-none"
                  >
                    Case
                  </Badge>
                ) : null}
                {kitName ? (
                  <span
                    data-demand-kit-badge="true"
                    data-demand-kit-name={kitName}
                    title={`Kit de equipamentos: ${kitName}`}
                    className="inline-flex max-w-[140px] min-w-0 shrink-0 items-center gap-1 rounded-full border border-amber-200/80 bg-amber-50 px-1.5 py-0.5 text-[9px] leading-none font-semibold text-amber-900"
                  >
                    <Layers className="size-2.5 shrink-0" />
                    <span className="truncate">{kitName}</span>
                  </span>
                ) : null}
                {!demand.trackByAsset ? (
                  <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[9px] leading-none font-semibold text-amber-800">
                    Por quantidade
                  </span>
                ) : null}
                {demand.categoryName ? (
                  <CategoryPill
                    name={demand.categoryName}
                    color={demand.categoryColor}
                    className="min-w-0 shrink py-0 text-[9px] leading-3"
                  />
                ) : null}
                {demand.notes ? (
                  <span
                    data-demand-observation="true"
                    title={demand.notes}
                    className="min-w-0 basis-full truncate text-[10px] leading-3 font-medium text-zinc-600 md:flex-1 md:basis-auto"
                  >
                    {demand.notes}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </td>

        <td className="col-start-2 row-start-1 block justify-self-end text-right md:col-auto md:row-auto md:table-cell md:px-1.5 md:py-2 md:text-center">
          <span
            data-demand-availability={`${demand.availableForEvent}/${demand.operationalStock}`}
            title={availabilityTitle}
            aria-label={availabilityTitle}
            className={cn(
              'sv-stencil inline-flex items-center justify-center rounded-full border px-1.5 py-0.5 text-[10px] leading-none font-bold whitespace-nowrap',
              availabilityClass,
            )}
          >
            {demand.availableForEvent}/{demand.operationalStock}
          </span>
        </td>

        <td className="col-start-1 row-start-2 block min-w-0 md:col-auto md:row-auto md:table-cell md:px-1.5 md:py-2 md:text-center">
          {editable ? (
            <DemandQuantityStepper
              demand={demand}
              maxQuantity={maxQuantity}
              disabled={Boolean(busy) || demandsLocked}
              onStep={(delta) => void handleStepDemandQuantity(demand, delta)}
              onCommit={(quantity) =>
                handleSetDemandQuantity(demand, quantity)
              }
            />
          ) : (
            <span className="sv-stencil inline-flex min-h-7 min-w-9 items-center justify-center rounded-lg border border-zinc-200 bg-[#faf9f6] px-2 text-xs font-bold text-zinc-800">
              {demand.quantity}x
            </span>
          )}
        </td>

        <td className="col-start-2 row-start-2 block justify-self-end md:col-auto md:row-auto md:table-cell md:px-1.5 md:py-2 md:text-right">
          {editable ? (
            <div className="inline-flex items-center justify-end gap-0.5">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="rounded-lg text-zinc-600 hover:bg-amber-50 hover:text-amber-900 md:size-7"
                onClick={() => setEditDemand(demand)}
                disabled={Boolean(busy) || demandsLocked}
                title="Editar demanda"
                aria-label={`Editar demanda ${itemName}`}
              >
                <Edit3 className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="rounded-lg text-rose-700 hover:bg-rose-50 hover:text-rose-800 md:size-7"
                onClick={() => void handleDeleteDemand(demand)}
                disabled={Boolean(busy) || demandsLocked}
                title={
                  demandsLocked
                    ? 'Use Editar lista para reabrir a lista antes de alterar as Demandas Planejadas.'
                    : 'Remover demanda'
                }
                aria-label={`Remover demanda ${itemName}`}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          ) : (
            <span className="text-[10px] text-zinc-400">—</span>
          )}
        </td>
      </tr>
    );
  }

  if (loading && !detail) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="text-center">
          <Truck className="mx-auto size-8 animate-pulse text-amber-600" />
          <p className="mt-2 text-sm text-zinc-600">
            Carregando logística do evento...
          </p>
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="space-y-4">
        <Button asChild variant="outline" size="sm">
          <Link to="/logistica">
            <ArrowLeft className="size-4" />
            Voltar
          </Link>
        </Button>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error ?? 'Evento não encontrado.'}
        </div>
      </div>
    );
  }

  const event = detail.event;

  return (
    <div
      data-logistics-event-page="true"
      data-logistics-event-id={event.id}
      className="min-w-0 space-y-4 sm:space-y-5"
    >
      <EventCallSheetHeader
        backTo="/logistica"
        backLabel="Logística"
        eventCode={event.eventCode}
        eventName={event.name}
        clientName={event.clientDisplayName}
        venueName={event.venueName}
        venueCityUf={event.venueCityUf}
        departureAt={event.logisticsDepartureAt}
        eventStartAt={event.eventStartAt}
        eventEndAt={event.eventEndAt}
        returnAt={event.logisticsReturnAt}
        badges={
          <>
            <EventLifecycleBadge
              lifecycleStatus={event.lifecycleStatus}
              lifecycleLabel={event.lifecycleLabel}
              lifecycleTone={event.lifecycleTone}
              compact
            />
            <EventOperationalTags tags={event.tags} compact />
            {event.isTravel ? <Badge variant="warning">Viagem</Badge> : null}
          </>
        }
        actions={
          canManage && !terminal ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 w-full max-w-full justify-center rounded-xl border-amber-300 bg-amber-50/70 text-center whitespace-normal text-amber-950 hover:bg-amber-100 sm:w-auto"
              onClick={() => setWindowDialog(true)}
              data-open-logistics-window="true"
            >
              <CalendarClock className="size-4 text-amber-700" />
              {windowDefined
                ? 'Editar janela logística'
                : 'Definir janela logística'}
            </Button>
          ) : undefined
        }
      />

      <div className="sv-no-print">
        <EquipmentListsPanel
          data={listsData}
          loading={listsLoading}
          canManage={canManage}
          terminal={terminal}
          windowDefined={windowDefined}
          demandsCount={detail.demands.length}
          busy={busy}
          onSend={handleSendList}
          onReopen={handleReopenList}
          onPrint={handlePrintList}
          onRefresh={() => void load()}
        />
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="sv-no-print">
        <StudioSlidingTabs<TabId>
          ariaLabel="Seções da logística do evento"
          activeTab={tab}
          onChange={setTab}
          tabs={[
            {
              id: 'list',
              label: '1. Planejamento & Lista',
              count: detail.demands.length,
              icon: <Layers className="size-4" />,
            },
            {
              id: 'tracking',
              label: '2. Acompanhamento Armazém',
              count: visibleAllocations.length,
              icon: <Eye className="size-4" />,
            },
            {
              id: 'romaneio',
              label: '3. Romaneio',
              icon: <FileText className="size-4" />,
            },
          ]}
        />
      </div>

      {tab === 'list' ? (
        <div className="grid min-w-0 gap-4 min-[1360px]:grid-cols-12 min-[1360px]:gap-5">
          {canManage && !terminal ? (
            <div className="min-w-0 min-[1360px]:col-span-6">
              <LogisticsCatalogBuilder
                eventId={event.id}
                refreshKey={catalogRefreshKey}
                busy={busy}
                locked={demandsLocked}
                onOpenDemandModal={() => setDemandDialog(true)}
                onOpenKitModal={() => setKitDialog(true)}
                onQuickAddModel={handleQuickAddModel}
                onQuickApplyKit={handleQuickApplyKit}
              />
            </div>
          ) : null}

          <div
            className={cn(
              'min-w-0 space-y-3.5',
              canManage && !terminal
                ? 'min-[1360px]:col-span-6'
                : 'min-[1360px]:col-span-12',
            )}
          >
            <section
              data-demands-panel="true"
              data-demands-view={demandView}
              data-demands-filter-active={hasDemandFilter ? 'true' : 'false'}
              className="sv-surface min-w-0 space-y-3 rounded-3xl p-4 sm:p-5"
            >
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="sv-eyebrow">LISTA DE EQUIPAMENTOS DO EVENTO</p>
                  <h2 className="mt-0.5 text-base font-bold break-words text-zinc-900 sm:text-lg">
                    Demandas Planejadas
                  </h2>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                  <span
                    data-demands-total={event.counts.demandedUnits}
                    className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-950"
                  >
                    Total: {event.counts.demandedUnits} un.
                  </span>
                  <span
                    data-demands-line-count={detail.demands.length}
                    className="sv-stencil rounded-full border border-zinc-200/80 bg-[#faf9f6] px-2.5 py-0.5 text-[11px] font-semibold text-zinc-600"
                  >
                    {detail.demands.length} linha(s)
                  </span>
                </div>
              </div>

              {detail.demands.length > 0 ? (
                <>
                  <div
                    role="tablist"
                    aria-label="Visualizações das Demandas Planejadas"
                    className="grid grid-cols-2 gap-1 rounded-2xl border border-zinc-200/80 bg-[#efede7]/85 p-1"
                  >
                    {(
                      [
                        {
                          id: 'groups' as const,
                          label: 'Por Kits e Avulsos',
                          icon: Layers,
                        },
                        {
                          id: 'full' as const,
                          label: 'Lista Completa',
                          icon: List,
                        },
                      ] as const
                    ).map((item) => {
                      const Icon = item.icon;
                      const active = demandView === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          data-demands-view-tab={item.id}
                          onClick={() => setDemandView(item.id)}
                          className={cn(
                            'inline-flex min-h-10 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-center text-[10px] leading-3 font-semibold transition-all sm:flex-row sm:gap-1.5 sm:px-2 sm:text-xs',
                            active
                              ? 'bg-white text-zinc-900 shadow-2xs ring-1 ring-zinc-900/10'
                              : 'text-zinc-600 hover:text-zinc-900',
                          )}
                        >
                          <Icon className="size-3.5 shrink-0 text-amber-600" />
                          <span className="leading-tight break-words whitespace-normal">
                            {item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_190px]">
                    <div className="relative min-w-0">
                      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
                      <Input
                        id="logistics-demands-search"
                        value={demandSearch}
                        onChange={(event) => setDemandSearch(event.target.value)}
                        placeholder="Buscar na lista por código (ex.: 1 ou 00001), nome, kit ou observação..."
                        className="rounded-xl bg-white pr-9 pl-9"
                        aria-label="Buscar nas demandas planejadas"
                        autoComplete="off"
                        data-demands-search="true"
                      />
                      {demandSearch ? (
                        <button
                          type="button"
                          onClick={() => setDemandSearch('')}
                          aria-label="Limpar busca das demandas"
                          className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
                        >
                          <X className="size-3.5" />
                        </button>
                      ) : null}
                    </div>
                    <Select
                      id="logistics-demands-category-filter"
                      value={demandCategoryId}
                      onChange={(event) => setDemandCategoryId(event.target.value)}
                      aria-label="Filtrar demandas planejadas por categoria"
                      className="rounded-xl bg-white"
                      data-demands-category-filter="true"
                    >
                      <option value="">Todas as categorias</option>
                      {demandCategoryOptions.map((category) => (
                        <option key={category.value} value={category.value}>
                          {category.label}
                        </option>
                      ))}
                    </Select>
                  </div>

                  {hasDemandFilter ? (
                    <div
                      data-demands-filter-feedback="true"
                      className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-1.5 text-[11px] leading-4 text-amber-950"
                    >
                      <span
                        data-demands-filter-summary="true"
                        data-visible-lines={visibleDemandCount}
                        data-total-lines={detail.demands.length}
                      >
                        {`Mostrando ${visibleDemandCount} de ${detail.demands.length} linha(s)`}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-11 min-h-11 rounded-lg px-2 text-[11px] text-amber-900 hover:bg-amber-100 md:h-7 md:min-h-7"
                        onClick={clearDemandFilters}
                        data-demands-clear-filters="true"
                      >
                        Limpar filtros
                      </Button>
                    </div>
                  ) : null}
                </>
              ) : null}

              {demandsLocked && blockingSentList ? (
                <div
                  data-demands-locked="true"
                  className="flex flex-wrap items-start justify-between gap-2 rounded-2xl border border-sky-200/90 bg-sky-50/70 p-3 text-xs text-sky-950"
                >
                  <p className="flex min-w-0 flex-1 items-start gap-2">
                    <Lock className="mt-0.5 size-4 shrink-0 text-sky-600" />
                    <span>
                      As Demandas Planejadas estão bloqueadas enquanto a{' '}
                      <strong>{blockingSentList.listLabel}</strong> aguarda o
                      início da separação no Armazém. Use{' '}
                      <strong>Editar lista</strong> para reabrir ou aguarde o
                      início para gerar uma lista delta.
                    </span>
                  </p>
                  {canManage && !terminal ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="rounded-full border-amber-300 bg-white text-amber-950 hover:bg-amber-50"
                      onClick={() => void handleReopenList(blockingSentList.id)}
                      disabled={Boolean(busy)}
                    >
                      <Edit3 className="size-3.5" />
                      Editar lista
                    </Button>
                  ) : null}
                </div>
              ) : null}

              {editingList ? (
                <div className="flex items-start gap-2 rounded-2xl border border-amber-300/80 bg-amber-50 p-3 text-xs text-amber-950">
                  <Edit3 className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  <p>
                    A <strong>{editingList.listLabel}</strong> está em edição.
                    Altere as Demandas Planejadas livremente e reenvie a lista
                    pelo painel de listas versionadas acima.
                  </p>
                </div>
              ) : null}

              {totalShortage > 0 ? (
                <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-600" />
                  <p>
                    <strong>Déficit de disponibilidade:</strong> faltam{' '}
                    <span className="sv-stencil font-bold">{totalShortage}</span>{' '}
                    unidade(s) no estoque disponível para o período selecionado.
                  </p>
                </div>
              ) : null}

              {detail.demands.length === 0 ? (
                <StudioEmptyState
                  icon={<PackageCheck className="size-5" />}
                  title="Lista de equipamentos vazia"
                  description="Selecione Kits de equipamentos ou itens de Equipamentos e Cases no catálogo ao lado para montar a lista deste evento."
                />
              ) : hasDemandFilter && visibleDemandCount === 0 ? (
                <div
                  data-demands-filter-empty="true"
                  className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] px-4 py-8 text-center"
                >
                  <Search className="mx-auto size-5 text-amber-500" />
                  <p className="mx-auto mt-2 max-w-md text-xs leading-5 text-zinc-500">
                    Nenhum item da lista corresponde aos filtros aplicados.
                  </p>
                  <div className="mt-3 flex justify-center">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-xl"
                      onClick={clearDemandFilters}
                      data-demands-clear-filters-empty="true"
                    >
                      Limpar filtros
                    </Button>
                  </div>
                </div>
              ) : demandView === 'full' ? (
                <div
                  className="min-w-0 space-y-2.5"
                  data-demands-full-list="true"
                >
                  <div className="min-w-0 overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-xs">
                    <DemandItemsTable>
                      {fullDemandEntries.map((entry) =>
                        renderDemandRow(entry.demand, {
                          kitName: entry.kitName,
                        }),
                      )}
                    </DemandItemsTable>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5" data-demands-list="true">
                  {filteredKitGroups.map((group) => {
                    const isOpen =
                      hasDemandFilter || !collapsedGroups[group.groupId];
                    const kitUnits = group.visibleDemands.reduce(
                      (sum, item) => sum + item.quantity,
                      0,
                    );

                    return (
                      <DemandGroupSection
                        key={group.groupId}
                        groupId={group.groupId}
                        isKit
                        open={isOpen}
                        toggleDisabled={hasDemandFilter}
                        onToggle={() =>
                          setCollapsedGroups((current) => ({
                            ...current,
                            [group.groupId]: !current[group.groupId],
                          }))
                        }
                        icon={<Layers className="size-3.5" />}
                        title={group.kitName}
                        lineCount={group.visibleDemands.length}
                        countTitle={`${kitUnits} unidade(s) no kit`}
                        actions={
                          canManage && !terminal ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-11 min-h-11 rounded-lg px-2 text-[11px] text-rose-700 hover:bg-rose-50 hover:text-rose-800 md:h-7 md:min-h-7"
                              onClick={() =>
                                void handleDeleteGroup(group.groupId)
                              }
                              disabled={Boolean(busy) || demandsLocked}
                              title={
                                demandsLocked
                                  ? 'Use Editar lista para reabrir a lista antes de alterar as Demandas Planejadas.'
                                  : 'Remover kit de equipamentos'
                              }
                              aria-label="Remover kit de equipamentos"
                            >
                              <Trash2 className="size-3.5" />
                              <span className="hidden sm:inline">
                                Remover kit de equipamentos
                              </span>
                            </Button>
                          ) : undefined
                        }
                      >
                        <DemandItemsTable>
                          {group.visibleDemands.map((demand) =>
                            renderDemandRow(demand),
                          )}
                        </DemandItemsTable>
                      </DemandGroupSection>
                    );
                  })}

                  {filteredLooseDemands.length > 0 ? (
                    <DemandGroupSection
                      groupId="loose"
                      isKit={false}
                      open={hasDemandFilter || !collapsedGroups['loose']}
                      toggleDisabled={hasDemandFilter}
                      onToggle={() =>
                        setCollapsedGroups((current) => ({
                          ...current,
                          loose: !current['loose'],
                        }))
                      }
                      icon={<Briefcase className="size-3.5" />}
                      title="Cases e Equipamentos Avulsos"
                      lineCount={filteredLooseDemands.length}
                    >
                      <DemandItemsTable>
                        {filteredLooseDemands.map((demand) =>
                          renderDemandRow(demand),
                        )}
                      </DemandItemsTable>
                    </DemandGroupSection>
                  ) : null}
                </div>
              )}
            </section>
          </div>
        </div>
      ) : tab === 'tracking' ? (
        <div className="min-w-0 space-y-4">
          <div className="flex items-start gap-2.5 rounded-2xl border border-zinc-200/90 bg-[#faf9f6] p-3.5 text-xs text-zinc-600">
            <Eye className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <p className="leading-5">
              <strong>Visão de Acompanhamento (Somente Leitura):</strong> A
              alocação física de equipamentos e cases, a conferência de saída
              (check-out), o retorno (check-in) e o registro de avarias são
              executados exclusivamente no módulo de <strong>Armazém</strong>.
            </p>
          </div>

          {visibleAllocations.length === 0 && bulkDemands.length === 0 ? (
            <StudioEmptyState
              icon={<Truck className="size-5" />}
              title="Aguardando separação física pelo Armazém"
              description="Assim que a equipe do Armazém alocar equipamentos e cases ou registrar saídas por quantidade, o progresso aparecerá aqui em tempo real."
            />
          ) : (
            <div className="space-y-4">
              {visibleAllocations.length > 0 ? (
                <div className="space-y-2.5">
                  <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-600">
                    Cases e Equipamentos Separados ({visibleAllocations.length})
                  </h3>
                  <div className="space-y-2.5">
                    {visibleAllocations.map((allocation) => (
                      <ReadonlyAllocationCard
                        key={allocation.id}
                        allocation={allocation}
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              {bulkDemands.length > 0 ? (
                <div className="space-y-2.5">
                  <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-600">
                    Equipamentos Controlados por Quantidade (
                    {bulkDemands.length})
                  </h3>
                  <div className="grid gap-2.5 md:grid-cols-2">
                    {bulkDemands.map((demand) => (
                      <div
                        key={demand.id}
                        className="sv-surface rounded-2xl p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-bold text-zinc-900">
                            {demand.itemModelName}
                          </p>
                          <Badge variant="warning">Por quantidade</Badge>
                        </div>
                        <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-xl border border-zinc-200/80 bg-[#faf9f6] p-2.5 sm:grid-cols-4">
                          <div>
                            <p className="text-[10px] text-zinc-500">
                              Planejado
                            </p>
                            <p className="sv-stencil font-bold text-zinc-900">
                              {demand.quantity}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-zinc-500">Saída</p>
                            <p className="sv-stencil font-bold text-amber-800">
                              {demand.bulkCheckout?.checkedOutQuantity ?? 0}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-zinc-500">Retorno</p>
                            <p className="sv-stencil font-bold text-emerald-700">
                              {demand.bulkCheckout?.checkedInQuantity ?? 0}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-zinc-500">
                              Falt./Avar.
                            </p>
                            <p className="sv-stencil font-bold text-rose-700">
                              {demand.bulkCheckout?.damagedOrMissingQuantity ??
                                0}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      ) : (
        <RomaneioPackingSheet
          eventCode={event.eventCode}
          eventName={event.name}
          clientName={event.clientDisplayName}
          venueName={event.venueName}
          venueCityUf={event.venueCityUf}
          departureAt={event.logisticsDepartureAt}
          returnAt={event.logisticsReturnAt}
          demands={detail.demands}
          allocations={detail.allocations}
        />
      )}

      <LogisticsDemandDialog
        open={demandDialog}
        onOpenChange={setDemandDialog}
        eventId={event.id}
        onSaved={handleSaved}
      />
      <LogisticsKitApplyDialog
        open={kitDialog}
        onOpenChange={setKitDialog}
        eventId={event.id}
        onSaved={handleSaved}
      />
      <LogisticsDemandEditDialog
        open={Boolean(editDemand)}
        onOpenChange={(open) => {
          if (!open) setEditDemand(null);
        }}
        demand={editDemand}
        onSaved={(message) => {
          setEditDemand(null);
          handleSaved(message);
        }}
      />
      <LogisticsWindowDialog
        open={windowDialog}
        onOpenChange={setWindowDialog}
        event={event}
        onSaved={(message) => {
          handleSaved(message);
        }}
      />

      <ActionConfirmDialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
        title={
          confirmAction?.kind === 'delete-demand'
            ? 'Remover demanda?'
            : confirmAction?.kind === 'delete-group'
              ? 'Remover kit de equipamentos?'
              : 'Enviar lista ao Armazém?'
        }
        description={
          confirmAction?.kind === 'delete-demand'
            ? `Remover a demanda de ${
                confirmAction.demand.itemModelName ??
                confirmAction.demand.caseModelName
              }?`
            : confirmAction?.kind === 'delete-group'
              ? 'Remover todas as linhas deste kit de equipamentos?'
              : confirmAction?.kind === 'send-list'
                ? confirmAction.message
                : undefined
        }
        confirmLabel={
          confirmAction?.kind === 'delete-demand'
            ? 'Remover demanda'
            : confirmAction?.kind === 'delete-group'
              ? 'Remover kit'
              : 'Enviar lista'
        }
        tone={
          confirmAction?.kind === 'send-list' ? 'default' : 'destructive'
        }
        onConfirm={handleConfirmAction}
      />

      {printList ? (
        <EventEquipmentListPrintView
          eventCode={event.eventCode}
          eventName={event.name}
          clientName={event.clientDisplayName}
          venueName={event.venueName}
          venueCityUf={event.venueCityUf}
          eventStartAt={event.eventStartAt}
          eventEndAt={event.eventEndAt}
          departureAt={event.logisticsDepartureAt}
          returnAt={event.logisticsReturnAt}
          list={printList}
        />
      ) : null}

      {notice ? (
        <div
          role="status"
          className="fixed right-4 bottom-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 shadow-lg"
        >
          <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
          <span className="min-w-0">{notice}</span>
          <button
            type="button"
            className="shrink-0 text-xs font-semibold underline"
            onClick={() => setNotice(null)}
          >
            Fechar
          </button>
        </div>
      ) : null}
    </div>
  );
}

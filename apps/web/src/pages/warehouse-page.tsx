import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  WarehouseAsset,
  WarehouseAssetListQuery,
  WarehouseCase,
  WarehouseCaseListQuery,
  WarehouseCaseModel,
  WarehouseCategory,
  WarehouseDispatchEventListQuery,
  WarehouseDispatchEventListResponse,
  WarehouseItemModel,
  WarehouseLocation,
  WarehouseSummary,
} from '@portalone/shared';
import {
  Archive,
  Box,
  Boxes,
  CirclePlus,
  Edit3,
  Loader2,
  Package,
  RefreshCw,
  ScanLine,
  Search,
  Tags,
  Truck,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { usePermission } from '@/auth/use-permission';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { formatDateTime, getErrorMessage } from '@/lib/format';
import {
  getWarehouseSummary,
  listWarehouseAssets,
  listWarehouseCaseModels,
  listWarehouseCases,
  listWarehouseCategories,
  listWarehouseDispatchEvents,
  listWarehouseItemModels,
  listWarehouses,
  setWarehouseCaseModelActive,
  setWarehouseCategoryActive,
  setWarehouseItemModelActive,
} from '@/lib/resources';
import { cn } from '@/lib/utils';
import {
  WAREHOUSE_DISPATCH_STATUS_LABELS,
  WarehouseDispatchStatusBadge,
} from '@/components/logistics/logistics-common';
import { WarehouseAssetCreateDialog, WarehouseAssetDetailDialog } from '@/components/warehouse/asset-dialogs';
import {
  WarehouseCaseCreateDialog,
  WarehouseCaseDetailDialog,
} from '@/components/warehouse/case-dialogs';
import { WarehouseCaseModelDialog } from '@/components/warehouse/case-model-dialog';
import { WarehouseCategoryDialog } from '@/components/warehouse/category-dialog';
import { WarehouseItemModelDialog } from '@/components/warehouse/item-model-dialog';
import {
  INTEGRITY_LABELS,
  STATUS_LABELS,
  WarehouseIntegrityBadge,
  WarehouseKpi,
  WarehouseModelImage,
  WarehouseStatusBadge,
  caseItemSummary,
} from '@/components/warehouse/warehouse-common';
import {
  caseModelOption,
  itemModelOption,
  renderCaseModelOption,
  renderItemModelOption,
  renderWarehouseLocationOption,
  warehouseLocationOption,
} from '@/components/warehouse/warehouse-search-options';

type TabId =
  | 'expedicao'
  | 'patrimonios'
  | 'cases'
  | 'modelos'
  | 'categorias';

const TABS: Array<{
  id: TabId;
  label: string;
  icon: typeof Box;
}> = [
  { id: 'expedicao', label: 'Expedição', icon: Truck },
  { id: 'patrimonios', label: 'Patrimônios', icon: Box },
  { id: 'cases', label: 'Cases', icon: Boxes },
  { id: 'modelos', label: 'Modelos', icon: Package },
  { id: 'categorias', label: 'Categorias', icon: Tags },
];

function tabFromQuery(value: string | null): TabId {
  return TABS.some((tab) => tab.id === value) ? (value as TabId) : 'patrimonios';
}

function EmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Box;
  title: string;
  description: string;
}) {
  return (
    <Card className="items-center justify-center py-10 text-center">
      <Icon className="size-8 text-muted-foreground" />
      <p className="mt-2 text-sm font-medium">{title}</p>
      <p className="mt-1 max-w-md text-xs text-muted-foreground">{description}</p>
    </Card>
  );
}

function ArchiveButton({
  isActive,
  canManage,
  onToggle,
  label,
}: {
  isActive: boolean;
  canManage: boolean;
  onToggle: () => void;
  label: string;
}) {
  if (!canManage) return null;
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={cn('min-h-9', isActive ? 'text-muted-foreground' : 'text-emerald-700')}
      onClick={onToggle}
      aria-label={isActive ? `Arquivar ${label}` : `Reativar ${label}`}
    >
      <Archive className="size-4" />
      {isActive ? 'Arquivar' : 'Reativar'}
    </Button>
  );
}

export function WarehousePage() {
  const canManage = usePermission('equipment:manage');
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = tabFromQuery(searchParams.get('tab'));
  const [summary, setSummary] = useState<WarehouseSummary | null>(null);
  const [categories, setCategories] = useState<WarehouseCategory[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseLocation[]>([]);
  const [loadingReference, setLoadingReference] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);

  const [categoryDialog, setCategoryDialog] = useState<{
    open: boolean;
    category: WarehouseCategory | null;
  }>({ open: false, category: null });
  const [itemModelDialog, setItemModelDialog] = useState<{
    open: boolean;
    model: WarehouseItemModel | null;
  }>({ open: false, model: null });
  const [caseModelDialog, setCaseModelDialog] = useState<{
    open: boolean;
    model: WarehouseCaseModel | null;
  }>({ open: false, model: null });
  const [assetCreateOpen, setAssetCreateOpen] = useState(false);
  const [assetDetailId, setAssetDetailId] = useState<string | null>(null);
  const [caseCreateOpen, setCaseCreateOpen] = useState(false);
  const [caseDetailId, setCaseDetailId] = useState<string | null>(null);

  const activeCategories = useMemo(
    () => categories.filter((category) => category.isActive),
    [categories],
  );

  const loadReference = useCallback(async () => {
    setLoadingReference(true);
    setError(null);
    try {
      const [summaryData, categoryData, warehouseData] = await Promise.all([
        getWarehouseSummary(),
        listWarehouseCategories(),
        listWarehouses({ isActive: 'all', limit: 100 }),
      ]);
      setSummary(summaryData);
      setCategories(categoryData);
      setWarehouses(warehouseData);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setLoadingReference(false);
    }
  }, []);

  useEffect(() => {
    void loadReference();
  }, [loadReference]);

  function handleSaved(message: string) {
    setNotice(message);
    setRefreshToken((current) => current + 1);
    void loadReference();
  }

  function changeTab(nextTab: TabId) {
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextTab);
    setSearchParams(next, { replace: true });
  }

  async function toggleCategory(category: WarehouseCategory) {
    try {
      await setWarehouseCategoryActive(category.id, !category.isActive);
      handleSaved(category.isActive ? 'Categoria arquivada.' : 'Categoria reativada.');
    } catch (caught) {
      setError(getErrorMessage(caught));
    }
  }

  async function toggleItemModel(model: WarehouseItemModel) {
    try {
      await setWarehouseItemModelActive(model.id, !model.isActive);
      handleSaved(model.isActive ? 'Modelo de item arquivado.' : 'Modelo de item reativado.');
    } catch (caught) {
      setError(getErrorMessage(caught));
    }
  }

  async function toggleCaseModel(model: WarehouseCaseModel) {
    try {
      await setWarehouseCaseModelActive(model.id, !model.isActive);
      handleSaved(model.isActive ? 'Modelo de case arquivado.' : 'Modelo de case reativado.');
    } catch (caught) {
      setError(getErrorMessage(caught));
    }
  }

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        title="Armazém"
        description="Catálogo de patrimônios e cases, separação das listas recebidas da Logística, expedição e retorno."
        actions={
          <Button type="button" variant="outline" onClick={() => void loadReference()}>
            <RefreshCw className={cn('size-4', loadingReference && 'animate-spin')} />
            Atualizar
          </Button>
        }
      />

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <span>{notice}</span>
          <button type="button" className="text-xs underline" onClick={() => setNotice(null)}>
            Fechar
          </button>
        </div>
      ) : null}

      {summary ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          <WarehouseKpi label="Disponíveis" value={summary.assets.available} tone="success" />
          <WarehouseKpi label="Manutenção" value={summary.assets.maintenance} tone="warning" />
          <WarehouseKpi label="Avariados" value={summary.assets.damaged} tone="danger" />
          <WarehouseKpi
            label="Cases completos / incompletos"
            value={`${summary.cases.complete}/${summary.cases.incomplete}`}
            tone="success"
          />
          <WarehouseKpi label="Modelos ativos" value={summary.itemModels.active + summary.caseModels.active} />
        </div>
      ) : null}

      <div className="min-w-0 overflow-x-auto rounded-xl border border-border/70 bg-card p-1">
        <nav className="flex min-w-max gap-1" aria-label="Abas do armazém">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => changeTab(id)}
              aria-current={tab === id ? 'page' : undefined}
              className={cn(
                'flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors',
                tab === id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
        </nav>
      </div>

      {tab === 'expedicao' ? <DispatchTab canManage={canManage} /> : null}

      {tab === 'patrimonios' ? (
        <AssetsTab
          categories={categories}
          warehouses={warehouses}
          canManage={canManage}
          refreshToken={refreshToken}
          onCreate={() => setAssetCreateOpen(true)}
          onOpen={setAssetDetailId}
        />
      ) : null}

      {tab === 'cases' ? (
        <CasesTab
          categories={categories}
          warehouses={warehouses}
          canManage={canManage}
          refreshToken={refreshToken}
          onCreate={() => setCaseCreateOpen(true)}
          onOpen={setCaseDetailId}
        />
      ) : null}

      {tab === 'modelos' ? (
        <ModelsTab
          categories={categories}
          canManage={canManage}
          refreshToken={refreshToken}
          onCreateItem={() => setItemModelDialog({ open: true, model: null })}
          onEditItem={(model) => setItemModelDialog({ open: true, model })}
          onToggleItem={(model) => void toggleItemModel(model)}
          onCreateCase={() => setCaseModelDialog({ open: true, model: null })}
          onEditCase={(model) => setCaseModelDialog({ open: true, model })}
          onToggleCase={(model) => void toggleCaseModel(model)}
        />
      ) : null}

      {tab === 'categorias' ? (
        <CategoriesTab
          categories={categories}
          canManage={canManage}
          onCreate={() => setCategoryDialog({ open: true, category: null })}
          onEdit={(category) => setCategoryDialog({ open: true, category })}
          onToggle={(category) => void toggleCategory(category)}
        />
      ) : null}

      <WarehouseCategoryDialog
        open={categoryDialog.open}
        onOpenChange={(open) => setCategoryDialog({ open, category: open ? categoryDialog.category : null })}
        category={categoryDialog.category}
        onSaved={handleSaved}
      />
      <WarehouseItemModelDialog
        open={itemModelDialog.open}
        onOpenChange={(open) => setItemModelDialog({ open, model: open ? itemModelDialog.model : null })}
        categories={activeCategories}
        itemModel={itemModelDialog.model}
        onSaved={handleSaved}
      />
      <WarehouseCaseModelDialog
        open={caseModelDialog.open}
        onOpenChange={(open) => setCaseModelDialog({ open, model: open ? caseModelDialog.model : null })}
        categories={activeCategories}
        caseModel={caseModelDialog.model}
        onSaved={handleSaved}
      />
      <WarehouseAssetCreateDialog
        open={assetCreateOpen}
        onOpenChange={setAssetCreateOpen}
        warehouses={warehouses}
        onSaved={handleSaved}
      />
      <WarehouseAssetDetailDialog
        open={Boolean(assetDetailId)}
        assetId={assetDetailId}
        warehouses={warehouses}
        onOpenChange={(open) => {
          if (!open) setAssetDetailId(null);
        }}
        canManage={canManage}
        onSaved={handleSaved}
      />
      <WarehouseCaseCreateDialog
        open={caseCreateOpen}
        onOpenChange={setCaseCreateOpen}
        warehouses={warehouses}
        onSaved={handleSaved}
      />
      <WarehouseCaseDetailDialog
        open={Boolean(caseDetailId)}
        caseId={caseDetailId}
        warehouses={warehouses}
        onOpenChange={(open) => {
          if (!open) setCaseDetailId(null);
        }}
        canManage={canManage}
        onSaved={handleSaved}
      />
    </div>
  );
}

function AssetsTab({
  categories,
  warehouses,
  canManage,
  refreshToken,
  onCreate,
  onOpen,
}: {
  categories: WarehouseCategory[];
  warehouses: WarehouseLocation[];
  canManage: boolean;
  refreshToken: number;
  onCreate: () => void;
  onOpen: (id: string) => void;
}) {
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q);
  const [categoryId, setCategoryId] = useState('');
  const [itemModelId, setItemModelId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [status, setStatus] = useState<WarehouseAssetListQuery['status']>('ALL');
  const [inCase, setInCase] = useState<WarehouseAssetListQuery['inCase']>('ALL');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: WarehouseAsset[]; total: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [debouncedQ, categoryId, itemModelId, warehouseId, status, inCase]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void listWarehouseAssets({
      q: debouncedQ.trim() || undefined,
      categoryId: categoryId || undefined,
      itemModelId: itemModelId || undefined,
      warehouseId: warehouseId || undefined,
      status,
      inCase,
      page,
      pageSize: 20,
    })
      .then((response) => {
        if (active) setData({ items: response.items, total: response.total });
      })
      .catch((caught) => {
        if (active) setError(getErrorMessage(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedQ, categoryId, itemModelId, warehouseId, status, inCase, page, refreshToken]);

  const items = data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / 20));

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-col gap-3 rounded-xl border border-border/70 bg-card p-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2 xl:grid-cols-5">
          <div className="relative xl:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Buscar código, serial ou modelo..."
              className="pl-9"
              aria-label="Buscar patrimônios"
            />
          </div>
          <Select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} aria-label="Categoria dos patrimônios">
            <option value="">Todas as categorias</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </Select>
          <SearchableSelect
            id="warehouse-asset-filter-model"
            value={itemModelId || null}
            onChange={(value) => setItemModelId(value ?? '')}
            placeholder="Todos os modelos"
            searchPlaceholder="Buscar modelo por nome, marca ou código..."
            allowClear
            clearAriaLabel="Limpar filtro de modelo"
            loadOptions={async (query) => {
              const models = await listWarehouseItemModels({
                q: query || undefined,
                categoryId: categoryId || undefined,
                isActive: 'all',
                limit: 30,
              });
              return {
                options: models.map(itemModelOption),
                hasMore: models.length >= 30,
              };
            }}
            renderOption={renderItemModelOption}
            aria-label="Modelo dos patrimônios"
          />
          <SearchableSelect
            id="warehouse-asset-filter-warehouse"
            value={warehouseId || null}
            onChange={(value) => setWarehouseId(value ?? '')}
            options={[
              { value: 'NONE', label: 'Sem armazém' },
              ...warehouses.map(warehouseLocationOption),
            ]}
            renderOption={renderWarehouseLocationOption}
            placeholder="Todos os armazéns"
            searchPlaceholder="Buscar armazém por nome ou cidade..."
            allowClear
            clearAriaLabel="Limpar filtro de armazém"
            emptyMessage="Nenhum armazém encontrado."
            aria-label="Armazém dos patrimônios"
          />
          <Select value={status} onChange={(event) => setStatus(event.target.value as WarehouseAssetListQuery['status'])} aria-label="Status dos patrimônios">
            <option value="ALL">Todos os status</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </Select>
          <Select value={inCase} onChange={(event) => setInCase(event.target.value as WarehouseAssetListQuery['inCase'])} aria-label="Vínculo dos patrimônios">
            <option value="ALL">Todos os vínculos</option>
            <option value="YES">Em case</option>
            <option value="NO">Avulsos</option>
          </Select>
        </div>
        {canManage ? (
          <Button type="button" onClick={onCreate} className="shrink-0">
            <CirclePlus className="size-4" />
            Novo Patrimônio / Lote
          </Button>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>
      ) : null}

      {loading && items.length === 0 ? (
        <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Carregando patrimônios...
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Box}
          title="Nenhum patrimônio encontrado"
          description="Cadastre um patrimônio ou lote para iniciar o estoque físico."
        />
      ) : (
        <>
          <div className="grid gap-2 md:grid-cols-2 lg:hidden">
            {items.map((asset) => (
              <button
                key={asset.id}
                type="button"
                onClick={() => onOpen(asset.id)}
                className="min-w-0 rounded-xl border border-border/70 bg-card p-3 text-left shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <WarehouseModelImage path={asset.thumbPath} alt={asset.itemModelName} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="font-mono text-[10px]">{asset.assetCode}</Badge>
                      <WarehouseStatusBadge status={asset.status} />
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm font-semibold">{asset.itemModelName}</p>
                    <p className="text-xs text-muted-foreground">{asset.categoryName}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {asset.caseCode ? `Case ${asset.caseCode}` : 'Avulso'} · {asset.locationLabel ?? 'Sem local'}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {asset.warehouse?.name ?? 'Sem armazém'}
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>

          <div className="hidden overflow-x-auto rounded-xl border border-border/70 bg-card lg:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-44 pl-4">Patrimônio</TableHead>
                  <TableHead className="min-w-56">Modelo / Categoria</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Case</TableHead>
                  <TableHead>Armazém</TableHead>
                  <TableHead>Localização</TableHead>
                  <TableHead className="pr-4 text-right">Ação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((asset) => (
                  <TableRow key={asset.id}>
                    <TableCell className="pl-4">
                      <div className="flex items-center gap-3">
                        <WarehouseModelImage path={asset.thumbPath} alt={asset.itemModelName} />
                        <div className="min-w-0">
                          <Badge variant="outline" className="font-mono text-[10px]">{asset.assetCode}</Badge>
                          <p className="mt-1 truncate text-xs text-muted-foreground">{asset.serialNumber ?? 'Sem serial'}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <p className="font-medium">{asset.itemModelName}</p>
                      <p className="text-xs text-muted-foreground">{asset.categoryName}</p>
                    </TableCell>
                    <TableCell><WarehouseStatusBadge status={asset.status} /></TableCell>
                    <TableCell>
                      {asset.caseCode ? <Badge variant="muted" className="font-mono text-[10px]">{asset.caseCode}</Badge> : <span className="text-xs text-muted-foreground">Avulso</span>}
                    </TableCell>
                    <TableCell className="min-w-36">
                      {asset.warehouse ? (
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium">{asset.warehouse.name}</p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {asset.warehouse.city}/{asset.warehouse.state}
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">Sem armazém</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">{asset.locationLabel ?? '—'}</TableCell>
                    <TableCell className="pr-4 text-right">
                      <Button type="button" variant="outline" size="sm" onClick={() => onOpen(asset.id)}>
                        Abrir
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <Pagination page={page} totalPages={totalPages} total={data?.total ?? 0} onChange={setPage} />
        </>
      )}
    </div>
  );
}

function CasesTab({
  categories,
  warehouses,
  canManage,
  refreshToken,
  onCreate,
  onOpen,
}: {
  categories: WarehouseCategory[];
  warehouses: WarehouseLocation[];
  canManage: boolean;
  refreshToken: number;
  onCreate: () => void;
  onOpen: (id: string) => void;
}) {
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q);
  const [categoryId, setCategoryId] = useState('');
  const [caseModelId, setCaseModelId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [status, setStatus] = useState<WarehouseCaseListQuery['status']>('ALL');
  const [integrityStatus, setIntegrityStatus] = useState<WarehouseCaseListQuery['integrityStatus']>('ALL');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: WarehouseCase[]; total: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [debouncedQ, categoryId, caseModelId, warehouseId, status, integrityStatus]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void listWarehouseCases({
      q: debouncedQ.trim() || undefined,
      categoryId: categoryId || undefined,
      caseModelId: caseModelId || undefined,
      warehouseId: warehouseId || undefined,
      status,
      integrityStatus,
      page,
      pageSize: 20,
    })
      .then((response) => {
        if (active) setData({ items: response.items, total: response.total });
      })
      .catch((caught) => {
        if (active) setError(getErrorMessage(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedQ, categoryId, caseModelId, warehouseId, status, integrityStatus, page, refreshToken]);

  const items = data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / 20));

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-col gap-3 rounded-xl border border-border/70 bg-card p-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2 xl:grid-cols-5">
          <div className="relative xl:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Buscar código, serial ou modelo..." className="pl-9" aria-label="Buscar cases" />
          </div>
          <Select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} aria-label="Categoria dos cases">
            <option value="">Todas as categorias</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </Select>
          <SearchableSelect
            id="warehouse-case-filter-model"
            value={caseModelId || null}
            onChange={(value) => setCaseModelId(value ?? '')}
            placeholder="Todos os modelos de case"
            searchPlaceholder="Buscar modelo de case por nome ou categoria..."
            allowClear
            clearAriaLabel="Limpar filtro de modelo de case"
            loadOptions={async (query) => {
              const models = await listWarehouseCaseModels({
                q: query || undefined,
                categoryId: categoryId || undefined,
                isActive: 'all',
                limit: 30,
              });
              return {
                options: models.map(caseModelOption),
                hasMore: models.length >= 30,
              };
            }}
            renderOption={renderCaseModelOption}
            aria-label="Modelo dos cases"
          />
          <SearchableSelect
            id="warehouse-case-filter-warehouse"
            value={warehouseId || null}
            onChange={(value) => setWarehouseId(value ?? '')}
            options={[
              { value: 'NONE', label: 'Sem armazém' },
              ...warehouses.map(warehouseLocationOption),
            ]}
            renderOption={renderWarehouseLocationOption}
            placeholder="Todos os armazéns"
            searchPlaceholder="Buscar armazém por nome ou cidade..."
            allowClear
            clearAriaLabel="Limpar filtro de armazém"
            emptyMessage="Nenhum armazém encontrado."
            aria-label="Armazém dos cases"
          />
          <Select value={status} onChange={(event) => setStatus(event.target.value as WarehouseCaseListQuery['status'])} aria-label="Status dos cases">
            <option value="ALL">Todos os status</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
          <Select value={integrityStatus} onChange={(event) => setIntegrityStatus(event.target.value as WarehouseCaseListQuery['integrityStatus'])} aria-label="Integridade dos cases">
            <option value="ALL">Todas as integridades</option>
            {Object.entries(INTEGRITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        </div>
        {canManage ? (
          <Button type="button" onClick={onCreate} className="shrink-0">
            <CirclePlus className="size-4" />
            Novo Case / Lote
          </Button>
        ) : null}
      </div>

      {error ? <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div> : null}

      {loading && items.length === 0 ? (
        <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Carregando cases...
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon={Boxes} title="Nenhum case encontrado" description="Crie um case ou lote para controlar a integridade dos cases físicos." />
      ) : (
        <>
          <div className="grid gap-2 md:grid-cols-2 lg:hidden">
            {items.map((caseItem) => (
              <button key={caseItem.id} type="button" onClick={() => onOpen(caseItem.id)} className="min-w-0 rounded-xl border border-border/70 bg-card p-3 text-left shadow-xs">
                <div className="flex items-start gap-3">
                  <WarehouseModelImage path={caseItem.thumbPath} alt={caseItem.caseModelName} icon="case" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="font-mono text-[10px]">{caseItem.caseCode}</Badge>
                      <WarehouseStatusBadge status={caseItem.status} />
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm font-semibold">{caseItem.caseModelName}</p>
                    <p className="text-xs text-muted-foreground">{caseItem.categoryName}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <WarehouseIntegrityBadge status={caseItem.integrityStatus} />
                      <span className="text-xs text-muted-foreground">{caseItemSummary(caseItem)}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {caseItem.warehouse?.name ?? 'Sem armazém'}
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>

          <div className="hidden overflow-x-auto rounded-xl border border-border/70 bg-card lg:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-44 pl-4">Case</TableHead>
                  <TableHead className="min-w-48">Modelo / Categoria</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Integridade</TableHead>
                  <TableHead>Itens</TableHead>
                  <TableHead>Armazém</TableHead>
                  <TableHead>Localização</TableHead>
                  <TableHead className="pr-4 text-right">Ação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((caseItem) => (
                  <TableRow key={caseItem.id}>
                    <TableCell className="pl-4">
                      <div className="flex items-center gap-3">
                        <WarehouseModelImage path={caseItem.thumbPath} alt={caseItem.caseModelName} icon="case" />
                        <div className="min-w-0">
                          <Badge variant="outline" className="font-mono text-[10px]">{caseItem.caseCode}</Badge>
                          <p className="mt-1 text-xs text-muted-foreground">{caseItem.serialNumber ?? 'Sem serial'}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <p className="font-medium">{caseItem.caseModelName}</p>
                      <p className="text-xs text-muted-foreground">{caseItem.categoryName}</p>
                    </TableCell>
                    <TableCell><WarehouseStatusBadge status={caseItem.status} /></TableCell>
                    <TableCell><WarehouseIntegrityBadge status={caseItem.integrityStatus} /></TableCell>
                    <TableCell className="text-xs">{caseItemSummary(caseItem)}</TableCell>
                    <TableCell className="min-w-36">
                      {caseItem.warehouse ? (
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium">{caseItem.warehouse.name}</p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {caseItem.warehouse.city}/{caseItem.warehouse.state}
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">Sem armazém</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">{caseItem.locationLabel ?? '—'}</TableCell>
                    <TableCell className="pr-4 text-right">
                      <Button type="button" variant="outline" size="sm" onClick={() => onOpen(caseItem.id)}>
                        Abrir
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <Pagination page={page} totalPages={totalPages} total={data?.total ?? 0} onChange={setPage} />
        </>
      )}
    </div>
  );
}

function ModelsTab({
  categories,
  canManage,
  refreshToken,
  onCreateItem,
  onEditItem,
  onToggleItem,
  onCreateCase,
  onEditCase,
  onToggleCase,
}: {
  categories: WarehouseCategory[];
  canManage: boolean;
  refreshToken: number;
  onCreateItem: () => void;
  onEditItem: (model: WarehouseItemModel) => void;
  onToggleItem: (model: WarehouseItemModel) => void;
  onCreateCase: () => void;
  onEditCase: (model: WarehouseCaseModel) => void;
  onToggleCase: (model: WarehouseCaseModel) => void;
}) {
  const [kind, setKind] = useState<'item' | 'case'>('item');
  const [categoryId, setCategoryId] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q);
  const [itemModels, setItemModels] = useState<WarehouseItemModel[]>([]);
  const [caseModels, setCaseModels] = useState<WarehouseCaseModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const query = {
      q: debouncedQ.trim() || undefined,
      categoryId: categoryId || undefined,
      isActive: includeArchived ? ('all' as const) : ('true' as const),
      limit: 100,
    };

    const request =
      kind === 'item'
        ? listWarehouseItemModels(query).then((items) => setItemModels(items))
        : listWarehouseCaseModels(query).then((items) => setCaseModels(items));

    void request
      .catch((caught) => {
        if (active) setError(getErrorMessage(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [kind, debouncedQ, categoryId, includeArchived, refreshToken]);

  const models = kind === 'item' ? itemModels : caseModels;

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-col gap-3 rounded-xl border border-border/70 bg-card p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-1 rounded-xl border border-border/70 bg-muted/20 p-1" role="group" aria-label="Tipo de modelo">
            <button
              type="button"
              onClick={() => setKind('item')}
              aria-pressed={kind === 'item'}
              className={cn('min-h-10 rounded-lg px-3 text-sm font-medium', kind === 'item' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}
            >
              Modelos de Item
            </button>
            <button
              type="button"
              onClick={() => setKind('case')}
              aria-pressed={kind === 'case'}
              className={cn('min-h-10 rounded-lg px-3 text-sm font-medium', kind === 'case' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}
            >
              Modelos de Case
            </button>
          </div>
          {canManage ? (
            <Button type="button" onClick={kind === 'item' ? onCreateItem : onCreateCase}>
              <CirclePlus className="size-4" />
              {kind === 'item' ? 'Novo Modelo de Item' : 'Novo Modelo de Case'}
            </Button>
          ) : null}
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <div className="relative xl:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Buscar modelo por nome, marca, código ou categoria..." className="pl-9" aria-label="Buscar modelos" />
          </div>
          <Select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} aria-label="Categoria dos modelos">
            <option value="">Todas as categorias</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </Select>
          <label className="flex min-h-10 items-center gap-2 rounded-lg border border-border/70 px-3 text-sm">
            <Checkbox checked={includeArchived} onCheckedChange={(checked) => setIncludeArchived(checked === true)} aria-label="Mostrar arquivados" />
            Mostrar arquivados
          </label>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>
      ) : null}

      {loading && models.length === 0 ? (
        <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Carregando modelos...
        </div>
      ) : kind === 'item' ? (
        itemModels.length === 0 ? (
          <EmptyState icon={Package} title="Nenhum modelo de item" description="Cadastre o primeiro modelo para gerar patrimônios." />
        ) : (
          <>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {itemModels.map((model) => (
                <Card key={model.id} className="min-w-0 gap-0 p-3">
                  <div className="flex items-start gap-3">
                    <WarehouseModelImage path={model.thumbPath} alt={model.name} className="size-16" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="font-mono text-[10px]">{model.categoryPrefix}</Badge>
                        <Badge variant={model.isActive ? 'success' : 'muted'}>{model.isActive ? 'Ativo' : 'Arquivado'}</Badge>
                        <Badge variant="outline">{model.itemKind === 'EQUIPAMENTO' ? 'Equipamento' : 'Acessório'}</Badge>
                        {!model.trackByAsset ? (
                          <Badge variant="warning">Por quantidade</Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 line-clamp-2 text-sm font-semibold">{model.name}</p>
                      <p className="text-xs text-muted-foreground">{model.categoryName}{model.brand ? ` · ${model.brand}` : ''}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {model.trackByAsset
                          ? `${model.assetCounts.total} patrimônio(s) · ${model.assetCounts.available} disponível(is)`
                          : `${model.bulkStockQuantity} unidade(s) em estoque · conferência por quantidade`}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-border/60 pt-2">
                    {canManage ? (
                      <>
                        <Button type="button" variant="outline" size="sm" onClick={() => onEditItem(model)}>
                          <Edit3 className="size-4" />
                          Editar
                        </Button>
                        <ArchiveButton isActive={model.isActive} canManage={canManage} onToggle={() => onToggleItem(model)} label={model.name} />
                      </>
                    ) : <span className="text-xs text-muted-foreground">Somente leitura</span>}
                  </div>
                </Card>
              ))}
            </div>
            {itemModels.length >= 100 ? (
              <p className="text-xs text-muted-foreground">Mostrando os 100 primeiros modelos — refine a busca.</p>
            ) : null}
          </>
        )
      ) : caseModels.length === 0 ? (
        <EmptyState icon={Boxes} title="Nenhum modelo de case" description="Cadastre um modelo com composição esperada para controlar integridade." />
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {caseModels.map((model) => (
              <Card key={model.id} className="min-w-0 gap-0 p-3">
                <div className="flex items-start gap-3">
                  <WarehouseModelImage path={model.thumbPath} alt={model.name} className="size-16" icon="case" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="font-mono text-[10px]">{model.categoryPrefix}</Badge>
                      <Badge variant={model.isActive ? 'success' : 'muted'}>{model.isActive ? 'Ativo' : 'Arquivado'}</Badge>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm font-semibold">{model.name}</p>
                    <p className="text-xs text-muted-foreground">{model.categoryName}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {model.caseCounts.total} case(s) · ${model.caseCounts.complete} completo(s)
                    </p>
                  </div>
                </div>
                <div className="mt-2 space-y-1 rounded-lg border border-border/60 bg-muted/10 p-2 text-xs text-muted-foreground">
                  <p className="font-medium text-foreground">Composição</p>
                  {model.items.length === 0 ? <p>Sem composição</p> : model.items.map((item) => (
                    <p key={item.id} className="truncate">{item.expectedQuantity}× {item.itemModelName}</p>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-border/60 pt-2">
                  {canManage ? (
                    <>
                      <Button type="button" variant="outline" size="sm" onClick={() => onEditCase(model)}>
                        <Edit3 className="size-4" />
                        Editar
                      </Button>
                      <ArchiveButton isActive={model.isActive} canManage={canManage} onToggle={() => onToggleCase(model)} label={model.name} />
                    </>
                  ) : <span className="text-xs text-muted-foreground">Somente leitura</span>}
                </div>
              </Card>
            ))}
          </div>
          {caseModels.length >= 100 ? (
            <p className="text-xs text-muted-foreground">Mostrando os 100 primeiros modelos — refine a busca.</p>
          ) : null}
        </>
      )}
    </div>
  );
}

function DispatchTab({ canManage }: { canManage: boolean }) {
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q);
  const [eventStatus, setEventStatus] =
    useState<WarehouseDispatchEventListQuery['eventStatus']>('ALL');
  const [dispatchStatus, setDispatchStatus] =
    useState<WarehouseDispatchEventListQuery['dispatchStatus']>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<WarehouseDispatchEventListResponse | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const PAGE_SIZE = 20;

  useEffect(() => {
    setPage(1);
  }, [debouncedQ, eventStatus, dispatchStatus, dateFrom, dateTo]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void listWarehouseDispatchEvents({
      q: debouncedQ.trim() || undefined,
      eventStatus,
      dispatchStatus,
      dateFrom: dateFrom
        ? new Date(`${dateFrom}T00:00:00`).toISOString()
        : undefined,
      dateTo: dateTo
        ? new Date(`${dateTo}T23:59:59.999`).toISOString()
        : undefined,
      page,
      pageSize: PAGE_SIZE,
    })
      .then((response) => {
        if (active) setData(response);
      })
      .catch((caught) => {
        if (active) setError(getErrorMessage(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedQ, eventStatus, dispatchStatus, dateFrom, dateTo, page]);

  const items = data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  return (
    <div className="min-w-0 space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        <WarehouseKpi
          label="Aguardando separação"
          value={data?.kpis.awaitingSeparation ?? '—'}
          tone="warning"
        />
        <WarehouseKpi
          label="Prontos para saída"
          value={data?.kpis.readyForCheckout ?? '—'}
          tone="success"
        />
        <WarehouseKpi label="Em campo" value={data?.kpis.inField ?? '—'} />
        <WarehouseKpi
          label="Com avaria"
          value={data?.kpis.withDamage ?? '—'}
          tone="danger"
        />
      </div>

      <Card className="gap-0 p-3">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Buscar evento, cliente, local..."
              className="pl-9"
              aria-label="Buscar eventos na expedição"
            />
          </div>
          <Select
            value={eventStatus}
            onChange={(event) =>
              setEventStatus(
                event.target
                  .value as WarehouseDispatchEventListQuery['eventStatus'],
              )
            }
            aria-label="Status do evento"
          >
            <option value="ALL">Todos os eventos</option>
            <option value="PLANEJAMENTO">Planejamento</option>
            <option value="EM_EXECUCAO">Em execução</option>
            <option value="FINALIZADO">Finalizado</option>
            <option value="CANCELADO">Cancelado</option>
          </Select>
          <Select
            value={dispatchStatus}
            onChange={(event) =>
              setDispatchStatus(
                event.target
                  .value as WarehouseDispatchEventListQuery['dispatchStatus'],
              )
            }
            aria-label="Status da expedição"
          >
            <option value="ALL">Toda a expedição</option>
            {Object.entries(WAREHOUSE_DISPATCH_STATUS_LABELS).map(
              ([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ),
            )}
          </Select>
        </div>
        <div className="mt-3 grid gap-3 border-t border-border/60 pt-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              Data inicial
            </p>
            <DatePicker
              id="dispatch-date-from"
              value={dateFrom}
              onChange={setDateFrom}
              placeholder="Data inicial"
              aria-label="Filtrar expedição a partir de"
            />
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              Data final
            </p>
            <DatePicker
              id="dispatch-date-to"
              value={dateTo}
              onChange={setDateTo}
              placeholder="Data final"
              aria-label="Filtrar expedição até"
            />
          </div>
        </div>
      </Card>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {loading && items.length === 0 ? (
        <Card className="items-center justify-center py-12 text-center">
          <Truck className="size-8 animate-pulse text-muted-foreground" />
          <p className="mt-2 text-sm text-muted-foreground">
            Carregando expedição...
          </p>
        </Card>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Truck}
          title="Nenhuma lista recebida"
          description="A expedição mostra os eventos cuja lista de reserva foi enviada pela Logística."
        />
      ) : (
        <>
          <div className="grid gap-3 lg:hidden">
            {items.map((event) => (
              <div key={event.eventId} className="min-w-0 space-y-2">
                <Link
                  to={`/armazem/expedicao/${event.eventId}`}
                  className="block min-w-0 rounded-xl border border-border/70 bg-card p-4 shadow-sm transition-colors hover:border-primary/40 hover:bg-muted/10"
                >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold text-muted-foreground">
                      {event.eventCode}
                    </p>
                    <p className="mt-0.5 truncate font-medium">
                      {event.eventName}
                    </p>
                  </div>
                  <WarehouseDispatchStatusBadge status={event.dispatchStatus} />
                </div>
                <p className="mt-2 truncate text-xs text-muted-foreground">
                  {event.clientDisplayName} · {event.venueName}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {formatDateTime(event.eventStartAt)} →{' '}
                  {formatDateTime(event.eventEndAt)}
                </p>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Separados {event.allocatedUnits}/{event.demandedUnits} · Em
                  campo {event.checkedOutUnits} · Devolvidos{' '}
                  {event.returnedUnits}
                </p>
                </Link>
                <Button asChild variant="outline" size="sm" className="w-full">
                  <Link to={`/armazem/expedicao/${event.eventId}/conferencia`}>
                    <ScanLine className="size-4" />
                    Abrir Conferência (QR / Leitor)
                  </Link>
                </Button>
              </div>
            ))}
          </div>

          <Card className="hidden gap-0 overflow-hidden p-0 lg:block">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Evento</TableHead>
                    <TableHead>Cliente / Local</TableHead>
                    <TableHead>Janela</TableHead>
                    <TableHead>Separação</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((event) => (
                    <TableRow key={event.eventId} className="align-top">
                      <TableCell>
                        <Link
                          to={`/armazem/expedicao/${event.eventId}`}
                          className="block min-w-0 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          <p className="font-mono text-xs font-semibold text-muted-foreground">
                            {event.eventCode}
                          </p>
                          <p className="mt-0.5 max-w-56 truncate font-medium">
                            {event.eventName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {formatDateTime(event.eventStartAt)} →{' '}
                            {formatDateTime(event.eventEndAt)}
                          </p>
                        </Link>
                      </TableCell>
                      <TableCell>
                        <p className="max-w-48 truncate text-sm">
                          {event.clientDisplayName}
                        </p>
                        <p className="mt-0.5 max-w-56 truncate text-xs text-muted-foreground">
                          {event.venueName} · {event.venueCityUf}
                        </p>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {event.logisticsDepartureAt &&
                        event.logisticsReturnAt ? (
                          <>
                            <p>{formatDateTime(event.logisticsDepartureAt)}</p>
                            <p>{formatDateTime(event.logisticsReturnAt)}</p>
                          </>
                        ) : (
                          <Badge variant="warning">Pendente</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        <p>
                          Separados {event.allocatedUnits}/
                          {event.demandedUnits}
                        </p>
                        <p>Em campo: {event.checkedOutUnits}</p>
                        <p>Devolvidos: {event.returnedUnits}</p>
                        {event.damagedUnits > 0 ? (
                          <p className="text-red-700">
                            Avariados: {event.damagedUnits}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <WarehouseDispatchStatusBadge
                          status={event.dispatchStatus}
                        />
                      </TableCell>
                      <TableCell>
                        <Button asChild variant="outline" size="sm">
                          <Link
                            to={`/armazem/expedicao/${event.eventId}/conferencia`}
                          >
                            <ScanLine className="size-4" />
                            {canManage ? 'Conferência' : 'Visualizar'}
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Card>

          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-xs text-muted-foreground">
              {data?.total ?? 0} evento(s) · página {page} de {totalPages}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1 || loading}
              >
                Anterior
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setPage((current) => Math.min(totalPages, current + 1))
                }
                disabled={page >= totalPages || loading}
              >
                Próxima
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function CategoriesTab({
  categories,
  canManage,
  onCreate,
  onEdit,
  onToggle,
}: {
  categories: WarehouseCategory[];
  canManage: boolean;
  onCreate: () => void;
  onEdit: (category: WarehouseCategory) => void;
  onToggle: (category: WarehouseCategory) => void;
}) {
  const [q, setQ] = useState('');
  const filtered = categories.filter(
    (category) =>
      !q ||
      category.name.toLowerCase().includes(q.toLowerCase()) ||
      category.prefix.toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-col gap-2 rounded-xl border border-border/70 bg-card p-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Buscar categoria ou prefixo..." className="pl-9" aria-label="Buscar categorias" />
        </div>
        {canManage ? (
          <Button type="button" onClick={onCreate}>
            <CirclePlus className="size-4" />
            Nova Categoria
          </Button>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={Tags} title="Nenhuma categoria" description="Crie categorias com prefixo para gerar códigos de patrimônios e cases." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((category) => (
            <Card key={category.id} className="min-w-0 gap-0 p-3">
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted font-mono text-xs font-semibold">
                  {category.prefix}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="min-w-0 truncate text-sm font-semibold">{category.name}</p>
                    <Badge variant={category.isActive ? 'success' : 'muted'}>{category.isActive ? 'Ativa' : 'Arquivada'}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{category.description ?? 'Sem descrição'}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-border/60 pt-2">
                {canManage ? (
                  <>
                    <Button type="button" variant="outline" size="sm" onClick={() => onEdit(category)}>
                      <Edit3 className="size-4" />
                      Editar
                    </Button>
                    <ArchiveButton isActive={category.isActive} canManage={canManage} onToggle={() => onToggle(category)} label={category.name} />
                  </>
                ) : <span className="text-xs text-muted-foreground">Somente leitura</span>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function Pagination({
  page,
  totalPages,
  total,
  onChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  onChange: (page: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
      <span>{total} registro(s)</span>
      {totalPages > 1 ? (
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onChange(Math.max(1, page - 1))} disabled={page <= 1}>
            Anterior
          </Button>
          <span>Página {page} de {totalPages}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => onChange(Math.min(totalPages, page + 1))} disabled={page >= totalPages}>
            Próxima
          </Button>
        </div>
      ) : null}
    </div>
  );
}

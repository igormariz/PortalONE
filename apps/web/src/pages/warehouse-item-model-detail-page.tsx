import { useEffect, useState } from 'react';
import type {
  WarehouseAsset,
  WarehouseAssetCaseLinkFilter,
  WarehouseAssetStatusFilter,
  WarehouseCategory,
  WarehouseItemModelDetail,
} from '@portalone/shared';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Box,
  Boxes,
  CheckCircle2,
  Cpu,
  Layers,
  Loader2,
  Pencil,
  Plug,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  Trash2,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useCanDeleteRecords, usePermission } from '@/auth/use-permission';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { useValidationAlert } from '@/components/ui/floating-alert';
import { Input } from '@/components/ui/input';
import {
  SearchableSelect,
  type SearchableSelectOption,
} from '@/components/ui/searchable-select';
import {
  CategoryPill,
  PhysicalWarehouseChip,
  StudioEmptyState,
  StudioKpiCard,
} from '@/components/ui/studio-primitives';
import {
  WarehouseAssetCreateDialog,
  WarehouseAssetDetailDialog,
} from '@/components/warehouse/asset-dialogs';
import { WarehouseCaseDetailDialog } from '@/components/warehouse/case-dialogs';
import { WarehouseItemModelDialog } from '@/components/warehouse/item-model-dialog';
import {
  WarehouseModelImage,
  WarehouseStatusBadge,
  formatModelDimensions,
} from '@/components/warehouse/warehouse-common';
import {
  renderWarehouseLocationOption,
  warehouseLocationOption,
} from '@/components/warehouse/warehouse-search-options';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { getErrorMessage } from '@/lib/format';
import {
  deleteWarehouseAsset,
  deleteWarehouseItemModel,
  getWarehouseItemModel,
  listWarehouseAssets,
  listWarehouseCategories,
  listWarehouses,
  setWarehouseItemModelActive,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

const ASSET_STATUS_FILTERS: Array<{
  value: WarehouseAssetStatusFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'DISPONIVEL', label: 'Disponível' },
  { value: 'ALOCADO', label: 'Alocado' },
  { value: 'EM_CAMPO', label: 'Em campo' },
  { value: 'MANUTENCAO', label: 'Manutenção' },
  { value: 'AVARIADO', label: 'Avariado' },
];

const CASE_LINK_FILTERS: Array<{
  value: WarehouseAssetCaseLinkFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'LINKED', label: 'Em Case' },
  { value: 'UNLINKED', label: 'Livres' },
];

function formatAcquisitionDate(value: string | null): string {
  if (!value) return '—';
  const parts = value.slice(0, 10).split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return value;
}

function AssetOperationalBadge({
  asset,
}: {
  asset: Pick<WarehouseAsset, 'status' | 'allocationStatus'>;
}) {
  if (asset.allocationStatus === 'RETIRADO') {
    return <Badge variant="warning">Em campo</Badge>;
  }
  if (asset.allocationStatus === 'ALOCADO') {
    return <Badge variant="secondary">Alocado</Badge>;
  }
  return <WarehouseStatusBadge status={asset.status} />;
}

export function WarehouseItemModelDetailPage() {
  const { modelId } = useParams<{ modelId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const canManage = usePermission('equipment:manage');
  const canDeleteRecords = useCanDeleteRecords();
  const { showValidationAlert } = useValidationAlert();

  const [model, setModel] = useState<WarehouseItemModelDetail | null>(null);
  const [categories, setCategories] = useState<WarehouseCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(() => {
    const state = location.state as { notice?: string } | null;
    return state?.notice ?? null;
  });
  const [refreshTick, setRefreshTick] = useState(0);
  const [archiveBusy, setArchiveBusy] = useState(false);

  // Asset list filters
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [statusFilter, setStatusFilter] =
    useState<WarehouseAssetStatusFilter>('ALL');
  const [warehouseId, setWarehouseId] = useState('');
  const [warehouseOption, setWarehouseOption] =
    useState<SearchableSelectOption | null>(null);
  const [withoutWarehouse, setWithoutWarehouse] = useState(false);
  const [caseLinkFilter, setCaseLinkFilter] =
    useState<WarehouseAssetCaseLinkFilter>('ALL');
  const [page, setPage] = useState(1);

  const [assets, setAssets] = useState<WarehouseAsset[]>([]);
  const [assetsTotal, setAssetsTotal] = useState(0);
  const [assetsLoading, setAssetsLoading] = useState(false);

  // Modals
  const [editModelOpen, setEditModelOpen] = useState(false);
  const [createAssetOpen, setCreateAssetOpen] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<{
    id: string;
    focus: 'qr' | null;
  } | null>(null);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'model'; model: WarehouseItemModelDetail }
    | { kind: 'asset'; asset: WarehouseAsset }
    | null
  >(null);

  useEffect(() => {
    const state = location.state as { notice?: string } | null;
    if (state?.notice) {
      setNotice(state.notice);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    if (!modelId) return;
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([getWarehouseItemModel(modelId), listWarehouseCategories()])
      .then(([detail, categoryRows]) => {
        if (!active) return;
        setModel(detail);
        setCategories(categoryRows);
      })
      .catch((caught) => {
        if (!active) return;
        setError(getErrorMessage(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [modelId, refreshTick]);

  const isTrackedEquipment =
    model?.itemKind === 'EQUIPAMENTO' && model.trackByAsset;

  useEffect(() => {
    if (!modelId || !isTrackedEquipment) {
      setAssets([]);
      setAssetsTotal(0);
      return;
    }
    let active = true;
    setAssetsLoading(true);
    listWarehouseAssets({
      itemModelId: modelId,
      q: debouncedSearch || undefined,
      status: statusFilter,
      warehouseId: withoutWarehouse ? 'NONE' : warehouseId || undefined,
      caseLink: caseLinkFilter,
      page,
      pageSize: 24,
    })
      .then((response) => {
        if (!active) return;
        setAssets(response.items);
        setAssetsTotal(response.total);
      })
      .catch((caught) => {
        if (!active) return;
        setError(getErrorMessage(caught));
      })
      .finally(() => {
        if (active) setAssetsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    modelId,
    isTrackedEquipment,
    debouncedSearch,
    statusFilter,
    warehouseId,
    withoutWarehouse,
    caseLinkFilter,
    page,
    refreshTick,
  ]);

  function handleSaved(message: string) {
    setNotice(message);
    setError(null);
    setRefreshTick((current) => current + 1);
  }

  async function handleToggleArchive() {
    if (!model || !canManage) return;
    setArchiveBusy(true);
    setError(null);
    try {
      await setWarehouseItemModelActive(model.id, !model.isActive);
      handleSaved(
        model.isActive ? 'Modelo arquivado.' : 'Modelo reativado com sucesso.',
      );
    } catch (caught) {
      const message = getErrorMessage(caught);
      setError(message);
      showValidationAlert({
        title: 'Não foi possível alterar o status do modelo',
        messages: [message],
        tone: 'error',
      });
    } finally {
      setArchiveBusy(false);
    }
  }

  if (loading && !model) {
    return (
      <div className="sv-surface flex min-h-60 items-center justify-center gap-2 rounded-3xl p-8 text-sm text-zinc-500">
        <Loader2 className="size-5 animate-spin text-amber-600" />
        Carregando modelo de equipamento...
      </div>
    );
  }

  if (!model) {
    return (
      <div className="space-y-4">
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link to="/armazem?tab=equipamentos-acessorios">
            <ArrowLeft className="size-4" />
            Voltar para Equipamentos &amp; Acessórios
          </Link>
        </Button>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error ?? 'Modelo não encontrado.'}
        </div>
      </div>
    );
  }

  const isAccessory = model.itemKind === 'ACESSORIO';
  const isEmCase = !isAccessory && model.equipmentMode === 'EM_CASE';
  const isBulkEquipment = !isAccessory && !model.trackByAsset;
  const dimensions = formatModelDimensions(model);
  const allocatedOrInField =
    model.summary.allocatedAssets + model.summary.checkedOutAssets;

  return (
    <div className="min-w-0 space-y-6 pb-8">
      {/* Studio Glow Model Header */}
      <section className="sv-surface sv-spotlight-cone rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <Button asChild variant="outline" size="sm" className="rounded-full">
            <Link to="/armazem?tab=equipamentos-acessorios">
              <ArrowLeft className="size-4" />
              Voltar para Equipamentos &amp; Acessórios
            </Link>
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => setRefreshTick((current) => current + 1)}
            >
              <RefreshCw
                className={cn('size-4', loading && 'animate-spin')}
              />
              Atualizar
            </Button>

            {canManage ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => setEditModelOpen(true)}
                >
                  <Pencil className="size-4" />
                  Editar modelo
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="rounded-full"
                  disabled={archiveBusy}
                  onClick={() => void handleToggleArchive()}
                >
                  {archiveBusy ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : model.isActive ? (
                    <Archive className="size-4" />
                  ) : (
                    <RotateCcw className="size-4" />
                  )}
                  {model.isActive ? 'Arquivar' : 'Reativar'}
                </Button>
              </>
            ) : null}

            {canDeleteRecords ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                data-delete-record-button="true"
                onClick={() => setDeleteTarget({ kind: 'model', model })}
              >
                <Trash2 className="size-4" />
                Excluir modelo
              </Button>
            ) : null}

            {canManage && isTrackedEquipment && model.isActive ? (
              <Button
                type="button"
                size="sm"
                className="rounded-full"
                onClick={() => setCreateAssetOpen(true)}
              >
                <Plus className="size-4" />
                Adicionar Equipamento / Lote
              </Button>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <WarehouseModelImage
            path={model.thumbPath}
            alt={model.name}
            className="size-20 rounded-2xl"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <CategoryPill
                name={model.categoryName}
                prefix={model.categoryPrefix}
                color={model.categoryColor}
              />
              {isAccessory ? (
                <Badge variant="warning" className="gap-1">
                  <Plug className="size-3" />
                  Acessório
                </Badge>
              ) : isEmCase ? (
                <Badge variant="warning" className="gap-1">
                  <Boxes className="size-3" />
                  Equipamento em Case
                </Badge>
              ) : (
                <Badge variant="secondary" className="gap-1">
                  <Cpu className="size-3" />
                  Equipamento Individual
                </Badge>
              )}
              {isBulkEquipment ? (
                <Badge variant="outline">Por quantidade</Badge>
              ) : null}
              <Badge variant={model.isActive ? 'success' : 'muted'}>
                {model.isActive ? 'Ativo' : 'Arquivado'}
              </Badge>
              <span className="sv-stencil rounded-full border border-zinc-200 bg-[#faf9f6] px-2.5 py-0.5 text-[11px] font-semibold text-zinc-700">
                Prefixo: {model.codePrefix}
              </span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
              {model.name}
            </h1>

            {model.brand ||
            model.modelCode ||
            model.weightKg !== null ||
            model.powerWatts !== null ||
            dimensions ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600">
                {model.brand ? (
                  <span>
                    Marca: <strong className="text-zinc-900">{model.brand}</strong>
                  </span>
                ) : null}
                {model.modelCode ? (
                  <span>
                    Código comercial:{' '}
                    <strong className="sv-stencil text-zinc-900">
                      {model.modelCode}
                    </strong>
                  </span>
                ) : null}
                {model.weightKg !== null ? (
                  <span>
                    Peso:{' '}
                    <strong className="sv-stencil text-zinc-900">
                      {model.weightKg} kg
                    </strong>
                  </span>
                ) : null}
                {model.powerWatts !== null ? (
                  <span>
                    Potência:{' '}
                    <strong className="sv-stencil text-zinc-900">
                      {model.powerWatts} W
                    </strong>
                  </span>
                ) : null}
                {dimensions ? (
                  <span>
                    Dimensões:{' '}
                    <strong className="sv-stencil text-zinc-900">
                      {dimensions}
                    </strong>
                  </span>
                ) : null}
              </div>
            ) : null}

            {model.notes ? (
              <p className="max-w-3xl text-sm leading-6 text-zinc-600">
                {model.notes}
              </p>
            ) : null}
          </div>
        </div>
      </section>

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

      {!model.isActive ? (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <p className="leading-5">
            Este modelo está <strong>arquivado</strong>. Reative o modelo para
            cadastrar novas unidades de equipamento ou utilizá-lo em novas
            reservas.
          </p>
        </div>
      ) : null}

      {/* KPI Strip / Mode Panel */}
      {isTrackedEquipment ? (
        <section
          className={cn(
            'grid grid-cols-2 gap-3',
            isEmCase ? 'lg:grid-cols-3 xl:grid-cols-5' : 'lg:grid-cols-4',
          )}
        >
          <StudioKpiCard
            label="Total Ativos"
            value={model.summary.totalAssets}
            caption={
              model.summary.retiredAssets > 0
                ? `${model.summary.retiredAssets} baixado(s) no histórico`
                : 'Unidades operacionais cadastradas'
            }
            icon={<Box className="size-4" />}
            spotlight
          />
          <StudioKpiCard
            label="Disponíveis"
            value={model.summary.availableAssets}
            caption="Livres no armazém agora"
            icon={<CheckCircle2 className="size-4" />}
            tone="emerald"
          />
          <StudioKpiCard
            label="Alocados / Em campo"
            value={allocatedOrInField}
            caption={`${model.summary.allocatedAssets} alocado(s) · ${model.summary.checkedOutAssets} em campo`}
            icon={<Truck className="size-4" />}
            tone="blue"
          />
          <StudioKpiCard
            label="Em manutenção"
            value={model.summary.maintenanceAssets}
            caption={
              model.summary.damagedAssets > 0
                ? `${model.summary.damagedAssets} avariado(s)`
                : 'Unidades em revisão técnica'
            }
            icon={<Wrench className="size-4" />}
            tone={
              model.summary.damagedAssets > 0
                ? 'rose'
                : model.summary.maintenanceAssets > 0
                  ? 'amber'
                  : 'default'
            }
          />
          {isEmCase ? (
            <StudioKpiCard
              label="Em Cases / Livres"
              value={`${model.summary.linkedToCaseAssets} / ${model.summary.unlinkedActiveAssets}`}
              caption={`${model.summary.linkedToCaseAssets} em case · ${model.summary.unlinkedActiveAssets} livre(s) p/ case`}
              icon={<Boxes className="size-4" />}
              tone="amber"
            />
          ) : null}
        </section>
      ) : isBulkEquipment ? (
        <section className="sv-surface rounded-3xl p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1.5">
              <p className="sv-eyebrow">CONTROLE POR QUANTIDADE</p>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="sv-stencil text-3xl font-bold text-amber-800 sm:text-4xl">
                  {model.bulkStockQuantity}
                </span>
                <span className="text-sm font-semibold text-zinc-600">
                  unidade(s) em estoque
                </span>
              </div>
              <p className="max-w-2xl text-xs leading-5 text-zinc-600">
                Este modelo é um <strong>Equipamento Individual</strong>{' '}
                controlado por <strong>Nome × Quantidade</strong> (sem código
                individual por peça). Na conferência de saída e retorno do
                Armazém, a equipe informa diretamente as quantidades expedidas e
                devolvidas.
              </p>
            </div>

            {canManage ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0 rounded-full"
                onClick={() => setEditModelOpen(true)}
              >
                <Pencil className="size-4" />
                Ajustar quantidade / modelo
              </Button>
            ) : null}
          </div>
        </section>
      ) : (
        <section className="sv-warm-amber-glow rounded-3xl border p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-amber-300 bg-amber-100/80 text-amber-800">
                <Plug className="size-5" />
              </span>
              <div className="space-y-1.5">
                <p className="sv-eyebrow">ACESSÓRIO EXCLUSIVO PARA CASES</p>
                <h2 className="text-base font-bold text-zinc-900">
                  Acessórios não possuem código individual
                </h2>
                <p className="max-w-2xl text-xs leading-5 text-zinc-700">
                  Modelos classificados como <strong>Acessório</strong> não
                  geram unidades individuais e não podem ser reservados avulsos
                  na Logística. Eles compõem a receita dos{' '}
                  <strong>Modelos de Case</strong> e são conferidos por
                  quantidade dentro de cada Case físico.
                </p>
              </div>
            </div>
            <div className="shrink-0 rounded-2xl border border-amber-300/80 bg-white/85 px-4 py-3 text-right">
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-800">
                Conferidos em Cases
              </p>
              <p className="sv-stencil mt-1 text-2xl font-bold text-amber-950">
                {model.caseAccessoryQuantity} un.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Equipment Units Management Section (tracked models only) */}
      {isTrackedEquipment ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="sv-eyebrow">UNIDADES FÍSICAS DO MODELO</p>
              <h2 className="mt-0.5 text-lg font-bold text-zinc-900">
                Equipamentos cadastrados ({assetsTotal})
              </h2>
            </div>
            {canManage && model.isActive ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={() => setCreateAssetOpen(true)}
              >
                <Plus className="size-4" />
                Novo lote deste modelo
              </Button>
            ) : null}
          </div>

          <div className="sv-glass-bar space-y-3 rounded-3xl p-4">
            <div className="grid gap-3 md:grid-cols-[1fr_280px]">
              <div className="relative min-w-0">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
                <Input
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Buscar por código, nº de série, localização interna ou case..."
                  aria-label="Buscar equipamentos deste modelo"
                  className="pl-9"
                />
              </div>

              <SearchableSelect
                value={warehouseId || null}
                selectedOption={warehouseOption}
                onChange={(val, opt) => {
                  setWarehouseId(val ?? '');
                  setWarehouseOption(opt);
                  setWithoutWarehouse(false);
                  setPage(1);
                }}
                loadOptions={async (query) => {
                  const items = await listWarehouses({
                    q: query || undefined,
                    isActive: 'all',
                    limit: 30,
                  });
                  return {
                    options: items.map(warehouseLocationOption),
                    hasMore: items.length >= 30,
                  };
                }}
                renderOption={renderWarehouseLocationOption}
                placeholder="Todos os armazéns"
                searchPlaceholder="Buscar armazém físico..."
                allowClear
                disabled={withoutWarehouse}
                aria-label="Filtrar equipamentos do modelo por armazém"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {ASSET_STATUS_FILTERS.map((filter) => {
                  const active = statusFilter === filter.value;
                  return (
                    <button
                      key={filter.value}
                      type="button"
                      onClick={() => {
                        setStatusFilter(filter.value);
                        setPage(1);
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
                <span className="mx-1 hidden h-6 w-px bg-zinc-200 sm:block" />
                <button
                  type="button"
                  aria-pressed={statusFilter === 'BAIXADO'}
                  onClick={() => {
                    setStatusFilter('BAIXADO');
                    setPage(1);
                  }}
                  className={cn(
                    'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    statusFilter === 'BAIXADO'
                      ? 'border-rose-300 bg-rose-50 text-rose-800'
                      : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                  )}
                >
                  Baixados
                  <span className="sv-stencil rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px] font-bold text-zinc-600">
                    {model.summary.retiredAssets}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {isEmCase
                  ? CASE_LINK_FILTERS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setCaseLinkFilter(opt.value);
                          setPage(1);
                        }}
                        className={cn(
                          'min-h-8 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
                          caseLinkFilter === opt.value
                            ? 'border-zinc-900 bg-zinc-900 text-white'
                            : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))
                  : null}
                <button
                  type="button"
                  onClick={() => {
                    setWithoutWarehouse((current) => !current);
                    setWarehouseId('');
                    setWarehouseOption(null);
                    setPage(1);
                  }}
                  className={cn(
                    'min-h-8 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
                    withoutWarehouse
                      ? 'border-amber-400 bg-amber-50 text-amber-950'
                      : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                  )}
                >
                  Sem armazém
                </button>
              </div>
            </div>
          </div>

          {statusFilter === 'BAIXADO' ? (
            <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50/80 px-4 py-2.5 text-xs text-rose-800">
              <AlertTriangle className="size-4 shrink-0" />
              Exibindo somente equipamentos baixados deste modelo.
            </div>
          ) : null}

          {assetsLoading ? (
            <div className="sv-surface flex min-h-44 items-center justify-center gap-2 rounded-3xl p-6 text-sm text-zinc-500">
              <Loader2 className="size-4 animate-spin text-amber-600" />
              Carregando equipamentos do modelo...
            </div>
          ) : assets.length === 0 ? (
            <StudioEmptyState
              icon={<Box className="size-5" />}
              title="Nenhum equipamento encontrado para este modelo"
              description={
                search ||
                statusFilter !== 'ALL' ||
                warehouseId ||
                withoutWarehouse ||
                caseLinkFilter !== 'ALL'
                  ? 'Ajuste os filtros acima ou limpe a busca para visualizar todas as unidades cadastradas.'
                  : 'Crie o primeiro lote de equipamentos físicos deste modelo diretamente por aqui.'
              }
              action={
                canManage && model.isActive ? (
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-full"
                    onClick={() => setCreateAssetOpen(true)}
                  >
                    <Plus className="size-4" />
                    Adicionar Equipamento / Lote
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              {/* Mobile & Tablet Cards (< lg) */}
              <div className="grid gap-3 md:grid-cols-2 lg:hidden">
                {assets.map((asset) => (
                  <article
                    key={asset.id}
                    className="sv-surface space-y-3 rounded-2xl p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedAsset({ id: asset.id, focus: null })
                        }
                        className="min-w-0 text-left"
                      >
                        <span className="sv-stencil inline-block rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-xs font-bold text-zinc-900">
                          {asset.assetCode}
                        </span>
                        {asset.serialNumber ? (
                          <p className="sv-stencil mt-1 truncate text-[11px] text-zinc-500">
                            S/N {asset.serialNumber}
                          </p>
                        ) : null}
                      </button>
                      <AssetOperationalBadge asset={asset} />
                    </div>

                    <PhysicalWarehouseChip
                      warehouse={asset.warehouse}
                      locationLabel={asset.locationLabel}
                    />

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                      {asset.acquiredAt ? (
                        <span>
                          Aquisição: {formatAcquisitionDate(asset.acquiredAt)}
                        </span>
                      ) : null}
                      {asset.caseId && asset.caseCode ? (
                        <button
                          type="button"
                          onClick={() => setSelectedCaseId(asset.caseId!)}
                          className="sv-stencil inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-900"
                        >
                          <Boxes className="size-3" />
                          {asset.caseCode}
                          {asset.caseNickname ? ` · ${asset.caseNickname}` : ''}
                        </button>
                      ) : (
                        <Badge variant="outline" className="text-[10px]">
                          Livre (sem case)
                        </Badge>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-full"
                        onClick={() =>
                          setSelectedAsset({ id: asset.id, focus: null })
                        }
                      >
                        <Settings2 className="size-3.5" />
                        Gerenciar
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-full"
                        onClick={() =>
                          setSelectedAsset({ id: asset.id, focus: 'qr' })
                        }
                      >
                        <QrCode className="size-3.5 text-amber-600" />
                        QR Code
                      </Button>
                      {canDeleteRecords ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="col-span-2 rounded-full border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                          data-delete-record-button="true"
                          onClick={(event) => {
                            event.stopPropagation();
                            setDeleteTarget({ kind: 'asset', asset });
                          }}
                        >
                          <Trash2 className="size-3.5" />
                          Excluir equipamento
                        </Button>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>

              {/* Desktop Crisp Studio Table (>= lg) */}
              <div className="sv-table-surface hidden overflow-hidden rounded-3xl lg:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-200/80 bg-[#faf9f6] font-mono text-[11px] uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-4 py-3">Código</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Armazém &amp; Local</th>
                      <th className="px-4 py-3">Nº de Série</th>
                      <th className="px-4 py-3">Aquisição</th>
                      <th className="px-4 py-3">Case Vinculado</th>
                      <th className="px-4 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {assets.map((asset) => (
                      <tr
                        key={asset.id}
                        onClick={() =>
                          setSelectedAsset({ id: asset.id, focus: null })
                        }
                        className="cursor-pointer transition-colors hover:bg-[#faf9f6]/80"
                      >
                        <td className="px-4 py-3 align-middle">
                          <span className="sv-stencil rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-bold text-zinc-900">
                            {asset.assetCode}
                          </span>
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <AssetOperationalBadge asset={asset} />
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <PhysicalWarehouseChip
                            warehouse={asset.warehouse}
                            locationLabel={asset.locationLabel}
                          />
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <span className="sv-stencil text-xs text-zinc-600">
                            {asset.serialNumber ?? '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3 align-middle text-xs text-zinc-600">
                          {formatAcquisitionDate(asset.acquiredAt)}
                        </td>
                        <td
                          className="px-4 py-3 align-middle"
                          onClick={(event) => event.stopPropagation()}
                        >
                          {asset.caseId && asset.caseCode ? (
                            <button
                              type="button"
                              onClick={() => setSelectedCaseId(asset.caseId!)}
                              className="sv-stencil inline-flex max-w-48 items-center gap-1 truncate rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                              title={
                                asset.caseNickname
                                  ? `${asset.caseCode} · ${asset.caseNickname}`
                                  : asset.caseCode
                              }
                            >
                              <Boxes className="size-3 shrink-0" />
                              <span className="truncate">
                                {asset.caseCode}
                                {asset.caseNickname
                                  ? ` · ${asset.caseNickname}`
                                  : ''}
                              </span>
                            </button>
                          ) : (
                            <span className="text-xs text-zinc-400">Livre</span>
                          )}
                        </td>
                        <td
                          className="px-4 py-3 text-right align-middle"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <div className="flex justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="rounded-full"
                              onClick={() =>
                                setSelectedAsset({ id: asset.id, focus: null })
                              }
                            >
                              <Settings2 className="size-3.5" />
                              Gerenciar
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="rounded-full"
                              onClick={() =>
                                setSelectedAsset({ id: asset.id, focus: 'qr' })
                              }
                              aria-label={`Abrir QR Code de ${asset.assetCode}`}
                            >
                              <QrCode className="size-4 text-amber-600" />
                              QR Code
                            </Button>
                            {canDeleteRecords ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                className="rounded-full text-red-600 hover:bg-red-50 hover:text-red-700"
                                data-delete-record-button="true"
                                aria-label={`Excluir equipamento ${asset.assetCode}`}
                                title={`Excluir ${asset.assetCode}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setDeleteTarget({ kind: 'asset', asset });
                                }}
                              >
                                <Trash2 className="size-4" />
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {assetsTotal > 24 ? (
                <div className="flex items-center justify-between pt-2 text-xs text-zinc-500">
                  <span>
                    Mostrando {assets.length} de {assetsTotal} equipamento(s)
                  </span>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      Anterior
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page * 24 >= assetsTotal}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Próxima
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </section>
      ) : null}

      {/* Linked Case Models section (always shown for EM_CASE & ACESSORIO, or when populated) */}
      {isEmCase || isAccessory || model.linkedCaseModels.length > 0 ? (
        <section className="sv-surface space-y-3.5 rounded-3xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="sv-eyebrow">RECEITAS DE CASES VINCULADAS</p>
              <h2 className="mt-0.5 flex items-center gap-2 text-base font-bold text-zinc-900">
                <Layers className="size-4 text-amber-600" />
                Modelos de Case que utilizam este{' '}
                {isAccessory ? 'acessório' : 'equipamento'} (
                {model.linkedCaseModels.length})
              </h2>
            </div>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="rounded-full"
            >
              <Link to="/armazem?tab=cases">Ver Cases</Link>
            </Button>
          </div>

          {model.linkedCaseModels.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-4 text-xs text-zinc-500">
              Nenhum Modelo de Case inclui este{' '}
              {isAccessory ? 'acessório' : 'equipamento'} na receita ainda.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {model.linkedCaseModels.map((caseModel) => (
                <Link
                  key={caseModel.id}
                  to={`/armazem/cases/${caseModel.id}`}
                  className={cn(
                    'flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5 transition-colors hover:border-amber-300/80 hover:bg-amber-50/40',
                    !caseModel.isActive && 'opacity-65',
                  )}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <CategoryPill
                        name={caseModel.categoryName}
                        prefix={caseModel.codePrefix}
                        color={caseModel.categoryColor}
                      />
                      {!caseModel.isActive ? (
                        <Badge variant="muted" className="text-[10px]">
                          Arquivado
                        </Badge>
                      ) : null}
                    </div>
                    <p className="truncate text-sm font-bold text-zinc-900">
                      {caseModel.name}
                    </p>
                    <p className="text-xs text-zinc-600">
                      <strong className="sv-stencil text-zinc-900">
                        {caseModel.requiredQuantity} un.
                      </strong>{' '}
                      por case ·{' '}
                      <strong className="sv-stencil text-zinc-900">
                        {caseModel.activeCaseCount}
                      </strong>{' '}
                      case(s) ativo(s)
                    </p>
                  </div>

                  <span className="sv-stencil rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-900">
                    {caseModel.requiredQuantity * caseModel.activeCaseCount}{' '}
                    vaga(s)
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* Dialogs */}
      <WarehouseItemModelDialog
        open={editModelOpen}
        onOpenChange={setEditModelOpen}
        categories={categories}
        itemModel={model}
        onSaved={(message) => handleSaved(message)}
      />

      <WarehouseAssetCreateDialog
        open={createAssetOpen}
        onOpenChange={setCreateAssetOpen}
        lockedItemModel={model}
        onSaved={handleSaved}
      />

      <WarehouseAssetDetailDialog
        assetId={selectedAsset?.id ?? null}
        open={Boolean(selectedAsset)}
        onOpenChange={(open) => {
          if (!open) setSelectedAsset(null);
        }}
        canManage={canManage}
        onSaved={handleSaved}
        onDeleted={handleSaved}
        onOpenCase={(caseId) => setSelectedCaseId(caseId)}
        initialFocusSection={selectedAsset?.focus ?? null}
        hideOpenModelLink
      />

      <WarehouseCaseDetailDialog
        caseId={selectedCaseId}
        open={Boolean(selectedCaseId)}
        onOpenChange={(open) => {
          if (!open) setSelectedCaseId(null);
        }}
        canManage={canManage}
        onSaved={handleSaved}
        onDeleted={handleSaved}
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        entityLabel={
          deleteTarget?.kind === 'model'
            ? 'modelo de equipamento'
            : 'equipamento'
        }
        itemName={
          deleteTarget?.kind === 'model'
            ? deleteTarget.model.name
            : (deleteTarget?.asset.itemModelName ?? '')
        }
        itemCode={
          deleteTarget?.kind === 'model'
            ? deleteTarget.model.codePrefix
            : (deleteTarget?.asset.assetCode ?? null)
        }
        itemDetails={
          deleteTarget?.kind === 'asset' && deleteTarget.asset.serialNumber
            ? `S/N ${deleteTarget.asset.serialNumber}`
            : undefined
        }
        onConfirm={async () => {
          if (!deleteTarget) return;
          if (deleteTarget.kind === 'model') {
            const name = deleteTarget.model.name;
            await deleteWarehouseItemModel(deleteTarget.model.id);
            navigate('/armazem?tab=equipamentos-acessorios', {
              replace: true,
              state: {
                notice: `Modelo "${name}" excluído permanentemente.`,
              },
            });
            return;
          }
          const code = deleteTarget.asset.assetCode;
          await deleteWarehouseAsset(deleteTarget.asset.id);
          handleSaved(`Equipamento ${code} excluído permanentemente.`);
        }}
      />
    </div>
  );
}

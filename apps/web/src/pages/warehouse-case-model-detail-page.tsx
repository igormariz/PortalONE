import { useEffect, useState } from 'react';
import type {
  WarehouseCase,
  WarehouseCaseModel,
  WarehouseCategory,
  WarehouseIntegrityStatus,
  WarehouseStatus,
} from '@portalone/shared';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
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
import { WarehouseCaseModelDialog } from '@/components/warehouse/case-model-dialog';
import {
  WarehouseCaseCreateDialog,
  WarehouseCaseDetailDialog,
} from '@/components/warehouse/case-dialogs';
import {
  WarehouseIntegrityBadge,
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
  deleteWarehouseCase,
  deleteWarehouseCaseModel,
  getWarehouseCaseModel,
  listWarehouseCases,
  listWarehouseCategories,
  listWarehouses,
  setWarehouseCaseModelActive,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

const STATUS_FILTERS: Array<{
  value: 'ALL' | WarehouseStatus;
  label: string;
}> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'DISPONIVEL', label: 'Disponível' },
  { value: 'MANUTENCAO', label: 'Manutenção' },
  { value: 'AVARIADO', label: 'Avariado' },
];

const INTEGRITY_FILTERS: Array<{
  value: 'ALL' | WarehouseIntegrityStatus;
  label: string;
}> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'COMPLETO', label: 'Completo' },
  { value: 'INCOMPLETO', label: 'Incompleto' },
  { value: 'AVARIADO', label: 'Avariado' },
];

function contentSummary(caseItem: WarehouseCase): string {
  return `${caseItem.linkedAssetCount}/${caseItem.expectedEquipmentCount} equip. · ${caseItem.linkedAccessoryCount}/${caseItem.expectedAccessoryCount} acess.`;
}

function CaseIntegrityAlerts({
  caseItem,
  compact = false,
}: {
  caseItem: WarehouseCase;
  compact?: boolean;
}) {
  if (caseItem.missingItems.length === 0 && caseItem.extraItems.length === 0) {
    return null;
  }

  return (
    <div
      className={cn(
        'space-y-1 rounded-xl border-l-2 border-amber-500 bg-amber-50/80 px-2.5 py-1.5 text-[11px] text-amber-950',
        compact && 'text-[10px]',
      )}
    >
      {caseItem.missingItems.map((item) => (
        <p key={`missing-${item.itemModelId}`} className="truncate">
          Falta {item.missingQuantity}x {item.itemModelName} (
          {item.currentQuantity}/{item.expectedQuantity})
        </p>
      ))}
      {caseItem.extraItems.map((item) => (
        <p
          key={`extra-${item.itemModelId}`}
          className="truncate text-rose-800"
        >
          {item.expectedQuantity > 0
            ? `${item.currentQuantity}x ${item.itemModelName} acima da receita`
            : `Fora da receita: ${item.currentQuantity}x ${item.itemModelName}`}
        </p>
      ))}
    </div>
  );
}

export function WarehouseCaseModelDetailPage() {
  const { caseModelId } = useParams<{ caseModelId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const canManage = usePermission('equipment:manage');
  const canDeleteRecords = useCanDeleteRecords();
  const { showValidationAlert } = useValidationAlert();

  const [model, setModel] = useState<WarehouseCaseModel | null>(null);
  const [categories, setCategories] = useState<WarehouseCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(() => {
    const state = location.state as { notice?: string } | null;
    return state?.notice ?? null;
  });
  const [refreshTick, setRefreshTick] = useState(0);
  const [archiveBusy, setArchiveBusy] = useState(false);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [statusFilter, setStatusFilter] =
    useState<'ALL' | WarehouseStatus>('ALL');
  const [integrityFilter, setIntegrityFilter] =
    useState<'ALL' | WarehouseIntegrityStatus>('ALL');
  const [warehouseId, setWarehouseId] = useState('');
  const [warehouseOption, setWarehouseOption] =
    useState<SearchableSelectOption | null>(null);
  const [withoutWarehouse, setWithoutWarehouse] = useState(false);
  const [page, setPage] = useState(1);

  const [cases, setCases] = useState<WarehouseCase[]>([]);
  const [casesTotal, setCasesTotal] = useState(0);
  const [casesLoading, setCasesLoading] = useState(false);

  const [editModelOpen, setEditModelOpen] = useState(false);
  const [createCaseOpen, setCreateCaseOpen] = useState(false);
  const [selectedCase, setSelectedCase] = useState<{
    id: string;
    focus: 'qr' | null;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'model'; model: WarehouseCaseModel }
    | { kind: 'case'; caseItem: WarehouseCase }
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
    if (!caseModelId) return;
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([getWarehouseCaseModel(caseModelId), listWarehouseCategories()])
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
  }, [caseModelId, refreshTick]);

  useEffect(() => {
    if (!caseModelId) return;
    let active = true;
    setCasesLoading(true);
    listWarehouseCases({
      caseModelId,
      q: debouncedSearch || undefined,
      status: statusFilter,
      integrityStatus: integrityFilter,
      warehouseId: withoutWarehouse ? 'NONE' : warehouseId || undefined,
      page,
      pageSize: 24,
    })
      .then((response) => {
        if (!active) return;
        setCases(response.items);
        setCasesTotal(response.total);
      })
      .catch((caught) => {
        if (!active) return;
        setError(getErrorMessage(caught));
      })
      .finally(() => {
        if (active) setCasesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    caseModelId,
    debouncedSearch,
    statusFilter,
    integrityFilter,
    warehouseId,
    withoutWarehouse,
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
      await setWarehouseCaseModelActive(model.id, !model.isActive);
      handleSaved(
        model.isActive
          ? 'Modelo de case arquivado.'
          : 'Modelo de case reativado com sucesso.',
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
        Carregando modelo de case...
      </div>
    );
  }

  if (!model) {
    return (
      <div className="space-y-4">
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link to="/armazem?tab=cases">
            <ArrowLeft className="size-4" />
            Voltar para Cases
          </Link>
        </Button>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error ?? 'Modelo de case não encontrado.'}
        </div>
      </div>
    );
  }

  const equipmentItems = model.items.filter(
    (item) => item.itemModelKind === 'EQUIPAMENTO',
  );
  const accessoryItems = model.items.filter(
    (item) => item.itemModelKind === 'ACESSORIO',
  );
  const allocatedOrInField =
    model.summary.allocatedCases + model.summary.checkedOutCases;
  const integrityIssues =
    model.summary.incompleteCases + model.summary.damagedCases;
  const dimensions = formatModelDimensions(model);

  return (
    <div className="min-w-0 space-y-6 pb-8">
      <section className="sv-surface sv-spotlight-cone rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <Button asChild variant="outline" size="sm" className="rounded-full">
            <Link to="/armazem?tab=cases">
              <ArrowLeft className="size-4" />
              Voltar para Cases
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
              <RefreshCw className={cn('size-4', loading && 'animate-spin')} />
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

            {canManage && model.isActive ? (
              <Button
                type="button"
                size="sm"
                className="rounded-full"
                onClick={() => setCreateCaseOpen(true)}
              >
                <Plus className="size-4" />
                Adicionar Case / Lote
              </Button>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <WarehouseModelImage
            path={model.thumbPath}
            alt={model.name}
            className="size-20 rounded-2xl"
            icon="case"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <CategoryPill
                name={model.categoryName}
                prefix={model.categoryPrefix}
                color={model.categoryColor}
              />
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

            {model.notes ? (
              <p className="max-w-3xl text-sm leading-6 text-zinc-600">
                {model.notes}
              </p>
            ) : null}

            {dimensions ? (
              <span className="sv-stencil inline-flex rounded-full border border-zinc-200 bg-[#faf9f6] px-2.5 py-0.5 text-[11px] font-semibold text-zinc-700">
                {dimensions}
              </span>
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
            criar novos cases físicos ou utilizá-lo em novas reservas.
          </p>
        </div>
      ) : null}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StudioKpiCard
          label="Total de Cases"
          value={model.summary.totalCases}
          caption={
            model.summary.retiredCases > 0
              ? `${model.summary.retiredCases} baixado(s) no histórico`
              : 'Cases físicos ativos deste modelo'
          }
          icon={<Boxes className="size-4" />}
          spotlight
        />
        <StudioKpiCard
          label="Disponíveis"
          value={model.summary.availableCases}
          caption="Livres no armazém agora"
          icon={<CheckCircle2 className="size-4" />}
          tone="emerald"
        />
        <StudioKpiCard
          label="Alocados / Em campo"
          value={allocatedOrInField}
          caption={`${model.summary.allocatedCases} alocado(s) · ${model.summary.checkedOutCases} em campo`}
          icon={<Cpu className="size-4" />}
          tone="blue"
        />
        <StudioKpiCard
          label="Incompletos / Avariados"
          value={integrityIssues}
          caption={
            integrityIssues > 0
              ? `${model.summary.incompleteCases} incompleto(s) · ${model.summary.damagedCases} avariado(s)`
              : 'Todos os cases conferidos'
          }
          icon={<AlertTriangle className="size-4" />}
          tone={integrityIssues > 0 ? 'rose' : 'default'}
        />
        <StudioKpiCard
          label="Em manutenção"
          value={model.summary.maintenanceCases}
          caption="Cases em revisão técnica"
          icon={<Wrench className="size-4" />}
          tone={model.summary.maintenanceCases > 0 ? 'amber' : 'default'}
        />
      </section>

      <section className="sv-surface space-y-4 rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="sv-eyebrow">RECEITA &amp; CAPACIDADE REAL</p>
            <h2 className="mt-0.5 flex items-center gap-2 text-base font-bold text-zinc-900">
              <Layers className="size-4 text-amber-600" />
              Composição do modelo de case
            </h2>
          </div>
          <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2 text-right">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-800">
              Máx. novos cases agora
            </p>
            <p className="sv-stencil mt-0.5 text-xl font-bold text-amber-950">
              {model.maxCreatableCases === null
                ? '—'
                : `${model.maxCreatableCases} case(s)`}
            </p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2.5 rounded-2xl border border-zinc-200/80 bg-[#faf9f6] p-3.5">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-700">
              <Cpu className="size-4 text-amber-600" />
              Equipamentos Em Case
            </p>
            {equipmentItems.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Nenhum equipamento Em Case na receita.
              </p>
            ) : (
              equipmentItems.map((item) => (
                <Link
                  key={item.id}
                  to={`/armazem/modelos/${item.itemModelId}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs transition-colors hover:border-amber-300 hover:bg-amber-50/50"
                >
                  <span className="min-w-0 truncate font-medium text-zinc-900">
                    {item.itemModelName}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="sv-stencil text-zinc-700">
                      {item.expectedQuantity}x por case
                    </span>
                    <span className="sv-stencil rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      {Math.min(
                        item.remainingEquipmentCapacity,
                        item.unlinkedAvailableAssets,
                      )}{' '}
                      livre(s)
                    </span>
                  </span>
                </Link>
              ))
            )}
          </div>

          <div className="space-y-2.5 rounded-2xl border border-amber-200/80 bg-amber-50/40 p-3.5">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-900">
              <Plug className="size-4 text-amber-600" />
              Acessórios por quantidade
            </p>
            {accessoryItems.length === 0 ? (
              <p className="text-xs text-amber-900/70">
                Nenhum acessório na receita.
              </p>
            ) : (
              accessoryItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-white px-3 py-2 text-xs"
                >
                  <span className="min-w-0 truncate font-medium text-amber-950">
                    {item.itemModelName}
                  </span>
                  <span className="sv-stencil shrink-0 text-amber-900">
                    {item.expectedQuantity}x por case
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="sv-eyebrow">CASES FÍSICOS DO MODELO</p>
            <h2 className="mt-0.5 text-lg font-bold text-zinc-900">
              Cases cadastrados ({casesTotal})
            </h2>
          </div>
          {canManage && model.isActive ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => setCreateCaseOpen(true)}
            >
              <Plus className="size-4" />
              Novo case deste modelo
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
                placeholder="Buscar por código, apelido ou localização..."
                aria-label="Buscar cases deste modelo"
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
              aria-label="Filtrar cases do modelo por armazém"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {STATUS_FILTERS.map((filter) => {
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
                  {model.summary.retiredCases}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {INTEGRITY_FILTERS.map((filter) => {
                const active = integrityFilter === filter.value;
                return (
                  <button
                    key={filter.value}
                    type="button"
                    onClick={() => {
                      setIntegrityFilter(filter.value);
                      setPage(1);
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
            Exibindo somente cases baixados deste modelo.
          </div>
        ) : null}

        {casesLoading ? (
          <div className="sv-surface flex min-h-44 items-center justify-center gap-2 rounded-3xl p-6 text-sm text-zinc-500">
            <Loader2 className="size-4 animate-spin text-amber-600" />
            Carregando cases do modelo...
          </div>
        ) : cases.length === 0 ? (
          <StudioEmptyState
            icon={<Boxes className="size-5" />}
            title="Nenhum case físico encontrado"
            description={
              search ||
              statusFilter !== 'ALL' ||
              integrityFilter !== 'ALL' ||
              warehouseId ||
              withoutWarehouse
                ? 'Ajuste os filtros acima ou limpe a busca para visualizar todos os cases deste modelo.'
                : 'Adicione o primeiro case físico deste modelo para começar a conferir a receita.'
            }
            action={
              canManage && model.isActive ? (
                <Button
                  type="button"
                  size="sm"
                  className="rounded-full"
                  onClick={() => setCreateCaseOpen(true)}
                >
                  <Plus className="size-4" />
                  Adicionar Case / Lote
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="grid gap-3 md:grid-cols-2 lg:hidden">
              {cases.map((caseItem) => (
                <article
                  key={caseItem.id}
                  className="sv-surface space-y-3 rounded-2xl p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedCase({ id: caseItem.id, focus: null })
                      }
                      className="min-w-0 text-left"
                    >
                      <span className="sv-stencil inline-block rounded-md border border-amber-300/70 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-950">
                        {caseItem.caseCode}
                      </span>
                      <p className="mt-1 truncate text-sm font-bold text-zinc-900">
                        {caseItem.nickname ?? caseItem.caseModelName}
                      </p>
                    </button>
                    <WarehouseStatusBadge status={caseItem.status} />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <WarehouseIntegrityBadge
                      status={caseItem.integrityStatus}
                    />
                    <Badge variant="outline" className="sv-stencil text-[10px]">
                      {contentSummary(caseItem)}
                    </Badge>
                  </div>

                  <PhysicalWarehouseChip
                    warehouse={caseItem.warehouse}
                    locationLabel={caseItem.locationLabel}
                  />

                  <CaseIntegrityAlerts caseItem={caseItem} compact />

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-full"
                      onClick={() =>
                        setSelectedCase({ id: caseItem.id, focus: null })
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
                        setSelectedCase({ id: caseItem.id, focus: 'qr' })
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
                        onClick={() =>
                          setDeleteTarget({ kind: 'case', caseItem })
                        }
                      >
                        <Trash2 className="size-3.5" />
                        Excluir case
                      </Button>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>

            <div className="sv-table-surface hidden overflow-hidden rounded-3xl lg:block">
              <table className="w-full table-fixed text-left text-sm">
                <thead className="border-b border-zinc-200/80 bg-[#faf9f6] font-mono text-[11px] uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="w-[16%] px-4 py-3">Código</th>
                    <th className="w-[9%] px-4 py-3">Status</th>
                    <th className="w-[27%] px-4 py-3">Integridade</th>
                    <th className="w-[20%] px-4 py-3">Armazém &amp; Local</th>
                    <th className="w-[14%] px-4 py-3">Conteúdo atual</th>
                    <th className="w-[14%] px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {cases.map((caseItem) => (
                    <tr
                      key={caseItem.id}
                      className="transition-colors hover:bg-[#faf9f6]/80"
                    >
                      <td className="px-4 py-3 align-top">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedCase({ id: caseItem.id, focus: null })
                          }
                          className="min-w-0 text-left"
                        >
                          <span className="sv-stencil inline-block rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs font-bold text-zinc-900">
                            {caseItem.caseCode}
                          </span>
                          <p className="mt-1 truncate text-xs font-medium text-zinc-600">
                            {caseItem.nickname ?? 'Sem apelido'}
                          </p>
                        </button>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <WarehouseStatusBadge status={caseItem.status} />
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="space-y-1.5">
                          <WarehouseIntegrityBadge
                            status={caseItem.integrityStatus}
                          />
                          <CaseIntegrityAlerts caseItem={caseItem} compact />
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <PhysicalWarehouseChip
                          warehouse={caseItem.warehouse}
                          locationLabel={caseItem.locationLabel}
                        />
                      </td>
                      <td className="px-4 py-3 align-top">
                        <span className="sv-stencil text-xs font-semibold text-zinc-700">
                          {contentSummary(caseItem)}
                        </span>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                            className="rounded-full"
                            aria-label={`Gerenciar ${caseItem.caseCode}`}
                            title={`Gerenciar ${caseItem.caseCode}`}
                            onClick={() =>
                              setSelectedCase({ id: caseItem.id, focus: null })
                            }
                          >
                            <Settings2 className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="rounded-full"
                            aria-label={`Abrir QR Code de ${caseItem.caseCode}`}
                            title="QR Code"
                            onClick={() =>
                              setSelectedCase({ id: caseItem.id, focus: 'qr' })
                            }
                          >
                            <QrCode className="size-4 text-amber-600" />
                          </Button>
                          {canDeleteRecords ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              className="rounded-full text-red-600 hover:bg-red-50 hover:text-red-700"
                              data-delete-record-button="true"
                              aria-label={`Excluir case ${caseItem.caseCode}`}
                              title={`Excluir ${caseItem.caseCode}`}
                              onClick={() =>
                                setDeleteTarget({ kind: 'case', caseItem })
                              }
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

            {casesTotal > 24 ? (
              <div className="flex items-center justify-between pt-2 text-xs text-zinc-500">
                <span>
                  Mostrando {cases.length} de {casesTotal} case(s)
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                  >
                    Anterior
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page * 24 >= casesTotal}
                    onClick={() => setPage((current) => current + 1)}
                  >
                    Próxima
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </section>

      <WarehouseCaseModelDialog
        open={editModelOpen}
        onOpenChange={setEditModelOpen}
        categories={categories}
        caseModel={model}
        onSaved={(message) => handleSaved(message)}
      />

      <WarehouseCaseCreateDialog
        open={createCaseOpen}
        onOpenChange={setCreateCaseOpen}
        lockedCaseModel={model}
        onSaved={handleSaved}
      />

      <WarehouseCaseDetailDialog
        caseId={selectedCase?.id ?? null}
        open={Boolean(selectedCase)}
        onOpenChange={(open) => {
          if (!open) setSelectedCase(null);
        }}
        canManage={canManage}
        onSaved={handleSaved}
        onDeleted={handleSaved}
        initialFocusSection={selectedCase?.focus ?? null}
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        entityLabel={
          deleteTarget?.kind === 'model' ? 'modelo de case' : 'case físico'
        }
        itemName={
          deleteTarget?.kind === 'model'
            ? deleteTarget.model.name
            : (deleteTarget?.caseItem.caseModelName ?? '')
        }
        itemCode={
          deleteTarget?.kind === 'model'
            ? deleteTarget.model.codePrefix
            : (deleteTarget?.caseItem.caseCode ?? null)
        }
        itemDetails={
          deleteTarget?.kind === 'case' && deleteTarget.caseItem.nickname
            ? `Apelido: ${deleteTarget.caseItem.nickname}`
            : undefined
        }
        onConfirm={async () => {
          if (!deleteTarget) return;
          if (deleteTarget.kind === 'model') {
            const name = deleteTarget.model.name;
            await deleteWarehouseCaseModel(deleteTarget.model.id);
            navigate('/armazem?tab=cases', {
              replace: true,
              state: {
                notice: `Modelo de case "${name}" excluído permanentemente.`,
              },
            });
            return;
          }
          const code = deleteTarget.caseItem.caseCode;
          await deleteWarehouseCase(deleteTarget.caseItem.id);
          handleSaved(`Case ${code} excluído permanentemente.`);
        }}
      />
    </div>
  );
}

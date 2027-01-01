import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  COMPANY_UNIT_TYPE_LABELS,
  type CompanyUnitType,
  type WarehouseLocation,
} from '@portalone/shared';
import {
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  Check,
  Cpu,
  Info,
  Loader2,
  Minus,
  PackageCheck,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { usePermission } from '@/auth/use-permission';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useValidationAlert } from '@/components/ui/floating-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { LogisticsUnitBadge } from '@/components/logistics/logistics-common';
import { CategoryPill } from '@/components/warehouse/studio-primitives';
import { WarehouseModelImage } from '@/components/warehouse/warehouse-common';
import { useFormValidation } from '@/hooks/use-form-validation';
import { ApiError } from '@/lib/api';
import { collectFormIssues } from '@/lib/form-validation';
import { getErrorMessage } from '@/lib/format';
import { useRealtimeSubscription } from '@/lib/realtime';
import {
  createLogisticsKit,
  getLogisticsKit,
  listCompanyUnits,
  listLogisticsCatalogCaseModels,
  listLogisticsCatalogCategories,
  listLogisticsCatalogItemModels,
  updateLogisticsKit,
} from '@/lib/resources';
import { cn } from '@/lib/utils';

type KitKind = 'ITEM' | 'CASE';

type KitModelOption = {
  id: string;
  kind: KitKind;
  name: string;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  categoryPrefix: string | null;
  brand: string | null;
  modelCode: string | null;
  thumbPath: string | null;
  stock: number;
  unitId: string | null;
  unitName: string | null;
  unitType: CompanyUnitType | null;
};

type KitRow = KitModelOption & {
  modelId: string;
  quantity: string;
};

type KitCategory = {
  id: string;
  name: string;
  isActive: boolean;
};

function modelKey(kind: KitKind, modelId: string): string {
  return `${kind}:${modelId}`;
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function strippedNumericCode(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  return trimmed.replace(/^0+(?=\d)/, '');
}

function codeOf(item: {
  modelCode: string | null;
  categoryPrefix: string | null;
}): string | null {
  const code = item.modelCode?.trim() || item.categoryPrefix?.trim();
  return code || null;
}

function optionSearchText(option: KitModelOption): string {
  return normalizeSearchText(
    [
      option.name,
      option.categoryName ?? '',
      option.categoryPrefix ?? '',
      option.brand ?? '',
      option.modelCode ?? '',
      option.kind === 'CASE' ? 'case cases' : 'equipamento equipamentos',
    ].join(' '),
  );
}

function optionMatchesQuery(
  option: KitModelOption,
  rawQuery: string,
  normalizedQuery: string,
): boolean {
  if (!normalizedQuery) return true;
  if (optionSearchText(option).includes(normalizedQuery)) return true;
  const queryDigits = strippedNumericCode(rawQuery);
  if (!queryDigits) return false;
  return [option.modelCode, option.categoryPrefix].some((candidate) => {
    if (!candidate) return false;
    return strippedNumericCode(candidate) === queryDigits;
  });
}

function optionMatchRank(
  option: KitModelOption,
  rawQuery: string,
  normalizedQuery: string,
): number {
  if (!normalizedQuery) return 0;
  const queryDigits = strippedNumericCode(rawQuery);
  if (
    queryDigits &&
    [option.modelCode, option.categoryPrefix].some((candidate) => {
      if (!candidate) return false;
      return strippedNumericCode(candidate) === queryDigits;
    })
  ) {
    return 0;
  }
  const normalizedName = normalizeSearchText(option.name);
  if (normalizedName === normalizedQuery) return 0;
  if (normalizedName.startsWith(normalizedQuery)) return 1;
  return 2;
}

function clampQuantityText(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed === '') return '1';
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return '1';
  return String(Math.max(1, Math.min(999, Math.trunc(parsed))));
}

function quantityOf(row: KitRow): number {
  return Number(clampQuantityText(row.quantity)) || 1;
}

function stockLabel(kind: KitKind, stock: number): string {
  if (kind === 'CASE') return `${stock} ${stock === 1 ? 'case' : 'cases'}`;
  return `${stock} un.`;
}

function KitKindBadge({ kind }: { kind: KitKind }) {
  if (kind === 'CASE') {
    return (
      <Badge
        variant="outline"
        className="gap-1 border-amber-300/80 bg-amber-50 px-1.5 py-0 text-[9px] font-bold text-amber-900"
      >
        <Briefcase className="size-2.5" />
        Case
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="gap-1 border-sky-200 bg-sky-50 px-1.5 py-0 text-[9px] font-bold text-sky-800"
    >
      <Cpu className="size-2.5" />
      Equipamento
    </Badge>
  );
}

function BackToKitsButton({
  variant = 'outline',
  label = 'Kits de equipamentos',
}: {
  variant?: 'outline' | 'ghost';
  label?: string;
}) {
  return (
    <Button
      asChild
      variant={variant}
      size="sm"
      className="min-h-11 rounded-full bg-white"
    >
      <Link to="/logistica?tab=equipment-kits">
        <ArrowLeft className="size-4" />
        {label}
      </Link>
    </Button>
  );
}

export function LogisticsKitPage() {
  const { kitId } = useParams<{ kitId?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const canManage = usePermission('logistics:manage');
  const validation = useFormValidation();
  const { showValidationAlert } = useValidationAlert();
  const isEdit = Boolean(kitId);
  const requestedUnitId = searchParams.get('unitId') ?? '';

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [unitId, setUnitId] = useState(requestedUnitId);
  const [units, setUnits] = useState<WarehouseLocation[]>([]);
  const [unitsLoading, setUnitsLoading] = useState(true);
  const [unitsError, setUnitsError] = useState<string | null>(null);
  const [unitSwitchNotice, setUnitSwitchNotice] = useState<string | null>(
    null,
  );
  const [rows, setRows] = useState<KitRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [kitLoading, setKitLoading] = useState(Boolean(kitId));
  const [kitNotFound, setKitNotFound] = useState(false);
  const [kitError, setKitError] = useState<string | null>(null);
  const [kitReloadKey, setKitReloadKey] = useState(0);

  const [catalogOptions, setCatalogOptions] = useState<KitModelOption[]>([]);
  const [categories, setCategories] = useState<KitCategory[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogCategory, setCatalogCategory] = useState('ALL');
  const [catalogQuantities, setCatalogQuantities] = useState<
    Record<string, string>
  >({});
  const catalogRequestRef = useRef(0);

  const selectedUnit = units.find((unit) => unit.id === unitId) ?? null;

  useEffect(() => {
    let active = true;
    setUnitsLoading(true);
    setUnitsError(null);
    listCompanyUnits({ isActive: 'true', hasWarehouse: true })
      .then((rows) => {
        if (!active) return;
        const sorted = [...rows].sort((left, right) => {
          if (left.unitType !== right.unitType) {
            if (left.unitType === 'MATRIZ') return -1;
            if (right.unitType === 'MATRIZ') return 1;
          }
          return left.name.localeCompare(right.name, 'pt-BR', {
            sensitivity: 'base',
          });
        });
        setUnits(sorted);
        if (!kitId) {
          if (
            requestedUnitId &&
            sorted.some((unit) => unit.id === requestedUnitId)
          ) {
            setUnitId(requestedUnitId);
          } else if (sorted.length === 1) {
            setUnitId(sorted[0]!.id);
          } else if (requestedUnitId) {
            setUnitId('');
          }
        }
      })
      .catch((caught) => {
        if (active) {
          setUnits([]);
          setUnitsError(getErrorMessage(caught));
        }
      })
      .finally(() => {
        if (active) setUnitsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [kitId, requestedUnitId]);

  async function loadCatalog(silent = false) {
    const requestId = ++catalogRequestRef.current;
    if (!unitId) {
      setCatalogOptions([]);
      setCatalogLoading(false);
      setCatalogError(null);
      return;
    }
    if (!silent) setCatalogLoading(true);
    setCatalogError(null);
    try {
      const [caseModels, itemModels, categoryList] = await Promise.all([
        listLogisticsCatalogCaseModels({ isActive: 'true', unitId }),
        listLogisticsCatalogItemModels({
          isActive: 'true',
          itemKind: 'EQUIPAMENTO',
          equipmentMode: 'INDIVIDUAL',
          unitId,
        }),
        listLogisticsCatalogCategories(),
      ]);
      if (requestId !== catalogRequestRef.current) return;
      const caseOptions: KitModelOption[] = caseModels
        .filter((model) => model.isActive)
        .map((model) => ({
          id: model.id,
          kind: 'CASE',
          name: model.name,
          categoryId: model.categoryId,
          categoryName: model.categoryName,
          categoryColor: model.categoryColor,
          categoryPrefix: model.categoryPrefix,
          brand: null,
          modelCode: null,
          thumbPath: model.thumbPath,
          stock: Math.max(
            0,
            model.caseCounts.total - model.caseCounts.maintenance,
          ),
          unitId: model.unitId,
          unitName: model.unitName,
          unitType: model.unitType,
        }));
      const itemOptions: KitModelOption[] = itemModels
        .filter(
          (model) =>
            model.isActive &&
            model.itemKind === 'EQUIPAMENTO' &&
            model.equipmentMode === 'INDIVIDUAL',
        )
        .map((model) => ({
          id: model.id,
          kind: 'ITEM',
          name: model.name,
          categoryId: model.categoryId,
          categoryName: model.categoryName,
          categoryColor: model.categoryColor,
          categoryPrefix: model.categoryPrefix,
          brand: model.brand,
          modelCode: model.modelCode,
          thumbPath: model.thumbPath,
          stock: model.trackByAsset
            ? Math.max(
                0,
                model.assetCounts.total - model.assetCounts.maintenance,
              )
            : model.bulkStockQuantity,
          unitId: model.unitId,
          unitName: model.unitName,
          unitType: model.unitType,
        }));
      setCatalogOptions([...caseOptions, ...itemOptions]);
      setCategories(
        [...categoryList]
          .sort((left, right) =>
            left.name.localeCompare(right.name, 'pt-BR', {
              sensitivity: 'base',
            }),
          )
          .map((category) => ({
            id: category.id,
            name: category.name,
            isActive: category.isActive,
          })),
      );
    } catch (caught) {
      if (requestId !== catalogRequestRef.current) return;
      if (!silent) setCatalogError(getErrorMessage(caught));
    } finally {
      if (requestId === catalogRequestRef.current) {
        setCatalogLoading(false);
      }
    }
  }

  useEffect(() => {
    if (!canManage) {
      setCatalogLoading(false);
      return;
    }
    void loadCatalog();
    return () => {
      catalogRequestRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage, unitId]);

  useRealtimeSubscription({
    domains: [
      'warehouse_inventory',
      'warehouse',
      'logistics_events',
      'settings',
    ],
    debounceMs: 250,
    onEvent: () => {
      if (!canManage) return;
      void loadCatalog(true);
    },
  });

  function handleUnitChange(nextUnitId: string) {
    if (nextUnitId === unitId) return;
    const nextUnit = units.find((unit) => unit.id === nextUnitId) ?? null;
    const hadItems = rows.length > 0;
    setUnitId(nextUnitId);
    setCatalogQuantities({});
    setCatalogSearch('');
    setCatalogCategory('ALL');
    setUnitSwitchNotice(null);
    if (hadItems) {
      setRows([]);
      const message = nextUnit
        ? `Unidade alterada para ${nextUnit.name}. Os itens de outra unidade foram removidos do Kit de equipamentos; adicione novamente os modelos desta unidade.`
        : 'Unidade removida. Os itens do Kit de equipamentos foram limpos; selecione a unidade e adicione os modelos novamente.';
      setUnitSwitchNotice(message);
      showValidationAlert({
        title: 'Itens incompatíveis removidos',
        messages: [message],
        tone: 'warning',
      });
    }
  }

  useEffect(() => {
    let active = true;
    setError(null);
    setKitError(null);
    setKitNotFound(false);
    setUnitSwitchNotice(null);
    setCatalogSearch('');
    setCatalogCategory('ALL');
    setCatalogQuantities({});
    if (!kitId) {
      setName('');
      setCode('');
      setCategoryId('');
      setDescription('');
      setRows([]);
      setKitLoading(false);
      return () => {
        active = false;
      };
    }
    setKitLoading(true);
    void getLogisticsKit(kitId)
      .then((kit) => {
        if (!active) return;
        setName(kit.name);
        setCode(kit.code);
        setCategoryId(kit.categoryId ?? '');
        setDescription(kit.description ?? '');
        setUnitId(kit.unitId ?? '');
        setRows(
          kit.items.map((item) => ({
            id: item.itemModelId ?? item.caseModelId ?? '',
            modelId: item.itemModelId ?? item.caseModelId ?? '',
            kind: item.itemModelId ? 'ITEM' : 'CASE',
            name: item.itemModelName ?? item.caseModelName ?? 'Modelo',
            categoryId: null,
            categoryName: item.categoryName ?? null,
            categoryColor: item.categoryColor ?? null,
            categoryPrefix: null,
            brand: null,
            modelCode: null,
            thumbPath: item.thumbPath ?? null,
            stock: item.operationalStock ?? 0,
            quantity: String(item.quantity),
            unitId: kit.unitId ?? null,
            unitName: kit.unitName ?? null,
            unitType: kit.unitType ?? null,
          })),
        );
      })
      .catch((caught) => {
        if (!active) return;
        if (caught instanceof ApiError && caught.status === 404) {
          setKitNotFound(true);
        } else {
          setKitError(getErrorMessage(caught));
        }
      })
      .finally(() => {
        if (active) setKitLoading(false);
      });
    return () => {
      active = false;
    };
  }, [kitId, kitReloadKey]);

  const rawSearch = catalogSearch.trim();
  const normalizedSearch = normalizeSearchText(rawSearch);
  const filteredCatalog = catalogOptions
    .filter(
      (option) =>
        catalogCategory === 'ALL' || option.categoryId === catalogCategory,
    )
    .filter((option) =>
      optionMatchesQuery(option, rawSearch, normalizedSearch),
    )
    .sort((left, right) => {
      const rankDifference =
        optionMatchRank(left, rawSearch, normalizedSearch) -
        optionMatchRank(right, rawSearch, normalizedSearch);
      if (rankDifference !== 0) return rankDifference;
      return (
        left.name.localeCompare(right.name, 'pt-BR', { sensitivity: 'base' }) ||
        left.kind.localeCompare(right.kind) ||
        left.id.localeCompare(right.id)
      );
    });

  const rowsByKey = new Map(
    rows.map((row) => [modelKey(row.kind, row.modelId), row]),
  );
  const catalogByKey = new Map(
    catalogOptions.map((option) => [modelKey(option.kind, option.id), option]),
  );
  const totalUnits = rows.reduce((sum, row) => sum + quantityOf(row), 0);

  function getCatalogQuantity(key: string): string {
    return clampQuantityText(catalogQuantities[key] ?? '1');
  }

  function setCatalogQuantity(key: string, raw: string) {
    const clamped = clampQuantityText(raw);
    setCatalogQuantities((current) => ({ ...current, [key]: clamped }));
  }

  function stepCatalogQuantity(key: string, delta: number) {
    const current = Number(getCatalogQuantity(key)) || 1;
    setCatalogQuantities((currentQuantities) => ({
      ...currentQuantities,
      [key]: String(Math.max(1, Math.min(999, current + delta))),
    }));
  }

  function addModelToKit(option: KitModelOption) {
    const key = modelKey(option.kind, option.id);
    if (rowsByKey.has(key)) return;
    const quantity = getCatalogQuantity(key);
    setRows((current) => [
      ...current,
      { ...option, modelId: option.id, quantity },
    ]);
  }

  function changeRowQuantity(index: number, raw: string) {
    const clamped = clampQuantityText(raw);
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, quantity: clamped } : row,
      ),
    );
  }

  function stepRowQuantity(index: number, delta: number) {
    setRows((current) =>
      current.map((row, rowIndex) => {
        if (rowIndex !== index) return row;
        const next = Math.max(1, Math.min(999, quantityOf(row) + delta));
        return { ...row, quantity: String(next) };
      }),
    );
  }

  function removeRow(index: number) {
    setRows((current) => current.filter((_, rowIndex) => rowIndex !== index));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    const form = event.currentTarget;
    const issues = collectFormIssues(form, {
      fieldLabels: {
        'logistics-kit-unit': 'Unidade do Armazém',
        'logistics-kit-name': 'Nome do kit de equipamentos',
        'logistics-kit-code': 'Código',
      },
    });

    if (!unitId) {
      issues.push({
        fieldId: 'logistics-kit-unit',
        message: 'Selecione a unidade do Armazém para o Kit de equipamentos.',
      });
    }
    const trimmedName = name.trim();
    if (!trimmedName) {
      issues.push({
        fieldId: 'logistics-kit-name',
        message: 'Informe o nome do kit de equipamentos.',
      });
    } else if (trimmedName.length < 2) {
      issues.push({
        fieldId: 'logistics-kit-name',
        message: 'O nome do kit de equipamentos deve ter pelo menos 2 caracteres.',
      });
    }
    const trimmedCode = code.trim();
    if (trimmedCode && !/^\d+$/.test(trimmedCode)) {
      issues.push({
        fieldId: 'logistics-kit-code',
        message: 'O código deve conter apenas números (ex.: 00001).',
      });
    }
    if (rows.length === 0) {
      issues.push({
        message:
          'Adicione ao menos um modelo de case ou equipamento ao kit de equipamentos.',
      });
    }
    if (rows.some((row) => row.unitId && row.unitId !== unitId)) {
      issues.push({
        message:
          'Remova os itens de outra unidade antes de salvar o Kit de equipamentos.',
      });
    }
    if (
      rows.some((row) => {
        const value = Number(row.quantity);
        return !Number.isInteger(value) || value < 1 || value > 999;
      })
    ) {
      issues.push({
        message:
          'As quantidades do kit de equipamentos devem ser inteiras entre 1 e 999.',
      });
    }
    const keys = rows.map((row) => modelKey(row.kind, row.modelId));
    if (new Set(keys).size !== keys.length) {
      issues.push({
        message: 'Não repita o mesmo modelo no kit de equipamentos.',
      });
    }

    setError(null);
    if (
      validation.showIssues(issues, {
        form,
        title: 'Revise o kit de equipamentos',
      })
    ) {
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...(trimmedCode ? { code: trimmedCode } : {}),
        unitId,
        categoryId: categoryId || null,
        name: trimmedName,
        description: description.trim() || null,
        items: rows.map((row) => ({
          itemModelId: row.kind === 'ITEM' ? row.modelId : null,
          caseModelId: row.kind === 'CASE' ? row.modelId : null,
          quantity: quantityOf(row),
        })),
      };
      if (kitId) {
        await updateLogisticsKit(kitId, payload);
      } else {
        await createLogisticsKit(payload);
      }
      navigate(
        unitId
          ? `/logistica?tab=equipment-kits&unitId=${encodeURIComponent(unitId)}`
          : '/logistica?tab=equipment-kits',
      );
    } catch (caught) {
      const shown = validation.showApiValidationError(caught, {
        form,
        title: 'Não foi possível salvar o kit de equipamentos',
      });
      if (!shown) {
        const message = getErrorMessage(caught);
        setError(message);
        showValidationAlert({
          title: 'Não foi possível salvar o kit de equipamentos',
          messages: [message],
          tone: 'error',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (!canManage) {
    return (
      <div className="min-w-0 space-y-4" data-logistics-kit-page="true">
        <section className="sv-surface min-w-0 space-y-4 rounded-3xl p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-700">
              <AlertTriangle className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="sv-eyebrow">PERMISSÃO NECESSÁRIA</p>
              <h1 className="mt-1 text-lg font-bold text-zinc-950">
                Edição de Kits de equipamentos restrita a gestores de Logística
              </h1>
              <p className="mt-1 text-sm leading-6 text-zinc-600">
                Seu perfil pode consultar a Logística, mas não tem permissão para
                criar ou editar Kits de equipamentos.
              </p>
            </div>
          </div>
          <BackToKitsButton />
        </section>
      </div>
    );
  }

  if (kitLoading) {
    return (
      <div
        className="min-w-0 space-y-4"
        data-logistics-kit-page="true"
        data-kit-loading="true"
      >
        <section className="sv-surface flex min-h-48 flex-col items-center justify-center gap-2 rounded-3xl p-6 text-center text-sm text-zinc-500">
          <Loader2 className="size-5 animate-spin text-amber-600" />
          Carregando Kit de equipamentos...
        </section>
      </div>
    );
  }

  if (kitNotFound) {
    return (
      <div
        className="min-w-0 space-y-4"
        data-logistics-kit-page="true"
        data-kit-not-found="true"
      >
        <section className="sv-surface min-w-0 space-y-4 rounded-3xl p-5 text-center sm:p-8">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-700">
            <PackageCheck className="size-5" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-zinc-950">
              Kit de equipamentos não encontrado
            </h1>
            <p className="text-sm text-zinc-600">
              O Kit de equipamentos solicitado não existe ou foi removido.
            </p>
          </div>
          <div className="flex justify-center">
            <BackToKitsButton label="Voltar para Kits de equipamentos" />
          </div>
        </section>
      </div>
    );
  }

  if (kitError) {
    return (
      <div className="min-w-0 space-y-4" data-logistics-kit-page="true">
        <section className="sv-surface flex flex-col gap-3 rounded-3xl p-4 sm:p-5">
          <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0 break-words">{kitError}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setKitReloadKey((current) => current + 1)}
            >
              Tentar novamente
            </Button>
            <BackToKitsButton />
          </div>
        </section>
      </div>
    );
  }

  const availableCategoryOptions = catalogItemsForCategories(catalogOptions);

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      data-logistics-kit-page="true"
      data-kit-page-mode={isEdit ? 'edit' : 'create'}
      data-kit-unit={unitId}
      className="min-w-0 space-y-4"
    >
      <section
        className="sv-surface sv-spotlight-cone min-w-0 space-y-3 rounded-3xl p-4 sm:p-5"
        data-kit-header-card="true"
      >
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <BackToKitsButton />
            {isEdit && code.trim() ? (
              <span
                data-kit-code={code.trim()}
                className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900"
              >
                {code.trim()}
              </span>
            ) : null}
            <h1 className="text-lg font-bold tracking-tight break-words text-zinc-950 sm:text-xl">
              {isEdit
                ? 'Editar Kit de equipamentos'
                : 'Novo Kit de equipamentos'}
            </h1>
            {selectedUnit ? (
              <LogisticsUnitBadge
                unitName={selectedUnit.name}
                unitType={selectedUnit.unitType}
              />
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 rounded-xl"
              onClick={() =>
                navigate(
                  unitId
                    ? `/logistica?tab=equipment-kits&unitId=${encodeURIComponent(unitId)}`
                    : '/logistica?tab=equipment-kits',
                )
              }
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="sm"
              className="min-h-11 rounded-xl"
              disabled={submitting}
              data-kit-save="true"
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {submitting ? 'Salvando...' : 'Salvar Kit de equipamentos'}
            </Button>
          </div>
        </div>

        {error ? (
          <div
            role="alert"
            data-kit-form-error="true"
            className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0 break-words">{error}</span>
          </div>
        ) : null}

        {unitSwitchNotice ? (
          <div
            role="status"
            data-kit-unit-switch-notice="true"
            className="flex items-start gap-2 rounded-2xl border border-amber-300/80 bg-amber-50 p-3 text-xs leading-5 text-amber-950"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <span className="min-w-0 break-words">{unitSwitchNotice}</span>
          </div>
        ) : null}

        <div className="grid min-w-0 gap-3 border-t border-zinc-200/70 pt-3 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="logistics-kit-unit">Unidade do Armazém *</Label>
            <Select
              id="logistics-kit-unit"
              value={unitId}
              onChange={(event) => handleUnitChange(event.target.value)}
              aria-label="Unidade do Kit de equipamentos"
              className="rounded-xl bg-white"
              disabled={submitting}
              data-kit-unit-select="true"
            >
              <option value="">
                {unitsLoading ? 'Carregando unidades...' : 'Selecione a unidade'}
              </option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.name} · {COMPANY_UNIT_TYPE_LABELS[unit.unitType]}
                </option>
              ))}
            </Select>
            <p className="text-[10px] leading-4 text-muted-foreground">
              {unitsLoading
                ? 'Carregando unidades ativas com Armazém...'
                : unitsError
                  ? unitsError
                  : units.length === 0
                    ? 'Nenhuma unidade ativa com Armazém encontrada.'
                    : !unitId
                      ? 'Campo obrigatório: o Kit de equipamentos e seus itens pertencem à unidade escolhida.'
                      : 'O Kit de equipamentos e todos os seus itens pertencerão a esta unidade do Armazém.'}
            </p>
          </div>
        </div>

        <div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,0.75fr)_minmax(0,0.9fr)_minmax(0,1.15fr)]">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="logistics-kit-name">
              Nome do kit de equipamentos *
            </Label>
            <Input
              id="logistics-kit-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex.: Kit de equipamentos P.A. Line Array Médio"
              required
              minLength={2}
              maxLength={160}
              className="rounded-xl bg-white"
            />
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="logistics-kit-code">Código (opcional)</Label>
            <Input
              id="logistics-kit-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="Ex.: 00001 ou 1"
              maxLength={20}
              className="rounded-xl bg-white"
            />
            <p className="text-[10px] leading-3 text-muted-foreground">
              Somente números, único entre Cases, Equipamentos e Kits. Em
              branco, gera pela sequência única.
            </p>
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="logistics-kit-category">Categoria (opcional)</Label>
            <Select
              id="logistics-kit-category"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              aria-label="Categoria do Kit de equipamentos"
              className="rounded-xl bg-white"
            >
              <option value="">Sem categoria</option>
              {categories
                .filter(
                  (category) =>
                    category.isActive || category.id === categoryId,
                )
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
            </Select>
          </div>

          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="logistics-kit-description">Descrição técnica</Label>
            <Textarea
              id="logistics-kit-description"
              rows={2}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Aplicação recomendada, capacidade de público ou observações de montagem..."
              maxLength={3000}
              className="min-h-11 rounded-xl bg-white"
            />
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-2xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-[11px] leading-4 text-amber-950">
          <Info className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
          <p>
            <strong>Regra de Composição:</strong> Modelos classificados como{' '}
            <em>Equipamento em Case</em> são vinculados exclusivamente dentro
            de Cases e não entram avulsos em Kits de equipamentos. Utilize{' '}
            <strong>Cases</strong> e <strong>Equipamentos Individuais</strong>.
          </p>
        </div>
      </section>

      <div className="grid min-w-0 gap-4 min-[1360px]:grid-cols-12 min-[1360px]:gap-5">
        <section
          data-kit-catalog="true"
          className="sv-surface flex min-w-0 flex-col space-y-3.5 rounded-3xl p-4 sm:p-5 min-[1360px]:col-span-6"
        >
          <div className="min-w-0 space-y-1">
            <p className="sv-eyebrow">CATÁLOGO DE MODELOS</p>
            <h2 className="mt-0.5 text-base font-bold break-words text-zinc-900 sm:text-lg">
              Adicionar ao Kit de equipamentos
            </h2>
            {selectedUnit ? (
              <p className="text-[11px] text-zinc-500">
                Exibindo apenas modelos da unidade{' '}
                <strong className="font-semibold text-zinc-700">
                  {selectedUnit.name}
                </strong>
                .
              </p>
            ) : null}
          </div>

          <div className="grid min-w-0 gap-2.5 sm:grid-cols-[minmax(0,1fr)_220px]">
            <div className="relative min-w-0">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
              <Input
                id="logistics-kit-catalog-search"
                value={catalogSearch}
                onChange={(event) => setCatalogSearch(event.target.value)}
                placeholder="Buscar case ou equipamento por código (ex.: 1 ou 00001), nome..."
                className="rounded-xl bg-white pr-9 pl-9"
                aria-label="Buscar no catálogo do Kit de equipamentos"
                autoComplete="off"
              />
              {catalogSearch ? (
                <button
                  type="button"
                  onClick={() => setCatalogSearch('')}
                  aria-label="Limpar busca do catálogo"
                  className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </div>
            <Select
              id="logistics-kit-catalog-category"
              value={catalogCategory}
              onChange={(event) => setCatalogCategory(event.target.value)}
              aria-label="Filtrar catálogo do Kit por categoria"
              className="rounded-xl bg-white"
            >
              <option value="ALL">Todas as categorias</option>
              {availableCategoryOptions.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </div>

          {catalogError && !catalogLoading ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              <span className="min-w-0 break-words">{catalogError}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void loadCatalog()}
              >
                Tentar novamente
              </Button>
            </div>
          ) : null}

          {!unitId ? (
            <div
              data-kit-catalog-unit-missing="true"
              className="rounded-2xl border border-dashed border-amber-300/80 bg-amber-50/50 p-6 text-center text-xs leading-5 text-amber-950"
            >
              Selecione a unidade do Armazém para carregar os modelos
              disponíveis para o Kit de equipamentos.
            </div>
          ) : catalogLoading && catalogOptions.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-zinc-500">
              <Loader2 className="size-4 animate-spin text-amber-600" />
              Carregando modelos...
            </div>
          ) : filteredCatalog.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] p-6 text-center text-xs text-zinc-500">
              Nenhum Case ou Equipamento Individual encontrado para os filtros
              selecionados.
            </div>
          ) : (
            <div
              data-kit-catalog-list="true"
              className="sv-subtle-scroll max-h-[440px] min-w-0 space-y-2 overflow-y-auto overscroll-contain pr-1 sm:max-h-[560px]"
            >
              {filteredCatalog.map((option) => {
                const key = modelKey(option.kind, option.id);
                const addedRow = rowsByKey.get(key);
                const isAdded = Boolean(addedRow);
                const quantity = getCatalogQuantity(key);
                const optionCodeValue = codeOf(option);
                return (
                  <div
                    key={key}
                    data-kit-catalog-row={key}
                    data-kit-catalog-kind={option.kind}
                    data-kit-catalog-name={option.name}
                    data-kit-catalog-unit={option.unitId ?? ''}
                    data-kit-catalog-added={isAdded ? 'true' : 'false'}
                    className={cn(
                      'flex min-w-0 flex-col gap-2.5 rounded-2xl border border-zinc-200/90 bg-[#faf9f6] p-3 transition-colors hover:border-amber-300 sm:flex-row sm:items-center sm:justify-between',
                      isAdded && 'border-amber-300/80 bg-amber-50/25',
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <WarehouseModelImage
                        path={option.thumbPath}
                        alt={option.name}
                        className="size-11 shrink-0 rounded-xl"
                        icon={option.kind === 'CASE' ? 'case' : 'item'}
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <p
                            title={option.name}
                            className="min-w-0 text-sm font-semibold break-words text-zinc-900"
                          >
                            {option.name}
                          </p>
                          <KitKindBadge kind={option.kind} />
                        </div>
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          {option.categoryName ? (
                            <CategoryPill
                              name={option.categoryName}
                              color={option.categoryColor}
                              className="py-0 text-[10px] leading-3"
                            />
                          ) : null}
                          {optionCodeValue ? (
                            <span
                              data-kit-catalog-code={optionCodeValue}
                              className="sv-stencil rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-zinc-600"
                            >
                              Código {optionCodeValue}
                            </span>
                          ) : null}
                          <span
                            data-kit-catalog-stock={option.stock}
                            className="sv-stencil rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-zinc-600"
                          >
                            {stockLabel(option.kind, option.stock)}
                          </span>
                          <LogisticsUnitBadge
                            unitName={option.unitName}
                            unitType={option.unitType}
                          />
                          {isAdded && addedRow ? (
                            <span
                              data-kit-in-kit={quantityOf(addedRow)}
                              className="sv-stencil rounded-full border border-amber-300/80 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-950"
                            >
                              No kit: {quantityOf(addedRow)}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex min-w-0 shrink-0 flex-wrap items-center justify-end gap-1.5">
                      <div className="inline-flex shrink-0 items-center rounded-xl border border-zinc-200 bg-white p-0.5">
                        <button
                          type="button"
                          disabled={isAdded || quantity === '1'}
                          onClick={() => stepCatalogQuantity(key, -1)}
                          className="flex size-11 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 md:size-8"
                          aria-label={`Diminuir quantidade de ${option.name}`}
                        >
                          <Minus className="size-3.5" />
                        </button>
                        <Input
                          type="number"
                          min={1}
                          max={999}
                          step={1}
                          inputMode="numeric"
                          value={quantity}
                          disabled={isAdded}
                          onChange={(event) =>
                            setCatalogQuantity(key, event.target.value)
                          }
                          onBlur={(event) =>
                            setCatalogQuantity(key, event.target.value)
                          }
                          className="sv-stencil h-11 w-12 rounded-lg border-0 bg-transparent px-1 text-center text-xs font-bold shadow-none focus-visible:ring-0 md:h-8"
                          aria-label={`Quantidade para adicionar ${option.name}`}
                          data-kit-catalog-quantity={option.id}
                        />
                        <button
                          type="button"
                          disabled={isAdded || quantity === '999'}
                          onClick={() => stepCatalogQuantity(key, 1)}
                          className="flex size-11 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 md:size-8"
                          aria-label={`Aumentar quantidade de ${option.name}`}
                        >
                          <Plus className="size-3.5" />
                        </button>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        className="min-w-0 rounded-xl"
                        disabled={isAdded}
                        onClick={() => addModelToKit(option)}
                        data-kit-catalog-add={option.id}
                      >
                        {isAdded ? (
                          <Check className="size-3.5" />
                        ) : (
                          <Plus className="size-3.5" />
                        )}
                        {isAdded ? 'Adicionado' : 'Adicionar'}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section
          data-kit-items-panel="true"
          className="sv-surface min-w-0 space-y-3 rounded-3xl p-4 sm:p-5 min-[1360px]:col-span-6"
        >
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="sv-eyebrow">COMPOSIÇÃO DO KIT DE EQUIPAMENTOS</p>
              <h2 className="mt-0.5 text-base font-bold break-words text-zinc-900 sm:text-lg">
                Itens do Kit
              </h2>
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
              <span
                data-kit-total={totalUnits}
                className="sv-stencil rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-950"
              >
                Total: {totalUnits} un.
              </span>
              <span
                data-kit-line-count={rows.length}
                className="sv-stencil rounded-full border border-zinc-200/80 bg-[#faf9f6] px-2.5 py-0.5 text-[11px] font-semibold text-zinc-600"
              >
                {rows.length} linha(s)
              </span>
            </div>
          </div>

          {rows.length === 0 ? (
            <div
              data-kit-empty-state="true"
              className="rounded-2xl border border-dashed border-zinc-200 bg-[#faf9f6] px-4 py-8 text-center"
            >
              <PackageCheck className="mx-auto size-6 text-amber-500" />
              <p className="mx-auto mt-2 max-w-md text-xs leading-5 text-zinc-500">
                Nenhum componente adicionado. Use o catálogo ao lado para
                incluir Cases e Equipamentos Individuais no Kit de
                equipamentos.
              </p>
            </div>
          ) : (
            <div className="min-w-0 overflow-x-hidden">
              <table
                data-kit-items-table="true"
                className="block w-full min-w-0 border-collapse text-left md:table md:table-fixed"
              >
                <colgroup className="hidden md:table-column-group">
                  <col />
                  <col className="w-[92px]" />
                  <col className="w-[128px]" />
                  <col className="w-[68px]" />
                </colgroup>
                <thead className="hidden md:table-header-group">
                  <tr className="border-b border-zinc-200/80 bg-[#faf9f6] text-[9px] font-bold tracking-wider text-zinc-500 uppercase">
                    <th scope="col" className="px-3 py-1.5 font-semibold">
                      Item
                    </th>
                    <th
                      scope="col"
                      className="px-1.5 py-1.5 text-center font-semibold"
                    >
                      Estoque
                    </th>
                    <th
                      scope="col"
                      className="px-1.5 py-1.5 text-center font-semibold"
                    >
                      Qtd.
                    </th>
                    <th
                      scope="col"
                      className="px-2 py-1.5 text-right font-semibold"
                    >
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="block min-w-0 divide-y divide-zinc-100 md:table-row-group">
                  {rows.map((row, index) => {
                    const catalogMatch = catalogByKey.get(
                      modelKey(row.kind, row.modelId),
                    );
                    const displayName = row.name;
                    const displayCategoryName =
                      row.categoryName ?? catalogMatch?.categoryName ?? null;
                    const displayCategoryColor =
                      row.categoryColor ?? catalogMatch?.categoryColor ?? null;
                    const displayCode = codeOf(row) ?? (catalogMatch ? codeOf(catalogMatch) : null);
                    const displayStock = catalogMatch?.stock ?? row.stock;
                    const quantity = quantityOf(row);
                    return (
                      <tr
                        key={modelKey(row.kind, row.modelId)}
                        data-kit-item-row={row.modelId}
                        data-kit-item-kind={row.kind}
                        data-kit-item-name={displayName}
                        className="group grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-2 px-3 py-2 transition-colors hover:bg-amber-50/35 md:table-row md:px-0 md:py-0"
                      >
                        <td className="block min-w-0 md:table-cell md:px-3 md:py-2">
                          <div className="flex min-w-0 items-start gap-2">
                            <WarehouseModelImage
                              path={row.thumbPath}
                              alt={displayName}
                              className="size-7 shrink-0 rounded-lg"
                              icon={row.kind === 'CASE' ? 'case' : 'item'}
                            />
                            <div className="min-w-0 flex-1">
                              <p
                                title={displayName}
                                className="line-clamp-2 min-w-0 text-xs leading-4 font-bold break-words text-zinc-900"
                              >
                                {displayName}
                              </p>
                              <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[10px] leading-3 text-zinc-500 md:flex-nowrap md:overflow-hidden">
                                <KitKindBadge kind={row.kind} />
                                {displayCategoryName ? (
                                  <CategoryPill
                                    name={displayCategoryName}
                                    color={displayCategoryColor}
                                    className="min-w-0 shrink py-0 text-[9px] leading-3"
                                  />
                                ) : null}
                                {displayCode ? (
                                  <span className="sv-stencil shrink-0 rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[9px] font-semibold text-zinc-600">
                                    Código {displayCode}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="col-start-2 row-start-1 block justify-self-end text-right md:col-auto md:row-auto md:table-cell md:px-1.5 md:py-2 md:text-center">
                          <span
                            data-kit-row-stock={displayStock}
                            className={cn(
                              'sv-stencil inline-flex items-center justify-center rounded-full border px-1.5 py-0.5 text-[10px] leading-none font-bold whitespace-nowrap',
                              displayStock > 0
                                ? 'border-emerald-200/80 bg-emerald-50/70 text-emerald-800'
                                : 'border-amber-200 bg-amber-50 text-amber-800',
                            )}
                          >
                            {stockLabel(row.kind, displayStock)}
                          </span>
                        </td>

                        <td className="col-start-1 row-start-2 block min-w-0 md:col-auto md:row-auto md:table-cell md:px-1.5 md:py-2 md:text-center">
                          <div className="inline-flex shrink-0 items-center rounded-lg border border-zinc-200 bg-[#faf9f6] p-0.5">
                            <button
                              type="button"
                              disabled={quantity <= 1}
                              onClick={() => stepRowQuantity(index, -1)}
                              className="flex size-11 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40 md:size-7"
                              aria-label={`Diminuir quantidade de ${displayName}`}
                              data-kit-row-minus={row.modelId}
                            >
                              <Minus className="size-3.5" />
                            </button>
                            <Input
                              type="number"
                              min={1}
                              max={999}
                              step={1}
                              inputMode="numeric"
                              value={row.quantity}
                              onChange={(event) =>
                                changeRowQuantity(index, event.target.value)
                              }
                              onBlur={(event) =>
                                changeRowQuantity(index, event.target.value)
                              }
                              className="sv-stencil h-11 w-10 min-w-0 rounded-md border-0 bg-transparent px-0.5 text-center text-xs font-bold shadow-none focus-visible:ring-0 md:h-7 md:w-9 md:text-xs [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                              aria-label={`Quantidade de ${displayName}`}
                              data-kit-row-quantity={row.modelId}
                            />
                            <button
                              type="button"
                              disabled={quantity >= 999}
                              onClick={() => stepRowQuantity(index, 1)}
                              className="flex size-11 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40 md:size-7"
                              aria-label={`Aumentar quantidade de ${displayName}`}
                              data-kit-row-plus={row.modelId}
                            >
                              <Plus className="size-3.5" />
                            </button>
                          </div>
                        </td>

                        <td className="col-start-2 row-start-2 block justify-self-end md:col-auto md:row-auto md:table-cell md:px-1.5 md:py-2 md:text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="rounded-lg text-rose-700 hover:bg-rose-50 hover:text-rose-800 md:size-7"
                            onClick={() => removeRow(index)}
                            title="Remover do Kit"
                            aria-label={`Remover ${displayName} do Kit de equipamentos`}
                            data-kit-row-remove={row.modelId}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </form>
  );
}

function catalogItemsForCategories(
  options: KitModelOption[],
): Array<{ id: string; name: string }> {
  const map = new Map<string, { id: string; name: string }>();
  for (const option of options) {
    if (option.categoryId && option.categoryName) {
      if (!map.has(option.categoryId)) {
        map.set(option.categoryId, {
          id: option.categoryId,
          name: option.categoryName,
        });
      }
    }
  }
  return [...map.values()].sort((left, right) =>
    left.name.localeCompare(right.name, 'pt-BR', { sensitivity: 'base' }),
  );
}

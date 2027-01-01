import {
  COMPANY_UNIT_TYPE_LABELS,
  type CompanyUnitType,
  type EventStatus,
  type LogisticsAllocationStatus,
  type LogisticsAvailableUnit,
  type LogisticsCatalogModel,
  type LogisticsEventCounts,
  type LogisticsKit,
  type LogisticsListStatus,
  type WarehouseDispatchStatus,
} from '@portalone/shared';
import { Building2 } from 'lucide-react';
import type { SearchableSelectOption } from '@/components/ui/searchable-select';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  AvailabilityBadge,
  CategoryPill,
  PhysicalWarehouseChip,
} from '@/components/warehouse/studio-primitives';
import {
  WarehouseIntegrityBadge,
  WarehouseModelImage,
} from '@/components/warehouse/warehouse-common';

export function LogisticsUnitBadge({
  unitName,
  unitType,
  className,
}: {
  unitName: string | null | undefined;
  unitType: CompanyUnitType | null | undefined;
  className?: string;
}) {
  if (!unitName) return null;
  return (
    <span
      data-logistics-unit-badge="true"
      title={unitName}
      className={cn(
        'inline-flex max-w-full min-w-0 items-center gap-1 rounded-full border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-[10px] leading-3 font-semibold text-amber-900',
        className,
      )}
    >
      <Building2 className="size-3 shrink-0 text-amber-600" />
      <span className="truncate">{unitName}</span>
      {unitType ? (
        <span className="shrink-0 font-medium text-amber-700/80">
          · {COMPANY_UNIT_TYPE_LABELS[unitType]}
        </span>
      ) : null}
    </span>
  );
}

export const LOGISTICS_EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  PLANEJAMENTO: 'Planejamento',
  CONFIRMADO: 'Confirmado',
  EM_EXECUCAO: 'Em execução',
  FINALIZADO: 'Finalizado',
  CANCELADO: 'Cancelado',
};

export const LOGISTICS_ALLOCATION_STATUS_LABELS: Record<
  LogisticsAllocationStatus,
  string
> = {
  ALOCADO: 'Alocado',
  RETIRADO: 'Em campo',
  DEVOLVIDO: 'Devolvido',
  AVARIADO: 'Avariado',
  CANCELADO: 'Cancelado',
};

export function LogisticsEventStatusBadge({ status }: { status: EventStatus }) {
  const variant =
    status === 'FINALIZADO'
      ? 'success'
      : status === 'CANCELADO'
        ? 'destructive'
        : status === 'EM_EXECUCAO'
          ? 'warning'
          : status === 'CONFIRMADO'
            ? 'default'
            : 'secondary';

  return (
    <Badge variant={variant}>{LOGISTICS_EVENT_STATUS_LABELS[status]}</Badge>
  );
}

export function LogisticsAllocationStatusBadge({
  status,
}: {
  status: LogisticsAllocationStatus;
}) {
  const variant =
    status === 'DEVOLVIDO'
      ? 'success'
      : status === 'RETIRADO'
        ? 'warning'
        : status === 'AVARIADO'
          ? 'destructive'
          : status === 'CANCELADO'
            ? 'muted'
            : 'secondary';

  return (
    <Badge variant={variant}>
      {LOGISTICS_ALLOCATION_STATUS_LABELS[status]}
    </Badge>
  );
}

export function LogisticsProgress({
  counts,
  compact = false,
}: {
  counts: LogisticsEventCounts;
  compact?: boolean;
}) {
  const percent =
    counts.demandedUnits > 0
      ? Math.min(
          100,
          Math.round((counts.allocatedUnits / counts.demandedUnits) * 100),
        )
      : 0;

  return (
    <div className="min-w-0 space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-600">
        <span className="truncate font-medium">
          Separados{' '}
          <span className="sv-stencil font-bold text-zinc-900">
            {counts.allocatedUnits}/{counts.demandedUnits}
          </span>
        </span>
        <span className="sv-stencil shrink-0 font-bold text-zinc-700">
          {percent}%
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-zinc-200/80">
        <div
          className={
            percent >= 100 && counts.demandedUnits > 0
              ? 'h-full rounded-full bg-emerald-500 transition-[width]'
              : 'h-full rounded-full bg-amber-500 transition-[width]'
          }
          style={{ width: `${percent}%` }}
        />
      </div>
      {compact ? null : (
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-zinc-500">
          <span>
            Em campo:{' '}
            <strong className="sv-stencil text-zinc-800">
              {counts.checkedOutUnits}
            </strong>
          </span>
          <span>
            Devolvidos:{' '}
            <strong className="sv-stencil text-zinc-800">
              {counts.returnedUnits}
            </strong>
          </span>
          {counts.damagedUnits > 0 ? (
            <span className="font-semibold text-rose-700">
              Avariados: <span className="sv-stencil">{counts.damagedUnits}</span>
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
}

export function logisticsAvailableUnitOption(
  unit: LogisticsAvailableUnit,
): SearchableSelectOption {
  return {
    value: unit.id,
    label: unit.nickname ? `${unit.code} · ${unit.nickname}` : unit.code,
    searchText: `${unit.code} ${unit.nickname ?? ''} ${unit.modelName} ${
      unit.categoryName ?? ''
    } ${unit.serialNumber ?? ''} ${unit.locationLabel ?? ''} ${
      unit.warehouse?.name ?? ''
    } ${unit.warehouse?.city ?? ''}`,
    meta: unit,
  };
}

export function renderLogisticsAvailableUnit(
  option: SearchableSelectOption,
) {
  const unit = option.meta as LogisticsAvailableUnit;
  const itemSummary =
    unit.entityType === 'CASE'
      ? unit.expectedItemCount !== null && unit.activeItemCount !== null
        ? `${unit.activeItemCount}/${unit.expectedItemCount} itens`
        : unit.linkedAssetCount !== null
          ? `${unit.linkedAssetCount} equipamento(s)`
          : null
      : null;

  return (
    <span className="flex min-w-0 items-center gap-3">
      <WarehouseModelImage
        path={unit.thumbPath}
        alt={unit.modelName}
        className="size-10 rounded-xl"
        icon={unit.entityType === 'CASE' ? 'case' : 'item'}
      />
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="sv-stencil text-xs font-bold text-zinc-900">
            {unit.code}
          </span>
          {unit.nickname ? (
            <span className="truncate text-xs font-medium text-zinc-600">
              · {unit.nickname}
            </span>
          ) : null}
          {unit.integrityStatus ? (
            <WarehouseIntegrityBadge status={unit.integrityStatus} />
          ) : null}
          {unit.categoryName ? (
            <CategoryPill
              name={unit.categoryName}
              color={unit.categoryColor}
              className="py-0 text-[10px]"
            />
          ) : null}
        </span>
        <span className="block truncate text-[11px] text-zinc-600">
          {unit.modelName}
          {itemSummary ? ` · ${itemSummary}` : ''}
          {unit.serialNumber ? ` · Série ${unit.serialNumber}` : ''}
        </span>
        {unit.warehouse || unit.locationLabel ? (
          <PhysicalWarehouseChip
            warehouse={unit.warehouse}
            locationLabel={unit.locationLabel}
            className="text-[10px]"
          />
        ) : null}
      </span>
    </span>
  );
}

export function logisticsCatalogModelOption(
  model: LogisticsCatalogModel,
): SearchableSelectOption {
  return {
    value: model.id,
    label: model.name,
    searchText: `${model.name} ${model.categoryName ?? ''}`,
    meta: model,
  };
}

export function renderLogisticsCatalogModel(option: SearchableSelectOption) {
  const model = option.meta as LogisticsCatalogModel;
  return (
    <span className="flex min-w-0 items-center gap-3">
      <WarehouseModelImage
        path={model.thumbPath}
        alt={model.name}
        className="size-10 rounded-xl"
        icon={model.targetType === 'CASE_MODEL' ? 'case' : 'item'}
      />
      <span className="min-w-0 flex-1 space-y-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="truncate font-semibold text-zinc-900">
            {model.name}
          </span>
          {model.targetType === 'CASE_MODEL' ? (
            <Badge variant="outline" className="text-[9px]">
              Case
            </Badge>
          ) : null}
          {!model.trackByAsset ? (
            <Badge variant="warning" className="text-[9px]">
              Por quantidade
            </Badge>
          ) : null}
          <LogisticsUnitBadge
            unitName={model.unitName}
            unitType={model.unitType}
          />
        </span>
        <span className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
          {model.categoryName ? (
            <CategoryPill
              name={model.categoryName}
              color={model.categoryColor}
              className="py-0 text-[10px]"
            />
          ) : null}
          <AvailabilityBadge
            available={
              model.availableToAdd ??
              Math.max(0, model.availableForEvent - model.requestedQuantity)
            }
            total={model.operationalStock}
          />
        </span>
      </span>
    </span>
  );
}

export function kitOption(kit: LogisticsKit): SearchableSelectOption {
  return {
    value: kit.id,
    label: kit.name,
    searchText: `${kit.code} ${kit.name} ${kit.categoryName ?? ''} ${kit.description ?? ''}`,
    meta: kit,
  };
}

export function renderKitOption(option: SearchableSelectOption) {
  const kit = option.meta as LogisticsKit;
  const hasWindow =
    kit.availableKitsInWindow !== null &&
    kit.availableKitsInWindow !== undefined;
  const availableCount =
    kit.availableKitsInWindow ?? kit.availableForEvent ?? kit.maxPhysicalKits;

  return (
    <span className="block min-w-0 space-y-1">
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="sv-stencil shrink-0 rounded-full border border-zinc-200 bg-[#faf9f6] px-2 py-0.5 text-[10px] font-bold text-zinc-700">
            {kit.code}
          </span>
          <span className="truncate font-semibold text-zinc-900">
            {kit.name}
          </span>
        </span>
        {hasWindow && availableCount === 0 ? (
          <Badge variant="destructive" className="text-[10px]">
            Indisponível na janela
          </Badge>
        ) : (
          <AvailabilityBadge
            available={availableCount}
            label={
              hasWindow
                ? 'disponíveis na janela'
                : 'kits de equipamentos montáveis'
            }
          />
        )}
      </span>
      <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
        {kit.categoryName ? (
          <CategoryPill
            name={kit.categoryName}
            color={kit.categoryColor}
            className="py-0 text-[10px]"
          />
        ) : null}
        <LogisticsUnitBadge unitName={kit.unitName} unitType={kit.unitType} />
        <span className="truncate">
          {kit.items.length} componente(s) ·{' '}
          {kit.items
            .slice(0, 2)
            .map((item) => item.itemModelName ?? item.caseModelName)
            .filter(Boolean)
            .join(', ')}
          {kit.items.length > 2 ? '…' : ''}
        </span>
      </span>
    </span>
  );
}

export const LOGISTICS_LIST_STATUS_LABELS: Record<LogisticsListStatus, string> = {
  RASCUNHO: 'Rascunho',
  ENVIADA: 'Enviada ao Armazém',
};

export function LogisticsListStatusBadge({
  status,
}: {
  status: LogisticsListStatus;
}) {
  return (
    <Badge variant={status === 'ENVIADA' ? 'success' : 'secondary'}>
      {LOGISTICS_LIST_STATUS_LABELS[status]}
    </Badge>
  );
}

export const WAREHOUSE_DISPATCH_STATUS_LABELS: Record<
  WarehouseDispatchStatus,
  string
> = {
  AGUARDANDO_SEPARACAO: 'Aguardando separação',
  EM_SEPARACAO: 'Em separação',
  PRONTO_SAIDA: 'Pronto para saída',
  EM_CAMPO: 'Em campo',
  DEVOLVIDO: 'Devolvido',
  COM_AVARIA: 'Com avaria',
};

export function WarehouseDispatchStatusBadge({
  status,
}: {
  status: WarehouseDispatchStatus;
}) {
  const variant =
    status === 'DEVOLVIDO'
      ? 'success'
      : status === 'EM_CAMPO' || status === 'PRONTO_SAIDA'
        ? 'warning'
        : status === 'COM_AVARIA'
          ? 'destructive'
          : 'secondary';

  return (
    <Badge variant={variant}>{WAREHOUSE_DISPATCH_STATUS_LABELS[status]}</Badge>
  );
}

import type {
  EventStatus,
  LogisticsAllocationStatus,
  LogisticsAvailableUnit,
  LogisticsCatalogModel,
  LogisticsEventCounts,
  LogisticsKit,
  LogisticsListStatus,
  WarehouseDispatchStatus,
} from '@portalone/shared';
import type { SearchableSelectOption } from '@/components/ui/searchable-select';
import { Badge } from '@/components/ui/badge';
import { WarehouseModelImage } from '@/components/warehouse/warehouse-common';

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
      <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span className="truncate">
          Alocados {counts.allocatedUnits}/{counts.demandedUnits}
        </span>
        <span className="shrink-0">{percent}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-emerald-500 transition-[width]"
          style={{ width: `${percent}%` }}
        />
      </div>
      {compact ? null : (
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          <span>Em campo: {counts.checkedOutUnits}</span>
          <span>Devolvidos: {counts.returnedUnits}</span>
          {counts.damagedUnits > 0 ? (
            <span className="text-red-600">
              Avariados: {counts.damagedUnits}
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
    label: unit.code,
    searchText: `${unit.code} ${unit.modelName} ${unit.categoryName ?? ''} ${
      unit.serialNumber ?? ''
    } ${unit.locationLabel ?? ''} ${unit.warehouse?.name ?? ''} ${
      unit.warehouse?.city ?? ''
    }`,
    meta: unit,
  };
}

export function renderLogisticsAvailableUnit(
  option: SearchableSelectOption,
) {
  const unit = option.meta as LogisticsAvailableUnit;
  return (
    <span className="flex min-w-0 items-center gap-3">
      <WarehouseModelImage
        path={unit.thumbPath}
        alt={unit.modelName}
        className="size-9 rounded-md"
        icon={unit.entityType === 'CASE' ? 'case' : 'item'}
      />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-xs font-semibold">{unit.code}</span>
          {unit.integrityStatus ? (
            <Badge
              variant={
                unit.integrityStatus === 'COMPLETO'
                  ? 'success'
                  : unit.integrityStatus === 'INCOMPLETO'
                    ? 'warning'
                    : 'destructive'
              }
              className="text-[9px]"
            >
              {unit.integrityStatus === 'COMPLETO'
                ? 'Completo'
                : unit.integrityStatus === 'INCOMPLETO'
                  ? 'Incompleto'
                  : 'Avariado'}
            </Badge>
          ) : null}
        </span>
        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
          {unit.modelName}
          {unit.categoryName ? ` · ${unit.categoryName}` : ''}
          {unit.entityType === 'CASE' && unit.linkedAssetCount !== null
            ? ` · ${unit.linkedAssetCount} item(ns)`
            : ''}
          {unit.serialNumber ? ` · ${unit.serialNumber}` : ''}
        </span>
        {unit.warehouse ? (
          <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
            {unit.warehouse.name} · {unit.warehouse.city}/{unit.warehouse.state}
          </span>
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
        className="size-9 rounded-md"
        icon={model.targetType === 'CASE_MODEL' ? 'case' : 'item'}
      />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="truncate font-medium">{model.name}</span>
          {!model.trackByAsset ? (
            <Badge variant="warning" className="text-[9px]">
              Por quantidade
            </Badge>
          ) : null}
        </span>
        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
          {model.categoryName ? `${model.categoryName} · ` : ''}
          Disponível: {model.availableForEvent} · Estoque: {model.operationalStock}
        </span>
      </span>
    </span>
  );
}

export function kitOption(kit: LogisticsKit): SearchableSelectOption {
  return {
    value: kit.id,
    label: kit.name,
    searchText: `${kit.name} ${kit.description ?? ''}`,
    meta: kit,
  };
}

export function renderKitOption(option: SearchableSelectOption) {
  const kit = option.meta as LogisticsKit;
  return (
    <span className="min-w-0">
      <span className="block truncate font-medium">{kit.name}</span>
      <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
        {kit.items.length} linha(s) ·{' '}
        {kit.items
          .slice(0, 2)
          .map((item) => item.itemModelName ?? item.caseModelName)
          .filter(Boolean)
          .join(', ')}
        {kit.items.length > 2 ? '…' : ''}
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

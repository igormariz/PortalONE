import type {
  WarehouseAsset,
  WarehouseCase,
  WarehouseCaseModel,
  WarehouseItemModel,
  WarehouseLocation,
} from '@portalone/shared';
import type { SearchableSelectOption } from '@/components/ui/searchable-select';
import { Badge } from '@/components/ui/badge';
import {
  WarehouseIntegrityBadge,
  WarehouseModelImage,
  WarehouseStatusBadge,
} from './warehouse-common';

export function itemModelOption(
  model: WarehouseItemModel,
): SearchableSelectOption {
  return {
    value: model.id,
    label: model.name,
    searchText: `${model.categoryName} ${model.categoryPrefix} ${model.brand ?? ''} ${model.modelCode ?? ''}`,
    meta: model,
  };
}

export function caseModelOption(
  model: WarehouseCaseModel,
): SearchableSelectOption {
  return {
    value: model.id,
    label: model.name,
    searchText: `${model.categoryName} ${model.categoryPrefix}`,
    meta: model,
  };
}

export function assetOption(asset: WarehouseAsset): SearchableSelectOption {
  return {
    value: asset.id,
    label: asset.assetCode,
    searchText: `${asset.assetCode} ${asset.serialNumber ?? ''} ${asset.itemModelName} ${asset.locationLabel ?? ''} ${asset.warehouse?.name ?? ''}`,
    meta: asset,
  };
}

export function caseOption(caseItem: WarehouseCase): SearchableSelectOption {
  return {
    value: caseItem.id,
    label: caseItem.caseCode,
    searchText: `${caseItem.caseCode} ${caseItem.caseModelName} ${caseItem.locationLabel ?? ''} ${caseItem.warehouse?.name ?? ''}`,
    meta: caseItem,
  };
}

export function warehouseLocationOption(
  warehouse: WarehouseLocation,
): SearchableSelectOption {
  return {
    value: warehouse.id,
    label: warehouse.name,
    searchText: `${warehouse.name} ${warehouse.city} ${warehouse.state} ${warehouse.addressSummary}`,
    meta: warehouse,
  };
}

export function renderWarehouseLocationOption(option: SearchableSelectOption) {
  const warehouse = option.meta as WarehouseLocation | undefined;
  if (!warehouse) {
    return <span className="truncate">{option.label}</span>;
  }
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate font-medium">{warehouse.name}</span>
      <span className="truncate text-[11px] text-muted-foreground">
        {warehouse.city}/{warehouse.state} · {warehouse.addressSummary}
      </span>
    </span>
  );
}

export function renderItemModelOption(option: SearchableSelectOption) {
  const model = option.meta as WarehouseItemModel;
  return (
    <span className="flex min-w-0 items-center gap-3">
      <WarehouseModelImage
        path={model.thumbPath}
        alt={model.name}
        className="size-9 rounded-md"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{model.name}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
          <span className="truncate">
            {model.categoryName} · {model.categoryPrefix}
            {model.brand ? ` · ${model.brand}` : ''}
            {model.modelCode ? ` · ${model.modelCode}` : ''}
          </span>
          <Badge variant="outline" className="text-[9px]">
            {model.itemKind === 'EQUIPAMENTO' ? 'Equipamento' : 'Acessório'}
          </Badge>
        </span>
      </span>
    </span>
  );
}

export function renderCaseModelOption(option: SearchableSelectOption) {
  const model = option.meta as WarehouseCaseModel;
  return (
    <span className="flex min-w-0 items-center gap-3">
      <WarehouseModelImage
        path={model.thumbPath}
        alt={model.name}
        className="size-9 rounded-md"
        icon="case"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{model.name}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
          <span className="truncate">
            {model.categoryName} · {model.categoryPrefix}
          </span>
          <Badge variant="outline" className="text-[9px]">
            Case
          </Badge>
        </span>
      </span>
    </span>
  );
}

export function renderAssetOption(option: SearchableSelectOption) {
  const asset = option.meta as WarehouseAsset;
  return (
    <span className="flex min-w-0 items-center gap-3">
      <WarehouseModelImage
        path={asset.thumbPath}
        alt={asset.itemModelName}
        className="size-9 rounded-md"
      />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-xs font-semibold">{asset.assetCode}</span>
          <WarehouseStatusBadge status={asset.status} />
        </span>
        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
          {asset.itemModelName}
          {asset.serialNumber ? ` · ${asset.serialNumber}` : ''}
          {asset.locationLabel ? ` · ${asset.locationLabel}` : ''}
        </span>
      </span>
    </span>
  );
}

export function renderCaseOption(option: SearchableSelectOption) {
  const caseItem = option.meta as WarehouseCase;
  return (
    <span className="flex min-w-0 items-center gap-3">
      <WarehouseModelImage
        path={caseItem.thumbPath}
        alt={caseItem.caseModelName}
        className="size-9 rounded-md"
        icon="case"
      />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-xs font-semibold">{caseItem.caseCode}</span>
          <WarehouseIntegrityBadge status={caseItem.integrityStatus} />
          <WarehouseStatusBadge status={caseItem.status} />
        </span>
        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
          {caseItem.caseModelName}
        </span>
      </span>
    </span>
  );
}

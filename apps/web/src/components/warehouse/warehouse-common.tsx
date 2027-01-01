import {
  COMPANY_UNIT_TYPE_LABELS,
  type WarehouseCase,
  type WarehouseIntegrityStatus,
  type WarehouseStatus,
} from '@portalone/shared';
import { Box, Boxes, Building2, ImageOff } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useWarehouseMediaUrl } from '@/hooks/use-warehouse-media-url';
import { cn } from '@/lib/utils';
import { useWarehouseActiveUnit } from './warehouse-unit-gate';

export function ActiveWarehouseUnitNotice({
  className,
  hint,
}: {
  className?: string;
  hint?: string;
}) {
  const unit = useWarehouseActiveUnit();
  return (
    <div
      data-active-warehouse-notice="true"
      className={cn(
        'flex min-w-0 items-center gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/60 px-3 py-2.5',
        className,
      )}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-white text-amber-600">
        <Building2 className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-semibold tracking-wide text-amber-800 uppercase">
          Unidade ativa
        </p>
        <p className="truncate text-sm font-bold text-zinc-900">{unit.name}</p>
        {hint ? (
          <p className="text-[11px] leading-snug text-zinc-600">{hint}</p>
        ) : null}
      </div>
      <Badge variant="outline" className="shrink-0 bg-white">
        {COMPANY_UNIT_TYPE_LABELS[unit.unitType]}
      </Badge>
    </div>
  );
}

export const STATUS_LABELS: Record<WarehouseStatus, string> = {
  DISPONIVEL: 'Disponível',
  MANUTENCAO: 'Manutenção',
  AVARIADO: 'Avariado',
  BAIXADO: 'Baixado',
};

export const INTEGRITY_LABELS: Record<WarehouseIntegrityStatus, string> = {
  COMPLETO: 'Completo',
  INCOMPLETO: 'Incompleto',
  AVARIADO: 'Avariado',
};

export function WarehouseStatusBadge({ status }: { status: WarehouseStatus }) {
  const variant =
    status === 'DISPONIVEL'
      ? 'success'
      : status === 'MANUTENCAO'
        ? 'warning'
        : status === 'AVARIADO'
          ? 'destructive'
          : 'muted';
  return <Badge variant={variant}>{STATUS_LABELS[status]}</Badge>;
}

export function WarehouseIntegrityBadge({
  status,
}: {
  status: WarehouseIntegrityStatus;
}) {
  const variant =
    status === 'COMPLETO'
      ? 'success'
      : status === 'INCOMPLETO'
        ? 'warning'
        : 'destructive';
  return <Badge variant={variant}>{INTEGRITY_LABELS[status]}</Badge>;
}

export function WarehouseModelImage({
  path,
  previewUrl,
  alt,
  className,
  icon = 'item',
}: {
  path: string | null | undefined;
  previewUrl?: string | null;
  alt: string;
  className?: string;
  icon?: 'item' | 'case';
}) {
  const url = useWarehouseMediaUrl(path);
  const Icon = icon === 'case' ? Boxes : Box;
  const resolvedUrl = previewUrl ?? url;

  return (
    <div
      className={cn(
        'flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/70 bg-muted/40',
        className,
      )}
    >
      {resolvedUrl ? (
        <img src={resolvedUrl} alt={alt} className="size-full object-cover" />
      ) : path ? (
        <ImageOff className="size-5 text-muted-foreground" />
      ) : (
        <Icon className="size-5 text-muted-foreground" />
      )}
    </div>
  );
}

export function WarehouseKpi({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: number | string;
  tone?: 'default' | 'success' | 'warning' | 'danger';
}) {
  const toneClass =
    tone === 'success'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
      : tone === 'warning'
        ? 'border-amber-200 bg-amber-50 text-amber-900'
        : tone === 'danger'
          ? 'border-red-200 bg-red-50 text-red-800'
          : 'border-border/70 bg-card text-foreground';

  return (
    <div className={cn('min-w-0 rounded-xl border p-3', toneClass)}>
      <p className="text-[11px] font-medium uppercase tracking-wide opacity-70">
        {label}
      </p>
      <p className="mt-1 text-xl font-semibold leading-none">{value}</p>
    </div>
  );
}

export function caseItemSummary(item: WarehouseCase): string {
  return `${item.activeItemCount}/${item.expectedItemCount} itens`;
}

type DimensionSource = {
  heightCm?: number | null;
  lengthCm?: number | null;
  widthCm?: number | null;
};

export function formatModelDimensions(item: DimensionSource): string | null {
  const values = [item.heightCm, item.lengthCm, item.widthCm];
  if (values.every((value) => value === null || value === undefined)) {
    return null;
  }
  const format = (value: number | null | undefined) =>
    value === null || value === undefined
      ? '—'
      : new Intl.NumberFormat('pt-BR', {
          maximumFractionDigits: 2,
        }).format(value);
  return `${format(item.heightCm)} × ${format(item.lengthCm)} × ${format(
    item.widthCm,
  )} cm`;
}

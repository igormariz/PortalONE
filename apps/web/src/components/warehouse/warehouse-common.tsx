import type {
  WarehouseCase,
  WarehouseIntegrityStatus,
  WarehouseStatus,
} from '@portalone/shared';
import { Box, Boxes, ImageOff } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useWarehouseMediaUrl } from '@/hooks/use-warehouse-media-url';
import { cn } from '@/lib/utils';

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

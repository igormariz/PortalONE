import type {
  MaintenanceCostCategory,
  MaintenanceOrderOrigin,
  MaintenanceOrderStatus,
  MaintenancePersonSummary,
  MaintenanceType,
} from '@portalone/shared';
import { Box, ImageOff, Layers, Wrench } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useMaintenanceMediaUrl } from '@/hooks/use-maintenance-media-url';
import { cn } from '@/lib/utils';

export const MAINTENANCE_STATUS_LABELS: Record<
  MaintenanceOrderStatus,
  string
> = {
  OPEN: 'Aguardando avaliação',
  IN_PROGRESS: 'Em manutenção',
  RESOLVED: 'Concluída',
  DISCARDED: 'Baixada',
};

export const MAINTENANCE_TYPE_LABELS: Record<MaintenanceType, string> = {
  INTERNAL: 'Manutenção interna',
  EXTERNAL: 'Assistência externa',
};

export const MAINTENANCE_TYPE_SHORT_LABELS: Record<MaintenanceType, string> = {
  INTERNAL: 'Interna',
  EXTERNAL: 'Assistência externa',
};

export const MAINTENANCE_ORIGIN_LABELS: Record<MaintenanceOrderOrigin, string> = {
  RETURN_CHECK: 'Conferência de retorno',
  MANUAL: 'Abertura manual',
};

export const MAINTENANCE_COST_CATEGORY_LABELS: Record<
  MaintenanceCostCategory,
  string
> = {
  PECA: 'Peça',
  MAO_DE_OBRA: 'Mão de obra',
  FRETE: 'Frete',
  DIAGNOSTICO: 'Diagnóstico',
  OUTRO: 'Outro',
};

export function MaintenanceStatusBadge({
  status,
}: {
  status: MaintenanceOrderStatus;
}) {
  const variant =
    status === 'OPEN'
      ? 'warning'
      : status === 'IN_PROGRESS'
        ? 'secondary'
        : status === 'RESOLVED'
          ? 'success'
          : 'muted';
  return <Badge variant={variant}>{MAINTENANCE_STATUS_LABELS[status]}</Badge>;
}

export function MaintenanceItemImage({
  path,
  alt,
  className,
  kind = 'ASSET',
}: {
  path: string | null | undefined;
  alt: string;
  className?: string;
  kind?: 'CASE' | 'ASSET' | 'MODEL_QUANTITY';
}) {
  const url = useMaintenanceMediaUrl(path);
  const Icon =
    kind === 'CASE' ? Box : kind === 'MODEL_QUANTITY' ? Layers : Wrench;
  return (
    <div
      className={cn(
        'flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-zinc-200/80 bg-zinc-50',
        className,
      )}
    >
      {url ? (
        <img src={url} alt={alt} className="size-full object-cover" />
      ) : path ? (
        <ImageOff className="size-5 text-zinc-400" />
      ) : (
        <Icon className="size-5 text-zinc-400" />
      )}
    </div>
  );
}

export function PersonProfileBadges({
  person,
}: {
  person: Pick<MaintenancePersonSummary, 'isPf' | 'isPj'>;
}) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {person.isPf ? (
        <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
          PF
        </Badge>
      ) : null}
      {person.isPj ? (
        <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
          PJ
        </Badge>
      ) : null}
    </span>
  );
}

export function formatPersonDocument(
  person: Pick<MaintenancePersonSummary, 'cpf' | 'cnpj' | 'isPf' | 'isPj'>,
): string | null {
  if (person.isPj && person.cnpj) return `CNPJ ${person.cnpj}`;
  if (person.isPf && person.cpf) return `CPF ${person.cpf}`;
  if (person.cnpj) return `CNPJ ${person.cnpj}`;
  if (person.cpf) return `CPF ${person.cpf}`;
  return null;
}

export function formatDateOnly(value: string | null | undefined): string {
  if (!value) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat('pt-BR').format(parsed);
}

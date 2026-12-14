import type {
  ContractLifecycleStatus,
  ContractStatus,
  ContractVersionStatus,
} from '@portalone/shared';
import {
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  CircleDashed,
  Clock,
  FileSignature,
  LockKeyhole,
  PenLine,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  RASCUNHO: 'Rascunho',
  AGUARDANDO_APROVACAO: 'Aguardando aprovação',
  APROVADO_AGUARDANDO_ASSINATURA: 'Aprovado, aguardando assinatura',
  ASSINADO: 'Assinado',
  CANCELADO: 'Cancelado',
};

export const CONTRACT_LIFECYCLE_LABELS: Record<
  ContractLifecycleStatus,
  string
> = {
  RASCUNHO: 'Rascunho',
  AGUARDANDO_APROVACAO: 'Aguardando aprovação para assinatura',
  APROVADO_AGUARDANDO_ASSINATURA: 'Aprovado, aguardando assinatura',
  ASSINADO_A_EXECUTAR: 'Assinado — a ser executado',
  CONCLUIDO_EVENTO_REALIZADO: 'Concluído — evento realizado',
  CANCELADO: 'Cancelado',
};

export function contractStatusVariant(
  status: ContractStatus,
): 'muted' | 'success' | 'warning' | 'destructive' | 'secondary' {
  switch (status) {
    case 'ASSINADO':
      return 'success';
    case 'CANCELADO':
      return 'destructive';
    case 'APROVADO_AGUARDANDO_ASSINATURA':
      return 'success';
    case 'AGUARDANDO_APROVACAO':
      return 'warning';
    default:
      return 'warning';
  }
}

export function ContractStatusBadge({
  status,
  className,
}: {
  status: ContractStatus;
  className?: string;
}) {
  const Icon =
    status === 'ASSINADO'
      ? FileSignature
      : status === 'APROVADO_AGUARDANDO_ASSINATURA'
        ? BadgeCheck
        : status === 'AGUARDANDO_APROVACAO'
          ? Clock
          : status === 'CANCELADO'
            ? XCircle
            : CircleDashed;

  return (
    <Badge variant={contractStatusVariant(status)} className={className}>
      <Icon className="size-3" />
      {CONTRACT_STATUS_LABELS[status]}
    </Badge>
  );
}

const LIFECYCLE_STYLES: Record<
  ContractLifecycleStatus,
  { icon: typeof FileSignature; className: string }
> = {
  RASCUNHO: {
    icon: CircleDashed,
    className: 'border-amber-300/80 bg-amber-50 text-amber-900',
  },
  AGUARDANDO_APROVACAO: {
    icon: Clock,
    className: 'border-sky-200 bg-sky-50 text-sky-800',
  },
  APROVADO_AGUARDANDO_ASSINATURA: {
    icon: PenLine,
    className: 'border-violet-200 bg-violet-50 text-violet-800',
  },
  ASSINADO_A_EXECUTAR: {
    icon: CalendarClock,
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  CONCLUIDO_EVENTO_REALIZADO: {
    icon: CheckCircle2,
    className: 'border-teal-300/80 bg-teal-50 text-teal-900',
  },
  CANCELADO: {
    icon: XCircle,
    className: 'border-rose-200 bg-rose-50 text-rose-700',
  },
};

export function ContractLifecycleBadge({
  status,
  className,
}: {
  status: ContractLifecycleStatus;
  className?: string;
}) {
  const style = LIFECYCLE_STYLES[status];
  const Icon = style.icon;

  return (
    <Badge
      variant="outline"
      className={cn('gap-1', style.className, className)}
    >
      <Icon className="size-3" />
      {CONTRACT_LIFECYCLE_LABELS[status]}
    </Badge>
  );
}

export function VersionStatusBadge({
  status,
  isCurrent,
}: {
  status: ContractVersionStatus;
  isCurrent: boolean;
}) {
  if (status === 'FINALIZED' && isCurrent) {
    return (
      <Badge variant="success" className="gap-1">
        <CheckCircle2 className="size-3" />
        Contrato Atual
      </Badge>
    );
  }

  if (status === 'DRAFT') {
    return (
      <Badge variant="warning" className="gap-1">
        <CircleDashed className="size-3" />
        Rascunho
      </Badge>
    );
  }

  return (
    <Badge variant="muted" className="gap-1">
      <LockKeyhole className="size-3" />
      Histórico / Substituída
    </Badge>
  );
}

export function versionLabel(versionNumber: number): string {
  return `Versão ${String(versionNumber).padStart(2, '0')}`;
}

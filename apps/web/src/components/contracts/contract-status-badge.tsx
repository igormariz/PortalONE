import type { ContractStatus, ContractVersionStatus } from '@portalone/shared';
import { CheckCircle2, CircleDashed, FileSignature, LockKeyhole, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  DRAFT: 'Rascunho',
  ACTIVE: 'Ativo',
  SIGNED: 'Assinado',
  CANCELED: 'Cancelado',
};

export function contractStatusVariant(
  status: ContractStatus,
): 'muted' | 'success' | 'warning' | 'destructive' | 'secondary' {
  switch (status) {
    case 'ACTIVE':
      return 'success';
    case 'SIGNED':
      return 'secondary';
    case 'CANCELED':
      return 'destructive';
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
    status === 'ACTIVE'
      ? CheckCircle2
      : status === 'SIGNED'
        ? FileSignature
        : status === 'CANCELED'
          ? XCircle
          : CircleDashed;

  return (
    <Badge variant={contractStatusVariant(status)} className={className}>
      <Icon className="size-3" />
      {CONTRACT_STATUS_LABELS[status]}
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

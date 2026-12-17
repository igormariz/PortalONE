import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  ClipboardList,
  MapPin,
  PackageCheck,
  Truck,
} from 'lucide-react';
import type { EventStatusSummary } from '@portalone/shared';
import { isEquipmentStatusCode } from '@portalone/shared';
import { cn } from '@/lib/utils';

const EQUIPMENT_BADGE_STYLES: Record<string, string> = {
  AWAITING_DEFINITION:
    'border-zinc-300/90 bg-zinc-100/90 text-zinc-700',
  PLANNING: 'border-amber-300/90 bg-amber-50 text-amber-950',
  SENT_TO_WAREHOUSE: 'border-sky-300/90 bg-sky-50 text-sky-900',
  IN_SEPARATION: 'border-violet-300/90 bg-violet-50 text-violet-900',
  SEPARATED: 'border-emerald-300/90 bg-emerald-50 text-emerald-900',
};

function EquipmentStatusIcon({ code }: { code: string }) {
  if (code === 'SEPARATED') {
    return <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />;
  }
  if (code === 'IN_SEPARATION') {
    return <PackageCheck className="size-3.5 shrink-0 text-violet-600" />;
  }
  if (code === 'SENT_TO_WAREHOUSE') {
    return <Truck className="size-3.5 shrink-0 text-sky-600" />;
  }
  if (code === 'PLANNING') {
    return <ClipboardList className="size-3.5 shrink-0 text-amber-600" />;
  }
  return <CircleDashed className="size-3.5 shrink-0 text-zinc-500" />;
}

export function EventStatusBadges({
  summary,
  showAlerts = true,
  compact = false,
  className,
}: {
  summary: EventStatusSummary | null | undefined;
  showAlerts?: boolean;
  compact?: boolean;
  className?: string;
}) {
  if (!summary) return null;

  return (
    <span
      data-event-status-summary="true"
      className={cn(
        'inline-flex min-w-0 flex-wrap items-center gap-1.5',
        className,
      )}
    >
      {summary.displayStatuses.map((status) => {
        const isEquipment = isEquipmentStatusCode(status.code);
        return (
          <span
            key={`${isEquipment ? 'equipment' : 'field'}-${status.code}`}
            data-status-code={status.code}
            data-status-kind={isEquipment ? 'equipment' : 'field'}
            title={
              isEquipment
                ? 'Status dos equipamentos'
                : 'Status operacional de campo'
            }
            className={cn(
              'inline-flex max-w-full items-center gap-1.5 rounded-full border font-semibold shadow-2xs',
              compact
                ? 'px-2 py-0.5 text-[10px]'
                : 'px-2.5 py-1 text-[11px] sm:text-xs',
              isEquipment
                ? (EQUIPMENT_BADGE_STYLES[status.code] ??
                  'border-zinc-300 bg-zinc-100 text-zinc-700')
                : 'border-purple-300 bg-purple-50 text-purple-900',
            )}
          >
            {isEquipment ? (
              <EquipmentStatusIcon code={status.code} />
            ) : (
              <MapPin className="size-3.5 shrink-0 text-purple-600" />
            )}
            <span className="truncate">{status.label}</span>
          </span>
        );
      })}

      {showAlerts
        ? summary.alerts.map((alert) => (
            <span
              key={alert.code}
              data-alert-code={alert.code}
              className={cn(
                'inline-flex max-w-full items-center gap-1 rounded-full border border-amber-300/90 bg-amber-50/90 font-medium text-amber-950',
                compact
                  ? 'px-2 py-0.5 text-[10px]'
                  : 'px-2.5 py-1 text-[11px]',
              )}
            >
              <AlertTriangle className="size-3 shrink-0 text-amber-600" />
              <span className="truncate">{alert.label}</span>
            </span>
          ))
        : null}
    </span>
  );
}

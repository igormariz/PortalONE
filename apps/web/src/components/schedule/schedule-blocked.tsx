import type { ScheduleBlockConflict } from '@portalone/shared';
import { Lock } from 'lucide-react';
import {
  scheduleBlocksInlineDetail,
  scheduleBlocksTooltip,
} from '@/lib/schedule-blocks';
import { cn } from '@/lib/utils';

export function ScheduleBlockedBadge({
  blocks,
  className,
}: {
  blocks: ScheduleBlockConflict[];
  className?: string;
}) {
  if (blocks.length === 0) return null;
  return (
    <span
      data-schedule-blocked-badge="true"
      title={scheduleBlocksTooltip(blocks)}
      className={cn(
        'inline-flex max-w-full min-w-0 items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2 py-0.5 text-[10px] leading-3 font-semibold text-red-800',
        className,
      )}
    >
      <Lock
        data-schedule-blocked-lock="true"
        className="size-2.5 shrink-0 text-red-600"
        aria-hidden="true"
      />
      <span className="min-w-0 truncate">Agenda bloqueada</span>
    </span>
  );
}

export function ScheduleBlockedDetails({
  blocks,
  className,
}: {
  blocks: ScheduleBlockConflict[];
  className?: string;
}) {
  if (blocks.length === 0) return null;
  return (
    <span
      data-schedule-blocked-details="true"
      title={scheduleBlocksTooltip(blocks)}
      className={cn(
        'flex min-w-0 items-start gap-1 text-[10px] leading-4 font-medium text-red-700',
        className,
      )}
    >
      <Lock className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">
        {scheduleBlocksInlineDetail(blocks)}
      </span>
    </span>
  );
}

import {
  scheduleBlockOverlapsWorkDate,
  type ScheduleBlockConflict,
} from '@portalone/shared';

export function scheduleBlocksForDate(
  blocks: ScheduleBlockConflict[] | null | undefined,
  workDate: string,
): ScheduleBlockConflict[] {
  if (!blocks || blocks.length === 0) return [];
  return blocks.filter((block) =>
    scheduleBlockOverlapsWorkDate(block, workDate),
  );
}

export function scheduleBlockTooltip(block: ScheduleBlockConflict): string {
  const reason = block.reason.trim();
  return reason ? `${block.periodLabel} — ${reason}` : block.periodLabel;
}

export function scheduleBlocksTooltip(blocks: ScheduleBlockConflict[]): string {
  return blocks.map(scheduleBlockTooltip).join(' · ');
}

export function scheduleBlocksInlineDetail(
  blocks: ScheduleBlockConflict[],
): string {
  return blocks
    .map((block) => {
      const reason = block.reason.trim();
      return reason ? `${block.periodLabel} — ${reason}` : block.periodLabel;
    })
    .join(' · ');
}

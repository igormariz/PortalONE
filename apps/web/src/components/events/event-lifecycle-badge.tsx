import { AlertTriangle, RefreshCw, UsersRound } from 'lucide-react';
import {
  listEventOperationalTags,
  type EventLifecycleStatus,
  type EventLifecycleTone,
  type EventOperationalTagKey,
  type EventOperationalTags,
} from '@portalone/shared';
import { cn } from '@/lib/utils';

const LIFECYCLE_TONE_STYLES: Record<EventLifecycleTone, string> = {
  zinc: 'border-zinc-300/90 bg-zinc-100/90 text-zinc-700',
  amber: 'border-amber-300/90 bg-amber-50 text-amber-950',
  sky: 'border-sky-300/90 bg-sky-50 text-sky-900',
  violet: 'border-violet-300/90 bg-violet-50 text-violet-900',
  emerald: 'border-emerald-300/90 bg-emerald-50 text-emerald-900',
  purple: 'border-purple-300/90 bg-purple-50 text-purple-900',
  rose: 'border-rose-300/90 bg-rose-50 text-rose-900',
};

const LIFECYCLE_DOT_STYLES: Record<EventLifecycleTone, string> = {
  zinc: 'bg-zinc-500 shadow-[0_0_6px_rgba(113,113,122,0.55)]',
  amber: 'bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.65)]',
  sky: 'bg-sky-500 shadow-[0_0_6px_rgba(14,165,233,0.65)]',
  violet: 'bg-violet-500 shadow-[0_0_6px_rgba(139,92,246,0.65)]',
  emerald: 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.65)]',
  purple: 'bg-purple-500 shadow-[0_0_6px_rgba(168,85,247,0.65)]',
  rose: 'bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.65)]',
};

const OPERATIONAL_TAG_STYLES: Record<EventOperationalTagKey, string> = {
  contractPending:
    'border-amber-300/90 bg-amber-50/90 text-amber-950',
  teamPending: 'border-sky-300/90 bg-sky-50/90 text-sky-900',
  equipmentRevision:
    'border-violet-300/90 bg-violet-50/90 text-violet-900',
};

export function EventLifecycleBadge({
  lifecycleStatus,
  lifecycleLabel,
  lifecycleTone,
  compact = false,
  className,
  title,
}: {
  lifecycleStatus?: EventLifecycleStatus | null;
  lifecycleLabel: string;
  lifecycleTone?: EventLifecycleTone | null;
  compact?: boolean;
  className?: string;
  title?: string;
}) {
  const tone = lifecycleTone ?? 'zinc';
  return (
    <span
      data-event-lifecycle-badge="true"
      data-lifecycle-status={lifecycleStatus ?? ''}
      data-lifecycle-tone={tone}
      data-lifecycle-label={lifecycleLabel}
      title={title ?? lifecycleLabel}
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-full border font-bold shadow-2xs',
        compact
          ? 'px-2 py-0.5 text-[10px] leading-3'
          : 'px-2.5 py-1 text-[11px] leading-4 sm:text-xs',
        LIFECYCLE_TONE_STYLES[tone],
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'size-1.5 shrink-0 rounded-full',
          LIFECYCLE_DOT_STYLES[tone],
        )}
      />
      <span className="min-w-0 truncate">{lifecycleLabel}</span>
    </span>
  );
}

function OperationalTagIcon({ tagKey }: { tagKey: EventOperationalTagKey }) {
  if (tagKey === 'contractPending') {
    return <AlertTriangle className="size-2.5 shrink-0" aria-hidden="true" />;
  }
  if (tagKey === 'teamPending') {
    return <UsersRound className="size-2.5 shrink-0" aria-hidden="true" />;
  }
  return <RefreshCw className="size-2.5 shrink-0" aria-hidden="true" />;
}

export function EventOperationalTags({
  tags,
  compact = false,
  className,
}: {
  tags: EventOperationalTags | null | undefined;
  compact?: boolean;
  className?: string;
}) {
  const items = listEventOperationalTags(tags);
  if (items.length === 0) return null;

  return (
    <span
      data-event-operational-tags="true"
      className={cn(
        'inline-flex min-w-0 flex-wrap items-center gap-1',
        className,
      )}
    >
      {items.map((tag) => (
        <span
          key={tag.key}
          data-operational-tag={tag.key}
          className={cn(
            'inline-flex max-w-full items-center gap-1 rounded-full border font-semibold shadow-2xs',
            compact
              ? 'px-1.5 py-0.5 text-[9px] leading-3'
              : 'px-2 py-0.5 text-[10px] leading-3 sm:text-[11px]',
            OPERATIONAL_TAG_STYLES[tag.key],
          )}
        >
          <OperationalTagIcon tagKey={tag.key} />
          <span className="min-w-0 truncate">{tag.label}</span>
        </span>
      ))}
    </span>
  );
}

import { Check } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export type EventLineOption = {
  id: string;
  name: string;
};

/**
 * Keeps legacy records with more than one saved line compatible in forms:
 * only the first line is pre-selected so saving normalizes the link.
 */
export function normalizeEventLineIds(
  ids: readonly string[] | null | undefined,
): string[] {
  const firstId = ids?.[0];
  return firstId ? [firstId] : [];
}

export function EventLineSelector({
  options,
  value,
  onChange,
  disabled = false,
  idPrefix = 'event-line',
  optionDataAttribute,
  className,
}: {
  options: readonly EventLineOption[];
  value: string | null;
  onChange: (nextLineId: string | null) => void;
  disabled?: boolean;
  idPrefix?: string;
  optionDataAttribute?: string;
  className?: string;
}) {
  const labelId = `${idPrefix}-label`;

  return (
    <div
      className={cn('min-w-0 space-y-2', className)}
      data-event-line-selector="true"
    >
      <Label id={labelId}>Linha do evento</Label>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="flex min-w-0 flex-wrap gap-2"
      >
        {options.map((line) => {
          const selected = value === line.id;
          const optionDataProps: Record<string, string> = optionDataAttribute
            ? { [optionDataAttribute]: line.id }
            : {};

          return (
            <button
              key={line.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-pressed={selected}
              disabled={disabled}
              data-event-line-option={line.id}
              {...optionDataProps}
              onClick={() => {
                if (disabled) return;
                onChange(selected ? null : line.id);
              }}
              className={cn(
                'inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm leading-tight font-medium transition-all sm:min-h-10',
                'outline-none focus-visible:border-amber-400 focus-visible:ring-[3px] focus-visible:ring-amber-500/25',
                'disabled:cursor-not-allowed disabled:opacity-60',
                selected
                  ? 'border-amber-500/80 bg-amber-500 text-white shadow-[0_4px_14px_-8px_rgba(217,119,6,0.75)]'
                  : 'border-zinc-200 bg-white text-zinc-600 shadow-[0_1px_2px_rgba(0,0,0,0.02)] hover:border-amber-300 hover:bg-amber-50/40 hover:text-zinc-900',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors',
                  selected
                    ? 'border-white/70 bg-white/20 text-white'
                    : 'border-zinc-300 bg-white text-transparent',
                )}
              >
                {selected ? <Check className="size-3" strokeWidth={3} /> : null}
              </span>
              <span className="min-w-0 text-left break-words">{line.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

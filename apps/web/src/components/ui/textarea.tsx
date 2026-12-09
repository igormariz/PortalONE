import type * as React from 'react';
import { cn } from '@/lib/utils';

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'flex min-h-24 w-full rounded-xl border border-zinc-200/90 bg-white px-3 py-2 text-base text-zinc-900 shadow-2xs outline-none transition-[color,box-shadow,border-color] placeholder:text-zinc-400 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
        'focus-visible:border-amber-400 focus-visible:ring-[3px] focus-visible:ring-amber-500/20',
        'aria-invalid:border-destructive aria-invalid:ring-destructive/20',
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };

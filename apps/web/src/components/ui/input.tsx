import type * as React from 'react';
import { cn } from '@/lib/utils';

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'flex h-11 w-full min-w-0 rounded-xl border border-zinc-200/90 bg-white px-3 py-1 text-base text-zinc-900 shadow-2xs outline-none transition-[color,box-shadow,border-color] selection:bg-amber-500/20 selection:text-zinc-900 file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-zinc-400 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:h-9 md:text-sm',
        'focus-visible:border-amber-400 focus-visible:ring-[3px] focus-visible:ring-amber-500/20',
        'aria-invalid:border-destructive aria-invalid:ring-destructive/20',
        className,
      )}
      {...props}
    />
  );
}

export { Input };
